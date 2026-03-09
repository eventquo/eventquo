import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const results = { enrolled: 0, stepsRun: 0, errors: [] as string[] };

  try {
    // ── PART 1: ENROLLMENT ENGINE ──
    // Get all live flows
    const { data: flows, error: flowsErr } = await supabase
      .from("flows")
      .select("*, flow_steps(*)")
      .eq("status", "live");

    if (flowsErr) throw flowsErr;

    for (const flow of flows || []) {
      try {
        await enrollNewEntities(supabase, flow, results);
      } catch (e: any) {
        results.errors.push(`Enrollment error flow ${flow.id}: ${e.message}`);
      }
    }

    // ── PART 2: STEP RUNNER ──
    await runScheduledSteps(supabase, results);
  } catch (e: any) {
    results.errors.push(`Top-level error: ${e.message}`);
  }

  return new Response(JSON.stringify(results), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

// ───────────────────────────────────────────────
// ENROLLMENT: find new matching entities & enroll
// ───────────────────────────────────────────────
async function enrollNewEntities(supabase: any, flow: any, results: any) {
  const steps = (flow.flow_steps || []).sort(
    (a: any, b: any) => a.sort_order - b.sort_order
  );
  if (steps.length === 0) return;

  // Get already-enrolled entity IDs for this flow
  const { data: existingEnrollments } = await supabase
    .from("flow_enrollments")
    .select("entity_id")
    .eq("flow_id", flow.id);

  const enrolledIds = new Set(
    (existingEnrollments || []).map((e: any) => e.entity_id)
  );

  // Find eligible entities based on trigger
  let eligibleEntities: { id: string; created_at: string }[] = [];

  if (flow.trigger_entity === "contact") {
    eligibleEntities = await getEligibleContacts(supabase, flow);
  }
  // Future: add vendor, event, staff triggers here

  // Filter out already enrolled
  const newEntities = eligibleEntities.filter((e) => !enrolledIds.has(e.id));

  for (const entity of newEntities) {
    try {
      // Check stop conditions before enrolling
      const shouldStop = await checkStopConditions(
        supabase,
        flow,
        entity.id,
        flow.trigger_entity
      );
      if (shouldStop) continue;

      // Create enrollment
      const { data: enrollment, error: enrollErr } = await supabase
        .from("flow_enrollments")
        .insert({
          flow_id: flow.id,
          entity_id: entity.id,
          entity_type: flow.trigger_entity,
          status: "active",
          triggered_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (enrollErr) {
        results.errors.push(
          `Enroll error ${entity.id}: ${enrollErr.message}`
        );
        continue;
      }

      // Schedule the first step
      const firstStep = steps[0];
      const scheduledAt = computeScheduledAt(firstStep.delay_days, firstStep.delay_time);

      await supabase.from("flow_step_runs").insert({
        enrollment_id: enrollment.id,
        step_id: firstStep.id,
        scheduled_at: scheduledAt,
        status: "scheduled",
      });

      results.enrolled++;
    } catch (e: any) {
      results.errors.push(`Entity enroll error ${entity.id}: ${e.message}`);
    }
  }

  // Update contact_count on the flow
  if (newEntities.length > 0) {
    const { count } = await supabase
      .from("flow_enrollments")
      .select("id", { count: "exact", head: true })
      .eq("flow_id", flow.id);

    await supabase
      .from("flows")
      .update({ contact_count: count || 0 })
      .eq("id", flow.id);
  }
}

async function getEligibleContacts(supabase: any, flow: any): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;

  if (flow.trigger_event === "created") {
    // All contacts in this org
    const { data } = await supabase
      .from("clients")
      .select("id, created_at")
      .eq("org_id", orgId);
    return data || [];
  }

  if (flow.trigger_event === "tag_added") {
    const triggerTagId = flow.conditions?.trigger_tag_id;
    if (!triggerTagId) return [];

    // Contacts that have the trigger tag
    const { data } = await supabase
      .from("contact_tags")
      .select("client_id, created_at, clients!inner(org_id)")
      .eq("tag_id", triggerTagId)
      .eq("clients.org_id", orgId);

    return (data || []).map((ct: any) => ({
      id: ct.client_id,
      created_at: ct.created_at,
    }));
  }

  if (flow.trigger_event === "type_changed") {
    // We can't detect historical type changes without an event log,
    // so for now all contacts in org are eligible (they'll be filtered by stop conditions)
    const { data } = await supabase
      .from("clients")
      .select("id, created_at")
      .eq("org_id", orgId);
    return data || [];
  }

  if (flow.trigger_event === "event_date") {
    // Find contacts whose trips have an event_date approaching
    // For now, enroll contacts with trips that have event_date within next 30 days
    const now = new Date();
    const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const { data } = await supabase
      .from("trips")
      .select("client_id, event_date")
      .eq("org_id", orgId)
      .gte("event_date", now.toISOString().split("T")[0])
      .lte("event_date", thirtyDaysOut.toISOString().split("T")[0]);

    return (data || []).map((t: any) => ({
      id: t.client_id,
      created_at: t.event_date,
    }));
  }

  return [];
}

// ───────────────────────────────────────────
// STOP CONDITIONS: check if entity should exit
// ───────────────────────────────────────────
async function checkStopConditions(
  supabase: any,
  flow: any,
  entityId: string,
  entityType: string
): Promise<boolean> {
  if (entityType !== "contact") return false;

  const conditions = flow.conditions || {};

  // Stop if contact has a stop tag
  const stopTagIds: string[] = conditions.stop_tag_ids || [];
  if (stopTagIds.length > 0) {
    const { data: tags } = await supabase
      .from("contact_tags")
      .select("id")
      .eq("client_id", entityId)
      .in("tag_id", stopTagIds)
      .limit(1);

    if (tags && tags.length > 0) return true;
  }

  // Stop if contact has a stop client_type
  const stopClientTypes: string[] = conditions.stop_client_types || [];
  if (stopClientTypes.length > 0) {
    const { data: client } = await supabase
      .from("clients")
      .select("client_type")
      .eq("id", entityId)
      .single();

    if (client && stopClientTypes.includes(client.client_type)) return true;
  }

  return false;
}

// ───────────────────────────────────────────
// STEP RUNNER: execute due step runs
// ───────────────────────────────────────────
async function runScheduledSteps(supabase: any, results: any) {
  const now = new Date().toISOString();

  // Get due step runs with their step and enrollment data
  const { data: dueRuns, error } = await supabase
    .from("flow_step_runs")
    .select(`
      id, enrollment_id, step_id, scheduled_at,
      flow_steps!inner(
        id, action_type, name, subject, body, is_batch, sort_order,
        flow_id, delay_days, delay_time,
        flows!inner(id, org_id, conditions, trigger_entity, status)
      ),
      flow_enrollments!inner(id, entity_id, entity_type, flow_id, status)
    `)
    .eq("status", "scheduled")
    .lte("scheduled_at", now)
    .eq("flow_enrollments.status", "active")
    .limit(100);

  if (error) {
    results.errors.push(`Step runner query error: ${error.message}`);
    return;
  }

  for (const run of dueRuns || []) {
    try {
      const step = run.flow_steps;
      const enrollment = run.flow_enrollments;
      const flow = step.flows;

      // Re-check stop conditions
      const shouldStop = await checkStopConditions(
        supabase,
        flow,
        enrollment.entity_id,
        enrollment.entity_type
      );

      if (shouldStop) {
        // Exit enrollment
        await supabase
          .from("flow_enrollments")
          .update({ status: "exited", exit_reason: "stop_condition_met" })
          .eq("id", enrollment.id);

        await supabase
          .from("flow_step_runs")
          .update({ status: "skipped", completed_at: now })
          .eq("id", run.id);

        continue;
      }

      // Execute the step action
      if (step.action_type === "send_email") {
        await executeSendEmail(supabase, step, enrollment);
      } else if (step.action_type === "create_todo") {
        await executeCreateTodo(supabase, step, enrollment, flow, run.id);
      }

      // Mark step run as completed
      await supabase
        .from("flow_step_runs")
        .update({ status: "completed", completed_at: now })
        .eq("id", run.id);

      results.stepsRun++;

      // Schedule next step
      await scheduleNextStep(supabase, step, enrollment);
    } catch (e: any) {
      results.errors.push(`Step run error ${run.id}: ${e.message}`);
      // Mark as failed
      await supabase
        .from("flow_step_runs")
        .update({ status: "failed", completed_at: now })
        .eq("id", run.id);
    }
  }
}

async function executeSendEmail(
  supabase: any,
  step: any,
  enrollment: any
) {
  if (!step.subject || !step.body) return;

  // Get contact email
  const { data: client } = await supabase
    .from("clients")
    .select("email, first_name, last_name")
    .eq("id", enrollment.entity_id)
    .single();

  if (!client?.email) return;

  // Replace tokens in subject & body
  const subject = replaceTokens(step.subject, client);
  const body = replaceTokens(step.body, client);

  // Send via Resend
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    throw new Error("RESEND_API_KEY not set");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "noreply@eventquo.com",
      to: [client.email],
      subject,
      html: body,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend error: ${errText}`);
  }
}

async function executeCreateTodo(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const { data: todo, error } = await supabase
    .from("todos")
    .insert({
      title: step.name || "Flow Task",
      description: step.body || null,
      org_id: flow.org_id,
      created_by: flow.org_id, // system-created, use org_id as fallback
      client_id: enrollment.entity_type === "contact" ? enrollment.entity_id : null,
      source: "flow",
      flow_step_id: step.id,
      priority: "medium",
      status: "pending",
    })
    .select("id")
    .single();

  if (error) throw error;

  // Link todo to step run
  if (todo) {
    await supabase
      .from("flow_step_runs")
      .update({ created_todo_id: todo.id })
      .eq("id", runId);
  }
}

async function scheduleNextStep(
  supabase: any,
  currentStep: any,
  enrollment: any
) {
  // Get all steps for this flow ordered by sort_order
  const { data: allSteps } = await supabase
    .from("flow_steps")
    .select("id, sort_order, delay_days, delay_time, status")
    .eq("flow_id", currentStep.flow_id)
    .eq("status", "live")
    .order("sort_order")
    .gt("sort_order", currentStep.sort_order)
    .limit(1);

  if (!allSteps || allSteps.length === 0) {
    // No more steps — mark enrollment completed
    await supabase
      .from("flow_enrollments")
      .update({ status: "completed" })
      .eq("id", enrollment.id);
    return;
  }

  const nextStep = allSteps[0];
  const scheduledAt = computeScheduledAt(nextStep.delay_days, nextStep.delay_time);

  await supabase.from("flow_step_runs").insert({
    enrollment_id: enrollment.id,
    step_id: nextStep.id,
    scheduled_at: scheduledAt,
    status: "scheduled",
  });
}

// ───────────────────────────────────────────
// HELPERS
// ───────────────────────────────────────────
function computeScheduledAt(delayDays: number, delayTime: string | null): string {
  const now = new Date();
  const target = new Date(now.getTime() + delayDays * 24 * 60 * 60 * 1000);

  if (delayTime) {
    const [hours, minutes] = delayTime.split(":").map(Number);
    target.setUTCHours(hours, minutes, 0, 0);
  }

  return target.toISOString();
}

function replaceTokens(
  text: string,
  client: { first_name: string; last_name: string; email: string }
): string {
  return text
    .replace(/\{\{first_name\}\}/g, client.first_name || "")
    .replace(/\{\{last_name\}\}/g, client.last_name || "")
    .replace(/\{\{email\}\}/g, client.email || "")
    .replace(/\{\{full_name\}\}/g, `${client.first_name || ""} ${client.last_name || ""}`.trim());
}
