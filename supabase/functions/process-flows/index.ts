import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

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

  // Optional parameters:
  // - backfill_flow_id: process a single flow (for going live)
  // - org_id: process only flows for a specific org (for contact/tag triggers)
  let body: any = {};
  try { body = await req.json(); } catch (_) { /* cron call has no body */ }
  const backfillFlowId: string | null = body?.backfill_flow_id || null;
  const filterOrgId: string | null = body?.org_id || null;
  const backfillStepId: string | null = body?.backfill_step_id || null;
  const backfillForFlowId: string | null = body?.flow_id || null;
  // Reactive single-contact event payload (e.g. from on_client_type_changed_trigger_flows)
  const reactiveEvent: string | null = body?.event || null;
  const reactiveClientId: string | null = body?.client_id || null;
  const reactiveNewType: string | null = body?.new_type || null;

  const results = { enrolled: 0, stepsRun: 0, errors: [] as string[] };

  try {
    // ── STEP BACKFILL MODE: schedule runs for a newly-live step ──
    if (backfillStepId && backfillForFlowId) {
      console.log("[process-flows] Step backfill mode. step:", backfillStepId, "flow:", backfillForFlowId);
      await backfillNewStep(supabase, backfillForFlowId, backfillStepId, results);
      return new Response(JSON.stringify(results), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("[process-flows] Starting. backfill:", backfillFlowId, "org:", filterOrgId);
    
    // ── PART 1: ENROLLMENT ENGINE ──
    let flowQuery = (supabase.from("flows") as any)
      .select("*, flow_steps(*)")
      .eq("status", "live");

    // If backfill mode, only run for the specific flow
    if (backfillFlowId) {
      flowQuery = flowQuery.eq("id", backfillFlowId);
    }
    
    // If org_id is provided, only process flows for that org
    if (filterOrgId) {
      flowQuery = flowQuery.eq("org_id", filterOrgId);
    }

    const { data: flows, error: flowsErr } = await flowQuery;
    if (flowsErr) throw flowsErr;

    console.log("[process-flows] Found", (flows || []).length, "live flows");
    for (const flow of flows || []) {
      console.log("[process-flows] Processing flow:", flow.id, flow.name, "trigger:", flow.trigger_event, "conditions:", JSON.stringify(flow.conditions));
    }

    for (const flow of flows || []) {
      try {
        // Reactive single-contact path: client_type just changed → enroll only that contact
        if (reactiveEvent === "type_changed" && reactiveClientId) {
          await enrollReactiveTypeChanged(supabase, flow, reactiveClientId, reactiveNewType, results);
        } else {
          await enrollNewEntities(supabase, flow, results, !!backfillFlowId);
        }
      } catch (e: any) {
        results.errors.push(`Enrollment error flow ${flow.id}: ${e.message}`);
      }
      // ── Pull + Stop trigger evaluation for already-enrolled contacts ──
      try {
        await processPullAndStopTriggers(supabase, flow, results);
      } catch (e: any) {
        results.errors.push(`Pull/stop error flow ${flow.id}: ${e.message}`);
      }
    }

    // ── PART 2: FIX IMMEDIATE STEPS (for backfill, reschedule 0-delay steps to now) ──
    if (backfillFlowId) {
      await supabase
        .from("flow_step_runs")
        .update({ scheduled_at: new Date().toISOString() })
        .eq("status", "scheduled")
        .in("step_id", 
          (flows || []).flatMap((f: any) => 
            (f.flow_steps || []).filter((s: any) => s.delay_days === 0).map((s: any) => s.id)
          )
        );
    }

    // ── PART 3: STEP RUNNER ──
    await runScheduledSteps(supabase, results, backfillFlowId);
  } catch (e: any) {
    results.errors.push(`Top-level error: ${e.message}`);
  }

  return new Response(JSON.stringify(results), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

// ───────────────────────────────────────────────
// STEP BACKFILL: schedule runs for a newly-live step
// for enrollments that completed the prior step but missed this one
// ───────────────────────────────────────────────
async function backfillNewStep(supabase: any, flowId: string, stepId: string, results: any) {
  // Get the new step and all steps in the flow
  const { data: allSteps } = await supabase
    .from("flow_steps")
    .select("id, sort_order, delay_days, delay_time, schedule_type, scheduled_date, status, flow_id, conditions")
    .eq("flow_id", flowId)
    .order("sort_order");

  if (!allSteps) return;

  const newStep = allSteps.find((s: any) => s.id === stepId);
  if (!newStep) return;

  // Find the previous step (by sort_order)
  const prevSteps = allSteps
    .filter((s: any) => s.sort_order < newStep.sort_order && s.status === "live")
    .sort((a: any, b: any) => b.sort_order - a.sort_order);
  
  const prevStep = prevSteps[0];

  // Get all active enrollments for this flow
  const { data: enrollments } = await supabase
    .from("flow_enrollments")
    .select("id, entity_id")
    .eq("flow_id", flowId)
    .eq("status", "active");

  if (!enrollments || enrollments.length === 0) {
    // Also check completed enrollments — they finished because there was no next step
    const { data: completedEnrollments } = await supabase
      .from("flow_enrollments")
      .select("id, entity_id")
      .eq("flow_id", flowId)
      .eq("status", "completed");

    if (!completedEnrollments || completedEnrollments.length === 0) return;

    // Re-activate completed enrollments and schedule them for the new step
    await backfillEnrollments(supabase, completedEnrollments, newStep, stepId, results);

    // Re-activate their enrollment status
    const enrollmentIds = completedEnrollments.map((e: any) => e.id);
    for (let i = 0; i < enrollmentIds.length; i += 50) {
      const chunk = enrollmentIds.slice(i, i + 50);
      await supabase
        .from("flow_enrollments")
        .update({ status: "active" })
        .in("id", chunk);
    }
    return;
  }

  // For active enrollments, check which ones already have a run for this step
  await backfillEnrollments(supabase, enrollments, newStep, stepId, results);
}

async function backfillEnrollments(supabase: any, enrollments: any[], newStep: any, stepId: string, results: any) {
  // Get existing runs for this step to avoid duplicates
  const enrollmentIds = enrollments.map((e: any) => e.id);
  const existingRunsMap = new Set<string>();

  // Check in chunks
  for (let i = 0; i < enrollmentIds.length; i += 50) {
    const chunk = enrollmentIds.slice(i, i + 50);
    const { data: existingRuns } = await supabase
      .from("flow_step_runs")
      .select("enrollment_id")
      .eq("step_id", stepId)
      .in("enrollment_id", chunk);

    for (const r of existingRuns || []) {
      existingRunsMap.add(r.enrollment_id);
    }
  }

  // For each enrollment, find when the previous step completed so we can schedule
  // relative to that time (not from now). This ensures cumulative delays are respected.
  // e.g. step1=instant, step2=3days, step3=4days → step3 fires 4 days after step2 completed
  const enrollmentsToSchedule = enrollments.filter((e: any) => !existingRunsMap.has(e.id));

  // Get the previous step's completed_at for each enrollment
  const prevStepCompletionMap = new Map<string, string>(); // enrollment_id -> completed_at

  // Get all steps in the flow to find the previous step
  const { data: allFlowSteps } = await supabase
    .from("flow_steps")
    .select("id, sort_order, status")
    .eq("flow_id", newStep.flow_id || (enrollments[0] as any)?.flow_id)
    .eq("status", "live")
    .order("sort_order")
    .lt("sort_order", newStep.sort_order);

  const prevStepId = allFlowSteps && allFlowSteps.length > 0
    ? allFlowSteps[allFlowSteps.length - 1].id
    : null;

  if (prevStepId && enrollmentsToSchedule.length > 0) {
    // Fetch completed runs for the previous step in chunks
    for (let i = 0; i < enrollmentsToSchedule.length; i += 50) {
      const chunk = enrollmentsToSchedule.slice(i, i + 50).map((e: any) => e.id);
      const { data: prevRuns } = await supabase
        .from("flow_step_runs")
        .select("enrollment_id, completed_at")
        .eq("step_id", prevStepId)
        .eq("status", "completed")
        .in("enrollment_id", chunk);

      for (const pr of prevRuns || []) {
        if (pr.completed_at) {
          prevStepCompletionMap.set(pr.enrollment_id, pr.completed_at);
        }
      }
    }
  }

  // Look up the org timezone for this flow (used to interpret delay_time correctly)
  const { data: flowMeta } = await supabase
    .from("flows")
    .select("org_id")
    .eq("id", flowId)
    .single();
  const orgTimezone = await getOrgTimezone(supabase, flowMeta?.org_id);

  const isContactDate = newStep.schedule_type === "contact_date";

  const toInsert: any[] = [];
  for (const e of enrollmentsToSchedule) {
    const prevCompleted = prevStepCompletionMap.get(e.id);
    const baseTime = prevCompleted && newStep.delay_days > 0 ? new Date(prevCompleted) : undefined;

    if (isContactDate) {
      const resolved = await resolveContactDateScheduledAt(
        supabase,
        newStep,
        { entity_type: "contact", entity_id: e.entity_id },
        orgTimezone,
        newStep.delay_time,
      );
      if (resolved === "skip") {
        toInsert.push({
          enrollment_id: e.id,
          step_id: stepId,
          scheduled_at: new Date().toISOString(),
          status: "skipped",
          completed_at: new Date().toISOString(),
        });
        continue;
      }
      toInsert.push({
        enrollment_id: e.id,
        step_id: stepId,
        scheduled_at: resolved,
        status: "scheduled",
      });
      continue;
    }

    const scheduledAt = computeScheduledAt(
      newStep.delay_days,
      newStep.delay_time,
      newStep.schedule_type,
      newStep.scheduled_date,
      orgTimezone,
      baseTime
    );
    toInsert.push({
      enrollment_id: e.id,
      step_id: stepId,
      scheduled_at: scheduledAt,
      status: "scheduled",
    });
  }

  console.log("[process-flows] Backfilling", toInsert.length, "step runs for step", stepId);

  // Insert in chunks
  for (let i = 0; i < toInsert.length; i += 50) {
    const chunk = toInsert.slice(i, i + 50);
    const { error } = await supabase.from("flow_step_runs")
      .upsert(chunk, { onConflict: "enrollment_id,step_id", ignoreDuplicates: true });
    if (error) {
      results.errors.push(`Backfill insert error: ${error.message}`);
    } else {
      results.stepsRun += chunk.length;
    }
  }
}

// ───────────────────────────────────────────────
// REACTIVE: Enroll a single contact whose client_type just changed
// ───────────────────────────────────────────────
async function enrollReactiveTypeChanged(
  supabase: any,
  flow: any,
  clientId: string,
  newType: string | null,
  results: any,
) {
  const steps = (flow.flow_steps || []).sort((a: any, b: any) => a.sort_order - b.sort_order);
  if (steps.length === 0) return;

  // Only fire if this flow has a connected Start trigger for type_changed
  const startEvents = getConnectedStartTriggerEvents(flow);
  if (!startEvents.includes("type_changed")) return;

  // Verify contact belongs to this org
  const { data: client } = await supabase
    .from("clients")
    .select("id, org_id, client_type, created_at")
    .eq("id", clientId)
    .maybeSingle();
  if (!client || client.org_id !== flow.org_id) return;

  // Lead-type filter
  const leadCfg = getConnectedStartTriggerLeadTypes(flow.conditions || {});
  const effectiveType = newType ?? client.client_type;
  if (!leadCfg.anyChange) {
    if (leadCfg.specific.size === 0) return;
    if (!effectiveType || !leadCfg.specific.has(effectiveType)) return;
  }

  // Skip if already enrolled (any status)
  const { data: existing } = await supabase
    .from("flow_enrollments")
    .select("id")
    .eq("flow_id", flow.id)
    .eq("entity_id", clientId)
    .limit(1)
    .maybeSingle();
  if (existing) return;

  // Enroll via the standard path: just call enrollNewEntities-style insertion
  // Reuse the existing enrollment insert logic by calling enrollNewEntities scoped
  // to this single contact via a temporary override would be invasive — so insert
  // directly here.
  const { error: enrollErr } = await supabase.from("flow_enrollments").insert({
    flow_id: flow.id,
    entity_type: "contact",
    entity_id: clientId,
    status: "active",
  });
  if (enrollErr) {
    results.errors.push(`Reactive enroll error flow ${flow.id}: ${enrollErr.message}`);
    return;
  }
  results.enrolled += 1;
}

// ───────────────────────────────────────────────
// ENROLLMENT: find new matching entities & enroll
// ───────────────────────────────────────────────
async function enrollNewEntities(supabase: any, flow: any, results: any, isBackfill: boolean = false) {
  const steps = (flow.flow_steps || []).sort(
    (a: any, b: any) => a.sort_order - b.sort_order
  );
  if (steps.length === 0) return;

  // Get entity IDs that are actively enrolled OR already completed this flow
  // Get ALL entity IDs that have ANY enrollment record for this flow
  // (active, completed, exited, cancelled) — prevents re-enrollment loops
  const enrolledIds = new Set<string>();
  let enrollPage = 0;
  const ENROLL_PAGE_SIZE = 5000;
  while (true) {
    const { data: batch } = await supabase
      .from("flow_enrollments")
      .select("entity_id")
      .eq("flow_id", flow.id)
      .range(enrollPage * ENROLL_PAGE_SIZE, (enrollPage + 1) * ENROLL_PAGE_SIZE - 1);
    if (!batch || batch.length === 0) break;
    for (const e of batch) enrolledIds.add(e.entity_id);
    if (batch.length < ENROLL_PAGE_SIZE) break;
    enrollPage++;
  }

  // Find eligible entities based on trigger
  let eligibleEntities: { id: string; created_at: string }[] = [];

  // Use the connected Start trigger events from the canvas (not the stale
  // flow.trigger_event column). For non-canvas (legacy) flows this falls back
  // to flow.trigger_event.
  const startEvents = getConnectedStartTriggerEvents(flow);
  const hasEvent = (e: string) => startEvents.includes(e);
  console.log("[process-flows] Connected start trigger events:", startEvents);

  if (hasEvent("form_status")) {
    eligibleEntities = await getEligibleFormContacts(supabase, flow, isBackfill);
  } else if (hasEvent("event_status") || hasEvent("event_created_deleted")) {
    eligibleEntities = await getEligibleEventCreatedContacts(supabase, flow, isBackfill);
  } else if (hasEvent("appointment_status")) {
    eligibleEntities = await getEligibleAppointmentContacts(supabase, flow, isBackfill);
  } else if (hasEvent("contact_date")) {
    eligibleEntities = await getEligibleByContactDate(supabase, flow, enrolledIds);
  } else if (hasEvent("date_reached")) {
    eligibleEntities = await getEligibleByDateReached(supabase, flow);
  } else if (hasEvent("call_missed")) {
    eligibleEntities = await getEligibleCallMissedContacts(supabase, flow, isBackfill);
  } else if (hasEvent("invoice_status")) {
    eligibleEntities = await getEligibleInvoiceContacts(supabase, flow, isBackfill);
  } else if (flow.trigger_entity === "contact") {
    eligibleEntities = await getEligibleContacts(supabase, flow, isBackfill, startEvents);
  } else if (flow.trigger_entity === "payment") {
    eligibleEntities = await getEligiblePaymentContacts(supabase, flow, isBackfill, startEvents);
  } else if (flow.trigger_entity === "form_submission") {
    eligibleEntities = await getEligibleFormContacts(supabase, flow, isBackfill);
  }

  console.log("[process-flows] Eligible entities:", eligibleEntities.length, "Already enrolled:", enrolledIds.size);

  // Filter out already enrolled
  const newEntities = eligibleEntities.filter((e) => !enrolledIds.has(e.id));
  console.log("[process-flows] New entities to enroll:", newEntities.length);

  if (newEntities.length === 0) return;

  // ── BATCH STOP CONDITION CHECK ──
  const conditions = flow.conditions || {};
  
  // Derive stop trigger tag IDs from canvas_triggers behaviors (runtime, handles legacy data)
  const canvasTriggers = conditions.canvas_triggers || {};
  const derivedStopTagIds: string[] = [];
  for (const ct of Object.values(canvasTriggers) as any[]) {
    if (ct.behavior === "stop") {
      const ids = ct.tagIds?.length ? ct.tagIds : (ct.tagId ? [ct.tagId] : []);
      derivedStopTagIds.push(...ids);
    }
  }
  
  const stopTagIds: string[] = [
    ...(conditions.stop_tag_ids || []),
    ...(conditions.stop_trigger_tag_ids || []),
    ...derivedStopTagIds,
  ].filter((v, i, a) => a.indexOf(v) === i); // dedupe
  
  const stopClientTypes: string[] = conditions.stop_client_types || [];
  const stoppedIds = new Set<string>();

  // ── Block unsubscribed contacts from enrollment ──
  {
    const entityIds = newEntities.map(e => e.id);
    for (let i = 0; i < entityIds.length; i += 5000) {
      const chunk = entityIds.slice(i, i + 5000);
      const { data: unsubs } = await supabase
        .from("clients")
        .select("id")
        .in("id", chunk)
        .eq("is_unsubscribed", true);
      for (const u of unsubs || []) stoppedIds.add(u.id);
    }
  }

  if (stopTagIds.length > 0) {
    const entityIds = newEntities.map(e => e.id);
    for (let i = 0; i < entityIds.length; i += 5000) {
      const chunk = entityIds.slice(i, i + 5000);
      const { data: tagged } = await supabase
        .from("contact_tags")
        .select("client_id")
        .in("client_id", chunk)
        .in("tag_id", stopTagIds);
      for (const t of tagged || []) stoppedIds.add(t.client_id);
    }
  }

  if (stopClientTypes.length > 0) {
    const entityIds = newEntities.map(e => e.id);
    for (let i = 0; i < entityIds.length; i += 5000) {
      const chunk = entityIds.slice(i, i + 5000);
      const { data: clients } = await supabase
        .from("clients")
        .select("id, client_type")
        .in("id", chunk)
        .in("client_type", stopClientTypes);
      for (const c of clients || []) stoppedIds.add(c.id);
    }
  }

  // Filter out stopped contacts
  const entitiesToEnroll = newEntities.filter(e => !stoppedIds.has(e.id));
  console.log("[process-flows] After stop conditions:", entitiesToEnroll.length, "Stopped:", stoppedIds.size);

  if (entitiesToEnroll.length === 0) return;

  const firstStep = steps.find((s: any) => s.status === "live");
  if (!firstStep) return;

  // ── BULK INSERT ENROLLMENTS in chunks of 500 ──
  const CHUNK_SIZE = 500;
  for (let i = 0; i < entitiesToEnroll.length; i += CHUNK_SIZE) {
    const chunk = entitiesToEnroll.slice(i, i + CHUNK_SIZE);
    const enrollmentRows = chunk.map(entity => ({
      flow_id: flow.id,
      entity_id: entity.id,
      entity_type: (flow.trigger_entity === "payment" || flow.trigger_entity === "form_submission") ? "contact" : flow.trigger_entity,
      status: "active",
      triggered_at: new Date().toISOString(),
    }));

    // Use upsert with ignoreDuplicates to prevent duplicate enrollments
    // The unique constraint on (flow_id, entity_id) will silently skip duplicates
    const { data: inserted, error: enrollErr } = await supabase
      .from("flow_enrollments")
      .upsert(enrollmentRows, { onConflict: "flow_id,entity_id", ignoreDuplicates: true })
      .select("id, entity_id");

    if (enrollErr) {
      results.errors.push(`Bulk enroll error chunk ${i}: ${enrollErr.message}`);
      continue;
    }

    // Bulk insert first step runs for all new enrollments
    if (inserted && inserted.length > 0) {
      const orgTimezone = await getOrgTimezone(supabase, flow.org_id);
      const isContactDate = firstStep.schedule_type === "contact_date";

      const stepRunRows: any[] = [];
      for (const e of inserted) {
        let row: any;
        if (isContactDate) {
          const resolved = await resolveContactDateScheduledAt(
            supabase,
            firstStep,
            { entity_type: "contact", entity_id: e.entity_id },
            orgTimezone,
            firstStep.delay_time,
          );
          if (resolved === "skip") {
            row = {
              enrollment_id: e.id,
              step_id: firstStep.id,
              scheduled_at: new Date().toISOString(),
              status: "skipped",
              completed_at: new Date().toISOString(),
            };
          } else {
            row = { enrollment_id: e.id, step_id: firstStep.id, scheduled_at: resolved, status: "scheduled" };
          }
        } else {
          const scheduledAt = computeScheduledAt(firstStep.delay_days, firstStep.delay_time, firstStep.schedule_type, firstStep.scheduled_date, orgTimezone);
          row = { enrollment_id: e.id, step_id: firstStep.id, scheduled_at: scheduledAt, status: "scheduled" };
        }
        stepRunRows.push(row);
      }

      const { error: stepErr } = await supabase
        .from("flow_step_runs")
        .upsert(stepRunRows, { onConflict: "enrollment_id,step_id", ignoreDuplicates: true });

      if (stepErr) {
        results.errors.push(`Bulk step insert error chunk ${i}: ${stepErr.message}`);
      }

      // For skipped first steps, advance to the next step immediately
      if (isContactDate) {
        for (const sr of stepRunRows.filter(r => r.status === "skipped")) {
          const enrolled = inserted.find((x: any) => x.id === sr.enrollment_id);
          if (enrolled) {
            await scheduleNextStep(
              supabase,
              firstStep,
              { id: sr.enrollment_id, entity_id: enrolled.entity_id, entity_type: "contact" },
            );
          }
        }
      }

      results.enrolled += inserted.length;
    }
  }

  // Update contact_count on the flow
  const { count } = await supabase
    .from("flow_enrollments")
    .select("id", { count: "exact", head: true })
    .eq("flow_id", flow.id);

  await supabase
    .from("flows")
    .update({ contact_count: count || 0 })
    .eq("id", flow.id);
}

function getConnectedStartTriggerTagConfig(conditions: any): { tagIds: string[]; tagGroupIds: string[]; tagGroupId: string | null } {
  const canvasTriggers = conditions?.canvas_triggers || {};
  const customEdges = Array.isArray(conditions?.custom_edges) ? conditions.custom_edges : [];
  const triggerEntries = Object.entries(canvasTriggers) as [string, { tagId?: string; tagIds?: string[]; tagGroupId?: string; behavior?: string; triggerValue?: string }][];

  if (triggerEntries.length > 0) {
    const connectedSourceIds = new Set(
      customEdges
        .map((edge: any) => edge?.source)
        .filter(Boolean)
    );
    const connectedStartTagIds = new Set<string>();
    const connectedStartTagGroupIds = new Set<string>();

    for (const [nodeId, trigger] of triggerEntries) {
      if ((trigger?.behavior || "start") !== "start") continue;
      if (!connectedSourceIds.has(nodeId)) continue;
      // Only consider tag-added triggers for tag enrollment logic
      if (trigger?.triggerValue && trigger.triggerValue !== "tag_added") continue;
      if (trigger?.tagGroupId) {
        connectedStartTagGroupIds.add(trigger.tagGroupId);
        continue;
      }
      const ids = trigger?.tagIds?.length ? trigger.tagIds : (trigger?.tagId ? [trigger.tagId] : []);
      ids.filter(Boolean).forEach((id) => connectedStartTagIds.add(id));
    }

    return {
      tagIds: [...connectedStartTagIds],
      tagGroupIds: [...connectedStartTagGroupIds],
      tagGroupId: connectedStartTagGroupIds.size > 0 ? [...connectedStartTagGroupIds][0] : null,
    };
  }

  const legacyTagId = conditions?.trigger_tag_id || null;
  if (!legacyTagId) return { tagIds: [], tagGroupIds: [], tagGroupId: null };

  if ((conditions?.trigger_tag_type || "tag") === "tag_group") {
    return { tagIds: [], tagGroupIds: [legacyTagId], tagGroupId: legacyTagId };
  }

  const legacyTagIds = conditions?.trigger_tag_ids?.length
    ? conditions.trigger_tag_ids
    : [legacyTagId];

  return { tagIds: legacyTagIds.filter(Boolean), tagGroupIds: [], tagGroupId: null };
}

/** Returns the set of connected Start trigger lead-type filters keyed by triggerValue.
 *  An empty string means "any change". */
function getConnectedStartTriggerLeadTypes(conditions: any): { anyChange: boolean; specific: Set<string> } {
  const canvasTriggers = conditions?.canvas_triggers || {};
  const customEdges = Array.isArray(conditions?.custom_edges) ? conditions.custom_edges : [];
  const connectedSourceIds = new Set(
    (Array.isArray(customEdges) ? customEdges : []).map((e: any) => e?.source).filter(Boolean)
  );
  const result = { anyChange: false, specific: new Set<string>() };
  for (const [nodeId, t] of Object.entries(canvasTriggers) as [string, any][]) {
    if ((t?.behavior || "start") !== "start") continue;
    if (t?.triggerValue !== "contact_type_changed") continue;
    if (!connectedSourceIds.has(nodeId)) continue;
    if (!t?.leadType) result.anyChange = true;
    else result.specific.add(t.leadType);
  }
  return result;
}

/**
 * Returns the list of distinct trigger events declared by CONNECTED Start
 * triggers on the canvas. Falls back to flow.trigger_event when the flow has
 * no canvas triggers (legacy data).
 *
 * The flow row's trigger_event column may be stale (e.g., "created") while the
 * canvas Start trigger actually listens for "tag_added". Backfill must follow
 * the canvas — otherwise it will enroll every contact in the org.
 */
function getConnectedStartTriggerEvents(flow: any): string[] {
  const conditions = flow?.conditions || {};
  const canvasTriggers = conditions.canvas_triggers || {};
  const customEdges = Array.isArray(conditions.custom_edges) ? conditions.custom_edges : [];
  const entries = Object.entries(canvasTriggers) as [string, { triggerValue?: string; behavior?: string }][];

  if (entries.length === 0) {
    return flow?.trigger_event ? [flow.trigger_event] : [];
  }

  const connectedSourceIds = new Set(customEdges.map((e: any) => e?.source).filter(Boolean));
  const events = new Set<string>();
  for (const [nodeId, t] of entries) {
    if ((t?.behavior || "start") !== "start") continue;
    if (!connectedSourceIds.has(nodeId)) continue;
    if (t?.triggerValue) events.add(t.triggerValue);
    // Lead Type trigger's canvas value differs from its engine event name
    if (t?.triggerValue === "contact_type_changed") events.add("type_changed");
  }
  return [...events];
}

/** Enroll contacts whose appointment matches a connected Start
 *  "appointment_status" trigger, optionally filtered by appointment type
 *  (booking page). */
async function getEligibleAppointmentContacts(
  supabase: any,
  flow: any,
  isBackfill: boolean,
): Promise<{ id: string; created_at: string }[]> {
  const conditions = flow?.conditions || {};
  const canvasTriggers = conditions.canvas_triggers || {};
  const customEdges = Array.isArray(conditions.custom_edges) ? conditions.custom_edges : [];
  const connected = new Set(customEdges.map((e: any) => e?.source).filter(Boolean));
  const triggers = (Object.entries(canvasTriggers) as [string, any][])
    .filter(([id, t]) => (t?.behavior || "start") === "start" && t?.triggerValue === "appointment_status" && connected.has(id))
    .map(([, t]) => t);
  const results: { id: string; created_at: string }[] = [];
  const seen = new Set<string>();
  for (const t of triggers) {
    const sub = t.subOption || "booked";
    const pageIds: string[] = Array.isArray(t.bookingPageIds) ? t.bookingPageIds.filter(Boolean) : [];
    const rows = await fetchPaginatedRows<any>((from, to) => {
      let q = supabase
        .from("appointments")
        .select("client_id, created_at, updated_at, cancelled_at, status")
        .eq("org_id", flow.org_id)
        .not("client_id", "is", null)
        .range(from, to);
      if (pageIds.length) q = q.in("booking_page_id", pageIds);
      if (sub === "canceled") {
        q = q.eq("status", "cancelled");
        if (!isBackfill && flow.created_at) q = q.gte("cancelled_at", flow.created_at);
      } else if (sub === "updated") {
        q = q.neq("status", "cancelled");
        if (!isBackfill && flow.created_at) q = q.gte("updated_at", flow.created_at);
      } else {
        q = q.neq("status", "cancelled");
        if (!isBackfill && flow.created_at) q = q.gte("created_at", flow.created_at);
      }
      return q;
    });
    for (const r of rows) {
      if (sub === "updated" && new Date(r.updated_at).getTime() - new Date(r.created_at).getTime() < 60_000) continue;
      if (!seen.has(r.client_id)) { seen.add(r.client_id); results.push({ id: r.client_id, created_at: r.created_at }); }
    }
  }
  return results;
}

async function fetchPaginatedRows<T>(fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error?: { message?: string } | null }>, pageSize = 1000): Promise<T[]> {
  const rows: T[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(error.message || "Failed to fetch rows");
    const page = data || [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return rows;
}

async function getEligibleContacts(
  supabase: any,
  flow: any,
  isBackfill: boolean = false,
  startEvents?: string[],
): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;
  // For non-backfill runs, only pick up contacts created after the flow was created
  const flowCreatedAt = flow.created_at;
  // Use canvas-derived start trigger events when available (drives backfill
  // selection); fall back to the flow row's trigger_event for legacy flows.
  const events = startEvents && startEvents.length > 0
    ? startEvents
    : (flow.trigger_event ? [flow.trigger_event] : []);
  const hasEvent = (e: string) => events.includes(e);
  const results: { id: string; created_at: string }[] = [];
  const seen = new Set<string>();

  if (hasEvent("created")) {
    const rows = await fetchPaginatedRows<{ id: string; created_at: string }>((from, to) => {
      let query = supabase
        .from("clients")
        .select("id, created_at")
        .eq("org_id", orgId)
        .range(from, to);
      if (!isBackfill && flowCreatedAt) {
        query = query.gte("created_at", flowCreatedAt);
      }
      return query;
    });
    for (const r of rows) {
      if (!seen.has(r.id)) { seen.add(r.id); results.push(r); }
    }
  }

  if (hasEvent("tag_added")) {
    const triggerConfig = getConnectedStartTriggerTagConfig(flow.conditions || {});
    console.log("[process-flows] tag_added trigger. tagIds:", triggerConfig.tagIds.length, "tagGroupIds:", triggerConfig.tagGroupIds.length, "orgId:", orgId, "isBackfill:", isBackfill);
    if (triggerConfig.tagGroupIds.length > 0 || triggerConfig.tagIds.length > 0) {
      const tagIdsToMatch = new Set<string>(triggerConfig.tagIds);

      if (triggerConfig.tagGroupIds.length > 0) {
        const groupTags = await fetchPaginatedRows<{ id: string }>((from, to) =>
          supabase
            .from("tags")
            .select("id")
            .in("group_id", triggerConfig.tagGroupIds)
            .range(from, to)
        );
        (groupTags || []).forEach((t: any) => tagIdsToMatch.add(t.id));
      }

      const tagIdArr = [...tagIdsToMatch];
      if (tagIdArr.length > 0) {
        const data = await fetchPaginatedRows<{ client_id: string; created_at: string }>((from, to) => {
          let query = supabase
            .from("contact_tags")
            .select("client_id, created_at, clients!inner(org_id)")
            .in("tag_id", tagIdArr)
            .eq("clients.org_id", orgId)
            .range(from, to);
          if (!isBackfill && flowCreatedAt) {
            query = query.gte("created_at", flowCreatedAt);
          }
          return query;
        });
        console.log("[process-flows] tag_added query result count:", (data || []).length);
        for (const ct of data || []) {
          if (!seen.has(ct.client_id)) {
            seen.add(ct.client_id);
            results.push({ id: ct.client_id, created_at: ct.created_at });
          }
        }
      }
    } else {
      console.log("[process-flows] No connected start triggers with tags, skipping tag_added enrollment");
    }
  }

  if (hasEvent("type_changed")) {
    // type_changed is reactive — DB trigger fires when client_type changes.
    // For backfill, return contacts whose current client_type matches a configured
    // lead-type filter (or all contacts if any "Any change" trigger is connected).
    if (isBackfill) {
      const leadCfg = getConnectedStartTriggerLeadTypes(flow.conditions || {});
      const rows = await fetchPaginatedRows<{ id: string; created_at: string; client_type: string | null }>((from, to) => {
        let q = supabase
          .from("clients")
          .select("id, created_at, client_type")
          .eq("org_id", orgId)
          .range(from, to);
        if (!leadCfg.anyChange && leadCfg.specific.size > 0) {
          q = q.in("client_type", [...leadCfg.specific]);
        }
        return q;
      });
      for (const r of rows) {
        if (!seen.has(r.id)) { seen.add(r.id); results.push({ id: r.id, created_at: r.created_at }); }
      }
    }
  }

  if (hasEvent("event_date")) {
    const now = new Date();
    const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const { data } = await supabase
      .from("trips")
      .select("client_id, event_date")
      .eq("org_id", orgId)
      .gte("event_date", now.toISOString().split("T")[0])
      .lte("event_date", thirtyDaysOut.toISOString().split("T")[0]);

    for (const t of data || []) {
      if (!seen.has(t.client_id)) {
        seen.add(t.client_id);
        results.push({ id: t.client_id, created_at: t.event_date });
      }
    }
  }

  return results;
}

// ───────────────────────────────────────────
// PAYMENT TRIGGERS: enroll contacts linked to payments
// ───────────────────────────────────────────
async function getEligiblePaymentContacts(
  supabase: any,
  flow: any,
  isBackfill: boolean = false,
  startEvents?: string[],
): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;
  const flowCreatedAt = flow.created_at;
  const events = startEvents && startEvents.length > 0
    ? startEvents
    : (flow.trigger_event ? [flow.trigger_event] : []);

  // Get payments via trips that belong to this org
  let statusFilter: string | null = null;
  if (events.includes("payment_paid")) {
    statusFilter = "paid";
  } else if (events.includes("payment_created")) {
    statusFilter = null; // all payments
  }

  let query = supabase
    .from("payments")
    .select("client_id, created_at, clients!inner(org_id)")
    .eq("clients.org_id", orgId);

  if (statusFilter) {
    query = query.eq("status", statusFilter);
  }
  if (!isBackfill && flowCreatedAt) {
    query = query.gte("created_at", flowCreatedAt);
  }

  const { data } = await query.limit(25000);

  // Deduplicate by client_id
  const seen = new Set<string>();
  const results: { id: string; created_at: string }[] = [];
  for (const p of data || []) {
    if (!seen.has(p.client_id)) {
      seen.add(p.client_id);
      results.push({ id: p.client_id, created_at: p.created_at });
    }
  }
  return results;
}

/** Invoices trigger: Created (any invoice), Due (pending and due date reached),
 *  Paid, Canceled (refunded/failed). Multiple connected Start triggers are OR'ed. */
async function getEligibleInvoiceContacts(supabase: any, flow: any, isBackfill: boolean = false): Promise<{ id: string; created_at: string }[]> {
  const ct = flow.conditions?.canvas_triggers || {};
  const edges = Array.isArray(flow.conditions?.custom_edges) ? flow.conditions.custom_edges : [];
  const connected = new Set(edges.map((e: any) => e?.source).filter(Boolean));
  const subs = new Set<string>(
    (Object.entries(ct) as [string, any][])
      .filter(([id, t]) => (t?.behavior || "start") === "start" && t?.triggerValue === "invoice_status" && connected.has(id))
      .map(([, t]) => t?.subOption || "created"),
  );
  if (subs.size === 0) subs.add("created");
  const today = new Date().toISOString().slice(0, 10);
  const rows = await fetchPaginatedRows<any>((from, to) => {
    let q = supabase
      .from("payments")
      .select("client_id, created_at, status, due_date, clients!inner(org_id)")
      .eq("clients.org_id", flow.org_id)
      .not("client_id", "is", null)
      .order("created_at", { ascending: true })
      .range(from, to);
    if (!isBackfill && flow.created_at && !subs.has("due")) q = q.gte("created_at", flow.created_at);
    return q;
  });
  const seen = new Set<string>();
  const out: { id: string; created_at: string }[] = [];
  for (const p of rows) {
    const isNew = isBackfill || !flow.created_at || p.created_at >= flow.created_at;
    const match =
      (subs.has("created") && isNew) ||
      (subs.has("paid") && isNew && p.status === "paid") ||
      (subs.has("canceled") && isNew && (p.status === "refunded" || p.status === "failed")) ||
      (subs.has("due") && p.status === "pending" && p.due_date && p.due_date <= today);
    if (match && !seen.has(p.client_id)) {
      seen.add(p.client_id);
      out.push({ id: p.client_id, created_at: p.created_at });
    }
  }
  return out;
}

// ───────────────────────────────────────────
// FORM SUBMISSION TRIGGERS: enroll contacts linked to form submissions
// ───────────────────────────────────────────
async function getEligibleEventCreatedContacts(supabase: any, flow: any, isBackfill: boolean = false): Promise<{ id: string; created_at: string }[]> {
  const ct = flow.conditions?.canvas_triggers || {};
  const edges = Array.isArray(flow.conditions?.custom_edges) ? flow.conditions.custom_edges : [];
  const connected = new Set(edges.map((e: any) => e?.source).filter(Boolean));
  const trigs = (Object.entries(ct) as [string, any][])
    .filter(([id, t]) => (t?.behavior || "start") === "start" && t?.triggerValue === "event_created_deleted" && connected.has(id))
    .map(([, t]) => t);
  // Only "created" is enrollable from rows (deleted events no longer exist)
  const wantsCreated = trigs.length === 0 || trigs.some((t) => !t.subOption || t.subOption === "created");
  if (!wantsCreated) return [];
  let anyType = trigs.length === 0;
  const typeIds = new Set<string>();
  for (const t of trigs) {
    if (Array.isArray(t.eventTypeIds) && t.eventTypeIds.length) t.eventTypeIds.forEach((i: string) => typeIds.add(i));
    else anyType = true;
  }
  let query = supabase.from("trips").select("client_id, created_at").eq("org_id", flow.org_id).not("client_id", "is", null);
  if (!anyType) query = query.in("event_type_id", [...typeIds]);
  if (!isBackfill && flow.created_at) query = query.gte("created_at", flow.created_at);
  const { data } = await query.limit(25000);
  const seen = new Set<string>();
  const out: { id: string; created_at: string }[] = [];
  for (const r of data || []) if (!seen.has(r.client_id)) { seen.add(r.client_id); out.push({ id: r.client_id, created_at: r.created_at }); }
  return out;
}

async function getEligibleFormContacts(supabase: any, flow: any, isBackfill: boolean = false): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;
  const flowCreatedAt = flow.created_at;
  const targetFormId = flow.conditions?.trigger_form_id || null;

  // Canvas form trigger filters (formType: all/internal/external, formIds)
  const ct = flow.conditions?.canvas_triggers || {};
  const edges = Array.isArray(flow.conditions?.custom_edges) ? flow.conditions.custom_edges : [];
  const connected = new Set(edges.map((e: any) => e?.source).filter(Boolean));
  const formTriggers = (Object.entries(ct) as [string, any][])
    .filter(([id, t]) => (t?.behavior || "start") === "start" && t?.triggerValue === "form_status" && connected.has(id))
    .map(([, t]) => t);
  let anyForm = formTriggers.length === 0;
  const formIds = new Set<string>();
  const formTypes = new Set<string>();
  for (const t of formTriggers) {
    if (Array.isArray(t.formIds) && t.formIds.length) t.formIds.forEach((i: string) => formIds.add(i));
    else if (t.formType === "internal" || t.formType === "external") formTypes.add(t.formType);
    else anyForm = true;
  }
  if (!anyForm && formTypes.size) {
    const { data: typed } = await supabase.from("forms").select("id").eq("org_id", orgId).in("form_type", [...formTypes]);
    (typed || []).forEach((f: any) => formIds.add(f.id));
  }

  let query = supabase
    .from("form_submissions")
    .select("client_id, created_at, forms!inner(org_id)")
    .eq("forms.org_id", orgId)
    .not("client_id", "is", null);

  if (!anyForm) {
    if (formIds.size === 0) return [];
    query = query.in("form_id", [...formIds]);
  } else if (targetFormId) {
    query = query.eq("form_id", targetFormId);
  }
  if (!isBackfill && flowCreatedAt) {
    query = query.gte("created_at", flowCreatedAt);
  }

  const { data } = await query.limit(25000);

  // Deduplicate by client_id
  const seen = new Set<string>();
  const results: { id: string; created_at: string }[] = [];
  for (const fs of data || []) {
    if (!seen.has(fs.client_id)) {
      seen.add(fs.client_id);
      results.push({ id: fs.client_id, created_at: fs.created_at });
    }
  }
  return results;
}

// ───────────────────────────────────────────
// CALL MISSED: enroll contacts linked to missed/voicemail calls
// ───────────────────────────────────────────
async function getEligibleCallMissedContacts(supabase: any, flow: any, isBackfill: boolean = false): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;
  const flowCreatedAt = flow.created_at;

  let query = supabase
    .from("call_log")
    .select("client_id, created_at")
    .eq("org_id", orgId)
    .eq("direction", "inbound")
    .in("status", ["voicemail", "no-answer", "busy", "failed"])
    .not("client_id", "is", null);

  if (!isBackfill && flowCreatedAt) {
    query = query.gte("created_at", flowCreatedAt);
  }

  const { data } = await query.limit(25000);

  const seen = new Set<string>();
  const results: { id: string; created_at: string }[] = [];
  for (const c of data || []) {
    if (!seen.has(c.client_id)) {
      seen.add(c.client_id);
      results.push({ id: c.client_id, created_at: c.created_at });
    }
  }
  return results;
}

// ───────────────────────────────────────────
// CONTACT DATE: V2 "Dates" trigger (contact created date or contact custom date fields)
// t.dateField: "created_at" | "custom:<id>"; t.dateOffsetDays: signed (neg = before); t.annual: match month/day yearly
// ───────────────────────────────────────────
function shiftYmd(ymd: string, days: number): string {
  const d = new Date(ymd + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

async function getEligibleByContactDate(supabase: any, flow: any, enrolledIds: Set<string>): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;
  const conds = flow.conditions || {};
  const edges = Array.isArray(conds.custom_edges) ? conds.custom_edges : [];
  const connected = new Set(edges.map((e: any) => e?.source).filter(Boolean));
  const trigs = (Object.entries(conds.canvas_triggers || {}) as [string, any][])
    .filter(([id, t]) => (t?.behavior || "start") === "start" && t?.triggerValue === "contact_date" && connected.has(id) && t?.dateField)
    .map(([, t]) => t);
  if (trigs.length === 0) return [];

  const tz = await getOrgTimezone(supabase, orgId);
  const todayLocal = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const results: { id: string; created_at: string }[] = [];
  const seen = new Set<string>();
  const annualIds = new Set<string>();
  const add = (id: string, annual: boolean) => {
    if (!id || seen.has(id)) return;
    seen.add(id); results.push({ id, created_at: todayLocal });
    if (annual) annualIds.add(id);
  };

  for (const t of trigs) {
    const offset = Number(t.dateOffsetDays) || 0;
    const target = shiftYmd(todayLocal, -offset); // date value that should fire today
    const annual = !!t.annual;
    const md = target.slice(5); // MM-DD

    if (t.dateField === "created_at") {
      if (annual) {
        const rows = await fetchPaginatedRows<{ id: string; created_at: string }>((from, to) =>
          supabase.from("clients").select("id, created_at").eq("org_id", orgId).range(from, to));
        for (const r of rows || []) {
          const ymd = (r.created_at || "").slice(0, 10);
          // annual: same month/day, but not the creation year itself
          if (ymd.slice(5) === md && ymd.slice(0, 4) < target.slice(0, 4)) add(r.id, true);
        }
      } else {
        const rows = await fetchPaginatedRows<{ id: string }>((from, to) =>
          supabase.from("clients").select("id").eq("org_id", orgId)
            .gte("created_at", target + "T00:00:00").lte("created_at", target + "T23:59:59.999").range(from, to));
        for (const r of rows || []) add(r.id, false);
      }
      continue;
    }

    if (typeof t.dateField === "string" && t.dateField.startsWith("custom:")) {
      const fieldId = t.dateField.slice(7);
      const { data: field } = await supabase.from("custom_fields").select("id").eq("id", fieldId).eq("org_id", orgId).eq("entity_type", "contact").maybeSingle();
      if (!field) continue;
      const rows = await fetchPaginatedRows<{ entity_id: string; value: string }>((from, to) => {
        let q = supabase.from("custom_field_values").select("entity_id, value").eq("custom_field_id", fieldId);
        q = annual ? q.like("value", `%-${md}%`) : q.like("value", `${target}%`);
        return q.range(from, to);
      });
      const ids = (rows || []).filter((r: any) => !annual || String(r.value).slice(5, 10) === md).map((r: any) => r.entity_id);
      // Confirm contacts belong to this org
      for (let i = 0; i < ids.length; i += 500) {
        const { data: valid } = await supabase.from("clients").select("id").eq("org_id", orgId).in("id", ids.slice(i, i + 500));
        for (const v of valid || []) add(v.id, annual);
      }
    }
  }

  // Annual repeats: allow a contact to re-enter if its previous run of this flow
  // has finished and started more than ~300 days ago. Old run is cleared so the
  // unique (flow, contact) enrollment can be recreated.
  const repeatIds = [...annualIds].filter((id) => enrolledIds.has(id));
  for (let i = 0; i < repeatIds.length; i += 500) {
    const chunk = repeatIds.slice(i, i + 500);
    const cutoff = new Date(Date.now() - 300 * 86400000).toISOString();
    const { data: old } = await supabase.from("flow_enrollments").select("id, entity_id")
      .eq("flow_id", flow.id).in("entity_id", chunk).neq("status", "active").lt("created_at", cutoff);
    if (old && old.length) {
      await supabase.from("flow_enrollments").delete().in("id", old.map((o: any) => o.id));
      for (const o of old) enrolledIds.delete(o.entity_id);
    }
  }
  console.log("[process-flows] contact_date eligible:", results.length, "target base:", todayLocal);
  return results;
}

// ───────────────────────────────────────────
// DATE REACHED: universal date trigger for all entities
// ───────────────────────────────────────────
async function getEligibleByDateReached(supabase: any, flow: any): Promise<{ id: string; created_at: string }[]> {
  const orgId = flow.org_id;
  const conditions = flow.conditions || {};
  const dateField: string = conditions.trigger_date_field;
  const offset: number = conditions.trigger_date_offset || 0;

  if (!dateField) { console.log("[process-flows] date_reached: no trigger_date_field"); return []; }

  // Calculate target date: today - offset (offset can be negative = before)
  const now = new Date();
  const targetDate = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
  const targetDateStr = targetDate.toISOString().split("T")[0];

  const isCustomField = dateField.startsWith("custom:");
  const entity = flow.trigger_entity;

  // Map entity to table and org filter
  const TABLE_MAP: Record<string, { table: string; orgFilter: string; idCol: string; contactIdCol?: string }> = {
    contact: { table: "clients", orgFilter: "org_id", idCol: "id" },
    vendor: { table: "vendors", orgFilter: "org_id", idCol: "id" },
    event: { table: "trips", orgFilter: "org_id", idCol: "client_id", contactIdCol: "client_id" },
    staff: { table: "profiles", orgFilter: "id", idCol: "id" },
    payment: { table: "payments", orgFilter: "clients.org_id", idCol: "client_id", contactIdCol: "client_id" },
    form_submission: { table: "form_submissions", orgFilter: "forms.org_id", idCol: "client_id", contactIdCol: "client_id" },
  };

  const config = TABLE_MAP[entity];
  if (!config) return [];

  if (isCustomField) {
    // Custom field: query custom_field_values where value matches target date
    const customFieldId = dateField.replace("custom:", "");
    const { data } = await supabase
      .from("custom_field_values")
      .select("entity_id, value")
      .eq("custom_field_id", customFieldId)
      .gte("value", targetDateStr)
      .lte("value", targetDateStr + "T23:59:59");

    if (!data || data.length === 0) return [];

    // entity_ids from custom_field_values are the IDs in the entity table
    // For contact entity, entity_id IS the contact id
    // For payment/event etc, we need to resolve to client_id
    if (entity === "contact") {
      return (data || []).map((d: any) => ({ id: d.entity_id, created_at: targetDateStr }));
    }

    // For other entities, look up the contact id
    const entityIds = data.map((d: any) => d.entity_id);
    if (entity === "event") {
      const { data: trips } = await supabase.from("trips").select("client_id").in("id", entityIds).eq("org_id", orgId);
      const seen = new Set<string>();
      return (trips || []).filter((t: any) => { if (seen.has(t.client_id)) return false; seen.add(t.client_id); return true; })
        .map((t: any) => ({ id: t.client_id, created_at: targetDateStr }));
    }
    if (entity === "payment") {
      const { data: payments } = await supabase.from("payments").select("client_id, clients!inner(org_id)").in("id", entityIds).eq("clients.org_id", orgId);
      const seen = new Set<string>();
      return (payments || []).filter((p: any) => { if (seen.has(p.client_id)) return false; seen.add(p.client_id); return true; })
        .map((p: any) => ({ id: p.client_id, created_at: targetDateStr }));
    }
    // For vendor/staff, the entity itself is enrolled
    return (data || []).map((d: any) => ({ id: d.entity_id, created_at: targetDateStr }));
  }

  // System date field
  if (entity === "contact") {
    const { data } = await supabase
      .from("clients")
      .select("id")
      .eq("org_id", orgId)
      .gte(dateField, targetDateStr)
      .lte(dateField, targetDateStr + "T23:59:59")
      .limit(25000);
    return (data || []).map((c: any) => ({ id: c.id, created_at: targetDateStr }));
  }

  if (entity === "event") {
    const { data } = await supabase
      .from("trips")
      .select("client_id")
      .eq("org_id", orgId)
      .gte(dateField, targetDateStr)
      .lte(dateField, targetDateStr + "T23:59:59")
      .limit(25000);
    const seen = new Set<string>();
    return (data || []).filter((t: any) => t.client_id && !seen.has(t.client_id) && seen.add(t.client_id))
      .map((t: any) => ({ id: t.client_id, created_at: targetDateStr }));
  }

  if (entity === "payment") {
    const { data } = await supabase
      .from("payments")
      .select("client_id, clients!inner(org_id)")
      .eq("clients.org_id", orgId)
      .gte(dateField, targetDateStr)
      .lte(dateField, targetDateStr + "T23:59:59")
      .limit(25000);
    const seen = new Set<string>();
    return (data || []).filter((p: any) => !seen.has(p.client_id) && seen.add(p.client_id))
      .map((p: any) => ({ id: p.client_id, created_at: targetDateStr }));
  }

  if (entity === "vendor") {
    const { data } = await supabase
      .from("vendors")
      .select("id")
      .eq("org_id", orgId)
      .gte(dateField, targetDateStr)
      .lte(dateField, targetDateStr + "T23:59:59")
      .limit(25000);
    return (data || []).map((v: any) => ({ id: v.id, created_at: targetDateStr }));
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
// STEP CONDITIONS: check if step should run
// ───────────────────────────────────────────
interface StepFilter {
  type: "has_tag" | "missing_tag" | "type_equals" | "type_not_equals" | "has_open_event" | "form_submitted" | "form_not_submitted";
  value: string;
}

interface StepConditions {
  filters: StepFilter[];
  logic: "and" | "or";
  on_fail: "skip" | "stop";
}

async function checkStepConditions(
  supabase: any,
  step: any,
  entityId: string,
  entityType: string
): Promise<{ pass: boolean; on_fail: "skip" | "stop" }> {
  const conditions: StepConditions | null = step.conditions;
  
  // No conditions = always pass
  if (!conditions || !conditions.filters || conditions.filters.length === 0) {
    return { pass: true, on_fail: "skip" };
  }

  // Only handle contact entity for now
  if (entityType !== "contact") {
    return { pass: true, on_fail: "skip" };
  }

  const results: boolean[] = [];

  for (const filter of conditions.filters) {
    let passed = false;

    if (filter.type === "has_tag") {
      const { data } = await supabase
        .from("contact_tags")
        .select("id")
        .eq("client_id", entityId)
        .eq("tag_id", filter.value)
        .limit(1);
      passed = data && data.length > 0;
    } else if (filter.type === "missing_tag") {
      const { data } = await supabase
        .from("contact_tags")
        .select("id")
        .eq("client_id", entityId)
        .eq("tag_id", filter.value)
        .limit(1);
      passed = !data || data.length === 0;
    } else if (filter.type === "type_equals") {
      const { data: client } = await supabase
        .from("clients")
        .select("client_type")
        .eq("id", entityId)
        .single();
      passed = client?.client_type === filter.value;
    } else if (filter.type === "type_not_equals") {
      const { data: client } = await supabase
        .from("clients")
        .select("client_type")
        .eq("id", entityId)
        .single();
      passed = client?.client_type !== filter.value;
    } else if (filter.type === "has_open_event") {
      const { data } = await supabase
        .from("trips")
        .select("id")
        .eq("client_id", entityId)
        .in("status", ["inquiry", "proposal", "confirmed"])
        .limit(1);
      passed = data && data.length > 0;
    } else if (filter.type === "form_submitted") {
      const { data } = await supabase
        .from("form_submissions")
        .select("id")
        .eq("client_id", entityId)
        .eq("form_id", filter.value)
        .limit(1);
      passed = data && data.length > 0;
    } else if (filter.type === "form_not_submitted") {
      const { data } = await supabase
        .from("form_submissions")
        .select("id")
        .eq("client_id", entityId)
        .eq("form_id", filter.value)
        .limit(1);
      passed = !data || data.length === 0;
    }

    results.push(passed);
  }

  // Evaluate logic
  const pass = conditions.logic === "and"
    ? results.every((r) => r)
    : results.some((r) => r);

  return { pass, on_fail: conditions.on_fail || "skip" };
}

// ───────────────────────────────────────────────
// PULL + STOP TRIGGERS
// Evaluate canvas pull/stop triggers against currently-enrolled contacts.
// - Stop: cancel all pending step runs + mark enrollment exited.
// - Pull: cancel pending step runs + schedule the pull's target folder's first step.
// Both are no-ops when the contact does not currently match the trigger condition.
// ───────────────────────────────────────────────
async function processPullAndStopTriggers(supabase: any, flow: any, results: any) {
  const mat = flow?.conditions?.materialization || {};
  const pullRoutes: any[] = Array.isArray(mat.pullRoutes) ? mat.pullRoutes : [];
  const stopRoutes: any[] = Array.isArray(mat.stopRoutes) ? mat.stopRoutes : [];
  if (pullRoutes.length === 0 && stopRoutes.length === 0) return;

  // Get all active enrollments for this flow
  const { data: activeEnrollments } = await supabase
    .from("flow_enrollments")
    .select("id, entity_id, entity_type")
    .eq("flow_id", flow.id)
    .eq("status", "active");

  if (!activeEnrollments || activeEnrollments.length === 0) return;

  const contactIds = activeEnrollments
    .filter((e: any) => e.entity_type === "contact")
    .map((e: any) => e.entity_id);
  if (contactIds.length === 0) return;

  // Fetch current tag set for all enrolled contacts (only tag_added pulls/stops supported now)
  const tagsByContact = new Map<string, Set<string>>();
  for (let i = 0; i < contactIds.length; i += 1000) {
    const chunk = contactIds.slice(i, i + 1000);
    const { data: tagRows } = await supabase
      .from("contact_tags")
      .select("client_id, tag_id")
      .in("client_id", chunk);
    for (const r of tagRows || []) {
      if (!tagsByContact.has(r.client_id)) tagsByContact.set(r.client_id, new Set());
      tagsByContact.get(r.client_id)!.add(r.tag_id);
    }
  }

  const enrollmentByEntity = new Map<string, { id: string }>();
  for (const e of activeEnrollments) enrollmentByEntity.set(e.entity_id, { id: e.id });

  // Lead Type stop/pull routes: match contacts whose current lead type equals the trigger's lead type
  const canvasTrigs = flow?.conditions?.canvas_triggers || {};
  const routeLeadType = (r: any): string | null =>
    r?.triggerValue === "contact_type_changed" ? (canvasTrigs[r.triggerNodeId]?.leadType || null) : null;
  const typeByContact = new Map<string, string | null>();
  if ([...stopRoutes, ...pullRoutes].some((r) => routeLeadType(r))) {
    for (let i = 0; i < contactIds.length; i += 500) {
      const { data: rows } = await supabase.from("clients").select("id, client_type").in("id", contactIds.slice(i, i + 500));
      for (const r of rows || []) typeByContact.set(r.id, r.client_type);
    }
  }
  const leadMatches = (r: any): string[] => {
    const lt = routeLeadType(r);
    if (!lt) return [];
    return contactIds.filter((id: string) => typeByContact.get(id) === lt);
  };

  // ── STOP: any active enrollment whose contact has a stop-trigger tag → exit ──
  const enrollmentsToExit: string[] = [];
  for (const stop of stopRoutes) {
    const stopTagIds: string[] = stop.tagIds || [];
    for (const [contactId, tagSet] of tagsByContact.entries()) {
      if (stopTagIds.length === 0) break;
      const hit = stopTagIds.some((t) => tagSet.has(t));
      if (hit) {
        const enr = enrollmentByEntity.get(contactId);
        if (enr) enrollmentsToExit.push(enr.id);
      }
    }
    for (const cid of leadMatches(stop)) {
      const enr = enrollmentByEntity.get(cid);
      if (enr) enrollmentsToExit.push(enr.id);
    }
  }

  if (enrollmentsToExit.length > 0) {
    const uniqueExits = Array.from(new Set(enrollmentsToExit));
    const nowIso = new Date().toISOString();
    // Cancel all scheduled runs
    for (let i = 0; i < uniqueExits.length; i += 200) {
      const chunk = uniqueExits.slice(i, i + 200);
      await supabase
        .from("flow_step_runs")
        .update({ status: "skipped", completed_at: nowIso })
        .in("enrollment_id", chunk)
        .eq("status", "scheduled");
      await supabase
        .from("flow_enrollments")
        .update({ status: "exited", exit_reason: "stop_trigger" })
        .in("id", chunk);
    }
    console.log(`[process-flows] Stop trigger evicted ${uniqueExits.length} enrollments from flow ${flow.id}`);
  }

  // Refresh active set after stop evictions
  const exitedSet = new Set(enrollmentsToExit);

  // ── PULL: any active enrollment whose contact has a pull-trigger tag → jump ──
  // Pull is one-shot per (enrollment, pullRoute) — only fire if the enrollment
  // hasn't already been pulled to this target step (avoid loops).
  for (const pull of pullRoutes) {
    if (!pull.targetStepId) continue;
    const pullTagIds: string[] = pull.tagIds || [];
    const matchedSet = new Set<string>();
    for (const [contactId, tagSet] of tagsByContact.entries()) {
      if (pullTagIds.length === 0) break;
      if (!pullTagIds.some((t) => tagSet.has(t))) continue;
      const enr = enrollmentByEntity.get(contactId);
      if (!enr || exitedSet.has(enr.id)) continue;
      matchedSet.add(enr.id);
    }
    for (const cid of leadMatches(pull)) {
      const enr = enrollmentByEntity.get(cid);
      if (enr && !exitedSet.has(enr.id)) matchedSet.add(enr.id);
    }
    const matchedEnrollmentIds = [...matchedSet];
    if (matchedEnrollmentIds.length === 0) continue;

    // Filter out enrollments that already have a run for this target step (already pulled here)
    const alreadyPulled = new Set<string>();
    for (let i = 0; i < matchedEnrollmentIds.length; i += 200) {
      const chunk = matchedEnrollmentIds.slice(i, i + 200);
      const { data: existing } = await supabase
        .from("flow_step_runs")
        .select("enrollment_id")
        .in("enrollment_id", chunk)
        .eq("step_id", pull.targetStepId);
      for (const r of existing || []) alreadyPulled.add(r.enrollment_id);
    }
    const toPull = matchedEnrollmentIds.filter((id) => !alreadyPulled.has(id));
    if (toPull.length === 0) continue;

    const nowIso = new Date().toISOString();
    // Cancel any pending scheduled runs for these enrollments, then queue jump target
    for (let i = 0; i < toPull.length; i += 200) {
      const chunk = toPull.slice(i, i + 200);
      await supabase
        .from("flow_step_runs")
        .update({ status: "skipped", completed_at: nowIso })
        .in("enrollment_id", chunk)
        .eq("status", "scheduled");

      const newRuns = chunk.map((enrollmentId) => ({
        enrollment_id: enrollmentId,
        step_id: pull.targetStepId,
        scheduled_at: nowIso,
        status: "scheduled",
      }));
      const { error: insErr } = await supabase
        .from("flow_step_runs")
        .upsert(newRuns, { onConflict: "enrollment_id,step_id", ignoreDuplicates: true });
      if (insErr) results.errors.push(`Pull insert error: ${insErr.message}`);
    }
    console.log(`[process-flows] Pull trigger jumped ${toPull.length} enrollments to step ${pull.targetStepId}`);
  }
}


async function runScheduledSteps(supabase: any, results: any, flowIdFilter: string | null = null) {
  const now = new Date().toISOString();

  let query = supabase
    .from("flow_step_runs")
    .select(`
      id, enrollment_id, step_id, scheduled_at,
      flow_steps!inner(
        id, action_type, name, subject, body, is_batch, sort_order,
        flow_id, delay_days, delay_time, schedule_type, scheduled_date, conditions,
        flows!inner(id, org_id, conditions, trigger_entity, status)
      ),
      flow_enrollments!inner(id, entity_id, entity_type, flow_id, status)
    `)
    .eq("status", "scheduled")
    .lte("scheduled_at", now)
    .eq("flow_enrollments.status", "active")
    .limit(500);

  if (flowIdFilter) {
    query = query.eq("flow_enrollments.flow_id", flowIdFilter);
  }

  const { data: dueRunsRaw, error } = await query;

  // Sort due runs deterministically: oldest scheduled first, then by sort_order
  // within an enrollment. This prevents a higher-sort-order step from running
  // before a lower one and prematurely closing the enrollment.
  const dueRuns = (dueRunsRaw || []).slice().sort((a: any, b: any) => {
    const sa = a.scheduled_at || "";
    const sb = b.scheduled_at || "";
    if (sa !== sb) return sa < sb ? -1 : 1;
    const oa = a.flow_steps?.sort_order ?? 0;
    const ob = b.flow_steps?.sort_order ?? 0;
    return oa - ob;
  });

  if (error) {
    results.errors.push(`Step runner query error: ${error.message}`);
    return;
  }

  for (const run of dueRuns || []) {
    try {
      // ── ATOMIC CLAIM: prevent duplicate processing by cron race conditions ──
      // Only proceed if we successfully transition from "scheduled" to "processing"
      const { data: claimed, error: claimErr } = await supabase
        .from("flow_step_runs")
        .update({ status: "processing" })
        .eq("id", run.id)
        .eq("status", "scheduled")
        .select("id");

      if (claimErr || !claimed || claimed.length === 0) {
        // Another cron instance already claimed this run
        console.log("[process-flows] Skipping already-claimed run:", run.id);
        continue;
      }

      const step = run.flow_steps;
      const enrollment = run.flow_enrollments;
      const flow = step.flows;

      // ── RE-CHECK enrollment status: catch manual removals that happened after the query ──
      const { data: freshEnrollment } = await supabase
        .from("flow_enrollments")
        .select("status")
        .eq("id", enrollment.id)
        .single();

      if (!freshEnrollment || freshEnrollment.status !== "active") {
        console.log(`[process-flows] Enrollment ${enrollment.id} is no longer active (status: ${freshEnrollment?.status}), skipping run ${run.id}`);
        await supabase
          .from("flow_step_runs")
          .update({ status: "skipped", completed_at: now })
          .eq("id", run.id);
        continue;
      }

      // Re-check stop conditions
      const shouldStop = await checkStopConditions(
        supabase,
        flow,
        enrollment.entity_id,
        enrollment.entity_type
      );

      // Also check if contact is unsubscribed
      let isUnsubscribed = false;
      if (enrollment.entity_type === "contact") {
        const { data: unsub } = await supabase
          .from("clients")
          .select("is_unsubscribed")
          .eq("id", enrollment.entity_id)
          .single();
        isUnsubscribed = unsub?.is_unsubscribed === true;
      }

      if (shouldStop || isUnsubscribed) {
        await supabase
          .from("flow_enrollments")
          .update({ status: "exited", exit_reason: isUnsubscribed ? "unsubscribed" : "stop_condition_met" })
          .eq("id", enrollment.id);

        await supabase
          .from("flow_step_runs")
          .update({ status: "skipped", completed_at: now })
          .eq("id", run.id);

        continue;
      }

      // Check step-specific conditions (if/then filters)
      const stepCondResult = await checkStepConditions(
        supabase,
        step,
        enrollment.entity_id,
        enrollment.entity_type
      );

      if (!stepCondResult.pass) {
        if (stepCondResult.on_fail === "stop") {
          // Exit the enrollment entirely
          await supabase
            .from("flow_enrollments")
            .update({ status: "exited", exit_reason: "step_condition_failed" })
            .eq("id", enrollment.id);
        }
        // Skip this step run
        await supabase
          .from("flow_step_runs")
          .update({ status: "skipped", completed_at: now })
          .eq("id", run.id);

        // If on_fail is "skip", still schedule the next step
        if (stepCondResult.on_fail === "skip") {
          await scheduleNextStep(supabase, step, enrollment);
        }
        continue;
      }

      // ── Quiet Hours Guard (TCPA/CASL) ──
      // Re-check quiet hours just before sending. If the run somehow lands
      // outside 8 AM – 9 PM in the org's local timezone, push it forward.
      // This catches edge cases: cron drift, server outages backing up the
      // queue, manual reschedules, or older rows scheduled before this fix.
      const isAutomatedSend =
        step.action_type === "auto_email" ||
        step.action_type === "email" ||
        step.action_type === "sms" ||
        step.action_type === "auto_sms" ||
        step.action_type === "mms";
      if (isAutomatedSend) {
        const orgTimezone = await getOrgTimezone(supabase, flow.org_id);
        const nowDate = new Date();
        const localHour = getLocalHour(nowDate, orgTimezone);
        if (localHour < QUIET_HOURS_START || localHour >= QUIET_HOURS_END) {
          const nextAllowed = enforceQuietHours(nowDate, orgTimezone);
          console.log(`[process-flows] Quiet hours block (tz=${orgTimezone}, localHour=${localHour}). Rescheduling run ${run.id} to ${nextAllowed.toISOString()}`);
          await supabase
            .from("flow_step_runs")
            .update({ scheduled_at: nextAllowed.toISOString(), status: "scheduled" })
            .eq("id", run.id);
          continue;
        }
      }

      // ── 24h Email Throttle ──
      const isEmailAction = step.action_type === "auto_email" || step.action_type === "email";
      const throttleEnabled = flow.conditions?.email_throttle_24h === true;

      if (isEmailAction && throttleEnabled) {
        // Check if this contact received an email from this flow in the last 24 hours
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        // Look for completed email step runs for this enrollment in the last 24h
        const { data: recentRuns } = await supabase
          .from("flow_step_runs")
          .select("id, completed_at, flow_steps!inner(action_type)")
          .eq("enrollment_id", enrollment.id)
          .eq("status", "completed")
          .gte("completed_at", twentyFourHoursAgo)
          .in("flow_steps.action_type", ["auto_email", "email"])
          .limit(1);

        if (recentRuns && recentRuns.length > 0) {
          // Reschedule this run back to "scheduled" with a future time, respecting quiet hours
          const lastSent = new Date(recentRuns[0].completed_at);
          const orgTimezone = await getOrgTimezone(supabase, flow.org_id);
          const nextAllowed = enforceQuietHours(
            new Date(lastSent.getTime() + 24 * 60 * 60 * 1000),
            orgTimezone
          );
          console.log(`[process-flows] Throttle: contact ${enrollment.entity_id} received email at ${lastSent.toISOString()}, rescheduling to ${nextAllowed.toISOString()}`);

          await supabase
            .from("flow_step_runs")
            .update({ scheduled_at: nextAllowed.toISOString(), status: "scheduled" })
            .eq("id", run.id);
          continue;
        }
      }

      // Execute the step action
      // Only task-based actions can use batch todo mode
      const isTaskAction = ["email", "sms", "phone", "todo"].includes(step.action_type);
      if (step.is_batch && isTaskAction) {
        await executeOrAppendBatchTodo(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "auto_email") {
        await executeAutoEmail(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "auto_sms") {
        await executeAutoSms(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "email") {
        await executeCreateEmailTodo(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "sms") {
        await executeCreateSmsTodo(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "phone") {
        await executeCreatePhoneTodo(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "todo") {
        await executeCreateTodo(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "webhook") {
        await executeWebhook(supabase, step, enrollment, flow, run.id);
      } else if (step.action_type === "update_contact") {
        await executeUpdateContact(supabase, step, enrollment, flow);
      } else if (step.action_type === "add_tag") {
        await executeAddTag(supabase, step, enrollment, flow);
      } else if (step.action_type === "remove_tag") {
        await executeRemoveTag(supabase, step, enrollment, flow);
      } else if (step.action_type === "change_lead_type") {
        await executeChangeLeadType(supabase, step, enrollment, flow);
      } else if (step.action_type === "change_pipeline_stage") {
        await executeChangePipelineStage(supabase, step, enrollment, flow);
      } else if (step.action_type === "assign_member") {
        await executeAssignMember(supabase, step, enrollment, flow);
      } else if (step.action_type === "add_note") {
        await executeAddNote(supabase, step, enrollment, flow);
      } else if (step.action_type === "send_push") {
        await executeSendPush(supabase, step, enrollment, flow);
      } else if (step.action_type === "delay") {
        // Delay is a no-op at execute time; scheduling already handled the wait.
        // If the resolved schedule date was in the past, scheduleNextStep skipped it.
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
      const errMsg = String(e?.message || e || "Unknown error").slice(0, 500);
      results.errors.push(`Step run error ${run.id}: ${errMsg}`);
      await supabase
        .from("flow_step_runs")
        .update({ status: "failed", completed_at: now, error_message: errMsg })
        .eq("id", run.id);
    }
  }
}

// ───────────────────────────────────────────
// ACTIONS
// ───────────────────────────────────────────

// Auto Email: always sends via connected inbox, marks step as failed if no inbox
function isInvalidGrantResponse(sendRes: Response, payload: any) {
  const type = String(payload?.error?.type || payload?.type || "").toLowerCase();
  const message = String(payload?.error?.message || payload?.message || payload?.error || "").toLowerCase();

  return (
    sendRes.status === 401 ||
    sendRes.status === 403 ||
    type.includes("authentication_error") ||
    message.includes("grant status is invalid") ||
    message.includes("reauthenticate") ||
    message.includes("request forbidden")
  );
}

function buildComplianceFooter(
  org: { name?: string | null; mailing_address?: string | null; contact_email?: string | null } | null,
  unsubUrl: string
): string {
  const companyName = org?.name || "this organization";
  const mailingAddress = org?.mailing_address || "";
  const contactEmail = org?.contact_email || "";

  const parts: string[] = [];
  if (companyName) parts.push(companyName);
  if (mailingAddress) parts.push(mailingAddress);
  if (contactEmail) parts.push(contactEmail);

  const infoLine = parts.filter(Boolean).join(" · ");

  return `
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e5e5;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td style="text-align:center;padding:16px 24px;">
      ${infoLine ? `<p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0 0 6px 0;line-height:1.5;">${infoLine}</p>` : ""}
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0;line-height:1.5;">
        You received this email because you are a contact of ${companyName}.
        <a href="${unsubUrl}" style="color:#999999;text-decoration:underline;" target="_blank">Unsubscribe</a>
      </p>
    </td></tr>
  </table>
</div>`;
}

function injectComplianceFooter(html: string, footer: string): string {
  if (!footer) return html;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${footer}</body>`);
  }
  return html + footer;
}

async function deactivateConnectedAccount(supabase: any, accountId: string) {
  const { error } = await supabase
    .from("connected_email_accounts")
    .update({ is_active: false })
    .eq("id", accountId);

  if (error) {
    console.error("Failed to deactivate invalid connected account:", accountId, error);
  }
}

async function executeAutoEmail(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const cfg = step?.conditions?.action_config || {};
  const { data: client } = await supabase
    .from("clients")
    .select("email, first_name, last_name, phone, company_name, is_unsubscribed, owner_user_id")
    .eq("id", enrollment.entity_id)
    .single();

  if (!client?.email) throw new Error("Contact has no email address");
  if (client.is_unsubscribed) throw new Error("Contact has unsubscribed — skipping auto email");

  // Fallback: if step body/subject are missing but a template_id was stored
  // on the step (or its config), resolve the template on-the-fly so that
  // pre-existing flow_steps (saved before materialize fetched template bodies)
  // still send the correct content instead of an empty email.
  let stepSubject = step.subject || cfg.subject;
  let stepBody = step.body;
  if (!stepBody) {
    const tmplId = step?.conditions?.template_id || step?.conditions?.templateId || cfg.templateId;
    if (tmplId) {
      const { data: tmpl } = await supabase
        .from("message_templates")
        .select("subject, body")
        .eq("id", tmplId)
        .maybeSingle();
      if (tmpl) {
        stepSubject = stepSubject || tmpl.subject || null;
        stepBody = stepBody || tmpl.body || null;
      }
    }
  }

  const subject = replaceTokens(stepSubject || step.name || "Email", client);
  const previewText = cfg.previewText ? replaceTokens(String(cfg.previewText), client) : "";
  const body = replaceTokens(stepBody || "", client);

  const { data: orgData } = await supabase
    .from("organizations")
    .select("owner_id, name, contact_email, mailing_address")
    .eq("id", flow.org_id)
    .single();

  // Resolve sender per cfg.senderMode (main | contact_owner | specific). Falls back to org owner.
  const senderMode = cfg.senderMode || "main";
  let createdBy: string = orgData?.owner_id || flow.org_id;
  if (senderMode === "contact_owner" && client.owner_user_id) {
    createdBy = client.owner_user_id;
  } else if (senderMode === "specific" && cfg.senderUserId) {
    createdBy = cfg.senderUserId;
  }

  const appUrl = Deno.env.get("APP_URL") || "https://app.eventquo.com";
  const unsubToken = crypto.randomUUID();
  const unsubUrl = `${appUrl}/unsubscribe?token=${unsubToken}`;

  const { error: unsubInsertError } = await supabase.from("email_unsubscribe_tokens").upsert({
    email: client.email.trim(),
    token: unsubToken,
    used_at: null,
    org_id: flow.org_id,
  }, { onConflict: "email,org_id" });

  if (unsubInsertError) {
    console.error("Failed to create unsubscribe token for auto email:", unsubInsertError);
  }

  const complianceFooter = buildComplianceFooter(orgData, unsubUrl);
  // Hidden preview text shown by inboxes after the subject line
  const previewBlock = previewText
    ? `<div style="display:none;font-size:1px;color:#fefefe;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${previewText}</div>`
    : "";
  const finalBody = injectComplianceFooter(previewBlock + body, complianceFooter);

  // Must have a connected inbox (newest first)
  const { data: connectedAccounts, error: accountErr } = await supabase
    .from("connected_email_accounts")
    .select("id, email_address, refresh_token, account_id, created_at")
    .eq("user_id", createdBy)
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (accountErr) {
    throw new Error(`Failed to read connected inbox: ${accountErr.message}`);
  }

  if (!connectedAccounts || connectedAccounts.length === 0) {
    throw new Error("No connected inbox found for automated email");
  }

  const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
  if (!NYLAS_API_KEY) {
    throw new Error("Email integration not configured");
  }

  for (const emailAccount of connectedAccounts) {
    const grantId = emailAccount.refresh_token || emailAccount.account_id;
    if (!grantId) continue;

    const sendRes = await fetch(`https://api.us.nylas.com/v3/grants/${grantId}/messages/send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${NYLAS_API_KEY}`,
        Accept: "application/json",
      },
      body: JSON.stringify({
        subject,
        body: finalBody,
        to: [{ email: client.email.trim() }],
        tracking_options: { opens: true, links: true, thread_replies: true },
        custom_headers: [
          { name: "List-Unsubscribe", value: `<${unsubUrl}>` },
          { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
        ],
      }),
    });

    const sendRaw = await sendRes.text();
    let sendData: any = {};
    try {
      sendData = sendRaw ? JSON.parse(sendRaw) : {};
    } catch {
      sendData = { raw: sendRaw };
    }

    if (sendRes.ok) {
      await supabase.from("emails").insert({
        user_id: createdBy,
        account_id: emailAccount.id,
        external_message_id: sendData.data?.id || sendData.id || null,
        thread_id: sendData.data?.thread_id || null,
        subject,
        body: finalBody,
        sender: emailAccount.email_address || "",
        recipient: client.email,
        direction: "outbound",
        client_id: enrollment.entity_id,
        sent_at: new Date().toISOString(),
      });
      return;
    }

    console.error("Auto email send failed:", sendData);

    if (isInvalidGrantResponse(sendRes, sendData)) {
      await deactivateConnectedAccount(supabase, emailAccount.id);
      continue;
    }

    throw new Error(`Failed to send automated email: ${sendRes.status}`);
  }

  throw new Error("Connected inbox authorization expired. Please reconnect your inbox in Email Sync.");
}

// Email Task: always creates a todo for manual sending (no auto-send)
async function executeCreateEmailTodo(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const { data: client } = await supabase
    .from("clients")
    .select("email, first_name, last_name, phone, company_name")
    .eq("id", enrollment.entity_id)
    .single();

  if (!client?.email) return;

  const subject = replaceTokens(step.subject || step.name || "Email", client);
  const body = replaceTokens(step.body || "", client);

  const { data: orgData } = await supabase
    .from("organizations")
    .select("owner_id")
    .eq("id", flow.org_id)
    .single();
  const createdBy = orgData?.owner_id || flow.org_id;

  const { data: todo, error } = await supabase
    .from("todos")
    .insert({
      title: `Email: ${subject}`,
      description: `Send email to ${client.first_name || ""} ${client.last_name || ""}`,
      org_id: flow.org_id,
      created_by: createdBy,
      client_id: enrollment.entity_id,
      source: "flow",
      flow_step_id: step.id,
      priority: "medium",
      status: "open",
      action_type: "email",
      action_subject: subject,
      action_body: body,
      action_recipient: client.email,
    })
    .select("id")
    .single();

  if (error) throw error;

  if (todo) {
    await supabase
      .from("flow_step_runs")
      .update({ created_todo_id: todo.id })
      .eq("id", runId);
  }
}

function toE164(raw: string, fromNumber: string): string | null {
  const trimmed = (raw || "").trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  if (trimmed.startsWith("+")) return digits.length >= 8 ? `+${digits}` : null;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  const fromDigits = (fromNumber || "").replace(/\D/g, "");
  const knownCodes = ["61", "44", "64", "353", "27", "49", "33", "34", "39", "31", "52"];
  const cc = fromDigits.startsWith("1") ? "1" : (knownCodes.find((c) => fromDigits.startsWith(c)) || "1");
  if (cc === "1") {
    if (digits.length === 10) return `+1${digits}`;
    if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
    return null;
  }
  const national = digits.startsWith("0") ? digits.slice(1) : digits;
  if (digits.startsWith(cc) && !digits.startsWith("0") && digits.length > 9) return `+${digits}`;
  return national.length >= 7 ? `+${cc}${national}` : null;
}

// Auto SMS: sends SMS automatically via Twilio
async function executeAutoSms(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const { data: client } = await supabase
    .from("clients")
    .select("phone, first_name, last_name, email")
    .eq("id", enrollment.entity_id)
    .single();

  if (!client?.phone) {
    console.log("[process-flows] auto_sms: no phone for contact", enrollment.entity_id);
    return;
  }

  const smsBody = replaceTokens(step.body || step.subject || "", client);

  // Get Twilio connection for this org
  const { data: twilio } = await supabase
    .from("org_twilio_connections")
    .select("account_sid, auth_token, phone_number")
    .eq("org_id", flow.org_id)
    .eq("is_active", true)
    .single();

  if (!twilio || !twilio.phone_number) {
    console.log("[process-flows] auto_sms: no Twilio connection for org", flow.org_id);
    return;
  }

  const toNumber = toE164(client.phone, twilio.phone_number);
  if (!toNumber) {
    throw new Error(`Contact phone number "${client.phone}" is not a valid mobile number. Update it with the country code (e.g. +61 405 984 XXX).`);
  }

  const twilioRes = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: "Basic " + btoa(`${twilio.account_sid}:${twilio.auth_token}`),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: toNumber,
        From: twilio.phone_number,
        Body: smsBody,
      }),
    }
  );

  const twilioData = await twilioRes.json();
  if (!twilioRes.ok) {
    console.error("[process-flows] auto_sms Twilio error:", twilioData);
    throw new Error(`Twilio SMS error: ${twilioData.message || JSON.stringify(twilioData)}`);
  }

  // Log to sms_log
  await supabase.from("sms_log").insert({
    org_id: flow.org_id,
    to_number: toNumber,
    from_number: twilio.phone_number,
    body: smsBody,
    status: twilioData.status || "sent",
    direction: "outbound",
    twilio_sid: twilioData.sid,
    client_id: enrollment.entity_id,
  });

  console.log("[process-flows] auto_sms sent to", client.phone, "sid:", twilioData.sid);
}

async function executeCreateSmsTodo(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const { data: client } = await supabase
    .from("clients")
    .select("phone, first_name, last_name")
    .eq("id", enrollment.entity_id)
    .single();

  const body = replaceTokens(step.body || step.subject || "", client || {});

  const { data: orgData } = await supabase
    .from("organizations")
    .select("owner_id")
    .eq("id", flow.org_id)
    .single();
  const createdBy = orgData?.owner_id || flow.org_id;

  const { data: todo, error } = await supabase
    .from("todos")
    .insert({
      title: `Message: ${step.subject || step.name || "Send Message"}`,
      description: `Send message to ${client?.first_name || ""} ${client?.last_name || ""}`,
      org_id: flow.org_id,
      created_by: createdBy,
      client_id: enrollment.entity_id,
      source: "flow",
      flow_step_id: step.id,
      priority: "medium",
      status: "open",
      action_type: "sms",
      action_body: body,
      action_recipient: client?.phone || null,
    })
    .select("id")
    .single();

  if (error) throw error;

  if (todo) {
    await supabase
      .from("flow_step_runs")
      .update({ created_todo_id: todo.id })
      .eq("id", runId);
  }
}

// Resolve a task assignee per cfg.assigneeMode (main | contact_owner | specific)
function resolveAssignee(cfg: any, orgOwner: string | null, contactOwner: string | null): string | null {
  const mode = cfg?.assigneeMode || "main";
  if (mode === "contact_owner") return contactOwner || orgOwner;
  if (mode === "specific") return cfg?.assigneeUserId || orgOwner;
  return orgOwner;
}

// Resolve a task due_date (YYYY-MM-DD) per cfg.dueMode (none | days | specific)
function resolveDueDate(cfg: any): string | null {
  const mode = cfg?.dueMode || "none";
  if (mode === "specific" && cfg?.dueDate) return cfg.dueDate;
  if (mode === "days") {
    const offset = parseInt(cfg?.dueOffsetDays ?? 0, 10) || 0;
    const d = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

async function executeCreatePhoneTodo(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const cfg = step?.conditions?.action_config || {};
  const { data: client } = await supabase
    .from("clients")
    .select("phone, first_name, last_name, owner_user_id")
    .eq("id", enrollment.entity_id)
    .single();

  const { data: orgData } = await supabase
    .from("organizations")
    .select("owner_id")
    .eq("id", flow.org_id)
    .single();
  const createdBy = orgData?.owner_id || flow.org_id;

  const title = replaceTokens(cfg.title || step.subject || step.name || "Phone Contact", client || {});
  const description = replaceTokens(
    cfg.description || step.body || `Call ${client?.first_name || ""} ${client?.last_name || ""}`,
    client || {}
  );

  const { data: todo, error } = await supabase
    .from("todos")
    .insert({
      title: `Call: ${title}`,
      description,
      org_id: flow.org_id,
      created_by: createdBy,
      client_id: enrollment.entity_id,
      source: "flow",
      flow_step_id: step.id,
      priority: cfg.priority || "medium",
      status: "open",
      action_type: "phone",
      action_recipient: client?.phone || null,
      assigned_to: resolveAssignee(cfg, createdBy, client?.owner_user_id || null),
      due_date: resolveDueDate(cfg),
    })
    .select("id")
    .single();

  if (error) throw error;
  if (todo) {
    await supabase.from("flow_step_runs").update({ created_todo_id: todo.id }).eq("id", runId);
  }
}

async function executeCreateTodo(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const cfg = step?.conditions?.action_config || {};
  const condRoot = step?.conditions || {};
  const isExplode = !step.is_batch;
  const priority = cfg.priority || condRoot.priority || flow.conditions?.[`step_${step.id}_priority`] || "medium";

  const { data: orgData } = await supabase
    .from("organizations").select("owner_id").eq("id", flow.org_id).single();
  const createdBy = orgData?.owner_id || flow.org_id;

  // Resolve list_id: explicit choice → fallback to org's "general" system list
  let listId: string | null = cfg.list_id || condRoot.list_id || null;
  if (!listId) {
    const { data: generalList } = await supabase
      .from("todo_lists")
      .select("id")
      .eq("org_id", flow.org_id)
      .eq("system_key", "general")
      .maybeSingle();
    listId = generalList?.id || null;
  }

  if (isExplode && enrollment.entity_type === "contact") {
    const { data: client } = await supabase
      .from("clients").select("email, first_name, last_name, owner_user_id")
      .eq("id", enrollment.entity_id).single();

    const title = replaceTokens(cfg.title || step.subject || step.name || "Flow Task", client || {});
    const description = replaceTokens(cfg.description || step.body || "", client || {}) || null;

    const { data: todo, error } = await supabase
      .from("todos")
      .insert({
        title, description,
        org_id: flow.org_id, created_by: createdBy, client_id: enrollment.entity_id,
        source: "flow", flow_step_id: step.id, priority, status: "open",
        list_id: listId,
        assigned_to: resolveAssignee(cfg, createdBy, client?.owner_user_id || null),
        due_date: resolveDueDate(cfg),
      })
      .select("id").single();
    if (error) throw error;
    if (todo) await supabase.from("flow_step_runs").update({ created_todo_id: todo.id }).eq("id", runId);
  } else {
    const { data: todo, error } = await supabase
      .from("todos")
      .insert({
        title: cfg.title || step.subject || step.name || "Flow Task",
        description: cfg.description || step.body || null,
        org_id: flow.org_id, created_by: createdBy,
        client_id: enrollment.entity_type === "contact" ? enrollment.entity_id : null,
        source: "flow", flow_step_id: step.id, priority, status: "open",
        list_id: listId,
        assigned_to: resolveAssignee(cfg, createdBy, null),
        due_date: resolveDueDate(cfg),
      })
      .select("id").single();
    if (error) throw error;
    if (todo) await supabase.from("flow_step_runs").update({ created_todo_id: todo.id }).eq("id", runId);
  }
}


async function executeWebhook(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  const webhookUrl = step.subject; // URL is stored in subject field
  if (!webhookUrl) {
    throw new Error("Webhook URL not configured");
  }

  // Get contact data
  const { data: client } = await supabase
    .from("clients")
    .select("*")
    .eq("id", enrollment.entity_id)
    .single();

  // Get contact tags
  const { data: contactTags } = await supabase
    .from("contact_tags")
    .select("tag_id, tags(id, name, color)")
    .eq("client_id", enrollment.entity_id);

  // Get contact's trips/events
  const { data: trips } = await supabase
    .from("trips")
    .select("id, title, event_date, status, event_type")
    .eq("client_id", enrollment.entity_id)
    .order("event_date", { ascending: false })
    .limit(10);

  // Build payload
  const payload = {
    event: "flow_step_executed",
    timestamp: new Date().toISOString(),
    flow: {
      id: flow.id,
      name: flow.name || null,
      org_id: flow.org_id,
    },
    step: {
      id: step.id,
      name: step.name,
      action_type: step.action_type,
      sort_order: step.sort_order,
    },
    enrollment: {
      id: enrollment.id,
      entity_type: enrollment.entity_type,
      status: enrollment.status,
      triggered_at: enrollment.triggered_at,
    },
    contact: client ? {
      id: client.id,
      first_name: client.first_name,
      last_name: client.last_name,
      email: client.email,
      phone: client.phone,
      company_name: client.company_name,
      client_type: client.client_type,
      location: client.location,
      source: client.source,
      notes: client.notes,
      created_at: client.created_at,
      tags: (contactTags || []).map((ct: any) => ({
        id: ct.tags?.id,
        name: ct.tags?.name,
        color: ct.tags?.color,
      })),
    } : null,
    events: trips || [],
  };

  // Parse custom headers if provided
  let customHeaders: Record<string, string> = {};
  if (step.body) {
    try {
      customHeaders = JSON.parse(step.body);
    } catch (e) {
      // Invalid JSON, ignore custom headers
    }
  }

  // Send webhook
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...customHeaders,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Webhook failed with status ${response.status}: ${errorText}`);
  }

  // Consume response body to prevent resource leak
  await response.text();
}

// Resolve a single value for an Update Contact row per cfg valueMode
async function resolveUpdateValue(
  supabase: any,
  row: { field: string; valueMode: string; value?: string; sourceField?: string },
  client: any,
  customValuesById: Map<string, string>
): Promise<any> {
  if (row.valueMode === "today") {
    return new Date().toISOString();
  }
  if (row.valueMode === "trigger") {
    // Trigger payload data is not persisted on the enrollment — treat key as a static literal
    return row.value || null;
  }
  if (row.valueMode === "field") {
    const src = row.sourceField || "";
    if (src.startsWith("cf:")) {
      return customValuesById.get(src.slice(3)) || null;
    }
    return client?.[src] ?? null;
  }
  return row.value ?? null;
}

async function executeUpdateContact(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any
) {
  if (enrollment.entity_type !== "contact") return;
  const cfg = step?.conditions?.action_config || {};
  const updates: Array<any> = Array.isArray(cfg.updates)
    ? cfg.updates
    : (step.subject && step.body ? [{ field: step.subject, valueMode: "static", value: step.body }] : []);

  if (updates.length === 0) return;

  const { data: client } = await supabase
    .from("clients").select("*").eq("id", enrollment.entity_id).single();

  // Pre-load custom field values keyed by custom_field_id
  const { data: cfvRows } = await supabase
    .from("custom_field_values").select("custom_field_id, value").eq("entity_id", enrollment.entity_id);
  const customValuesById = new Map<string, string>();
  for (const r of (cfvRows || [])) customValuesById.set(r.custom_field_id, r.value);

  const standardPatch: Record<string, any> = {};
  const customFieldUpserts: Array<{ custom_field_id: string; entity_id: string; value: string | null }> = [];

  for (const u of updates) {
    if (!u.field) continue;
    const value = await resolveUpdateValue(supabase, u, client, customValuesById);

    if (u.field.startsWith("cf:")) {
      customFieldUpserts.push({
        custom_field_id: u.field.slice(3),
        entity_id: enrollment.entity_id,
        value: value == null ? null : String(value),
      });
    } else if (u.field === "notes") {
      const existing = standardPatch.notes ?? client?.notes ?? "";
      const stamped = `[Flow: ${flow.name || "Flow"}] ${value || ""}`;
      standardPatch.notes = existing ? `${existing}\n\n${stamped}` : stamped;
    } else {
      standardPatch[u.field] = value;
    }
  }

  if (Object.keys(standardPatch).length > 0) {
    const { error } = await supabase.from("clients").update(standardPatch).eq("id", enrollment.entity_id);
    if (error) throw error;
  }
  if (customFieldUpserts.length > 0) {
    const { error } = await supabase
      .from("custom_field_values")
      .upsert(customFieldUpserts, { onConflict: "custom_field_id,entity_id" });
    if (error) throw error;
  }
}

function getCfgTagIds(step: any): string[] {
  const cfg = step?.conditions?.action_config || {};
  if (Array.isArray(cfg.tagIds) && cfg.tagIds.length) return cfg.tagIds;
  if (cfg.tagId) return [cfg.tagId];
  if (step.subject) return [step.subject]; // legacy
  return [];
}

async function executeAddTag(supabase: any, step: any, enrollment: any, _flow: any) {
  if (enrollment.entity_type !== "contact") return;
  const tagIds = getCfgTagIds(step);
  if (tagIds.length === 0) return;

  const { data: existing } = await supabase
    .from("contact_tags").select("tag_id")
    .eq("client_id", enrollment.entity_id).in("tag_id", tagIds);
  const have = new Set((existing || []).map((r: any) => r.tag_id));
  const toInsert = tagIds.filter((t) => !have.has(t)).map((t) => ({ client_id: enrollment.entity_id, tag_id: t }));
  if (toInsert.length === 0) return;
  const { error } = await supabase.from("contact_tags").insert(toInsert);
  if (error) throw error;
}

async function executeRemoveTag(supabase: any, step: any, enrollment: any, _flow: any) {
  if (enrollment.entity_type !== "contact") return;
  const tagIds = getCfgTagIds(step);
  if (tagIds.length === 0) return;
  const { error } = await supabase
    .from("contact_tags").delete()
    .eq("client_id", enrollment.entity_id).in("tag_id", tagIds);
  if (error) throw error;
}

async function executeChangeLeadType(supabase: any, step: any, enrollment: any, _flow: any) {
  if (enrollment.entity_type !== "contact") return;
  const cfg = step?.conditions?.action_config || {};
  const newType = cfg.clientType;
  if (!newType) return;
  const { error } = await supabase.from("clients").update({ client_type: newType }).eq("id", enrollment.entity_id);
  if (error) throw error;
}

async function executeChangePipelineStage(supabase: any, step: any, enrollment: any, _flow: any) {
  if (enrollment.entity_type !== "contact") return;
  const cfg = step?.conditions?.action_config || {};
  const requiredType = cfg.clientType;
  const stageId = cfg.stageId;
  if (!stageId) {
    console.warn("[process-flows] change_pipeline_stage: missing stageId, skipping action", { stepId: step?.id, enrollmentId: enrollment?.id });
    return;
  }

  const { data: client } = await supabase
    .from("clients").select("client_type, pipeline_stage_dates").eq("id", enrollment.entity_id).single();
  if (!client) return;

  // Skip silently if the contact's lead type doesn't match the required one
  if (requiredType && client.client_type !== requiredType) {
    console.log("[process-flows] change_pipeline_stage: lead type mismatch, skipping", enrollment.entity_id);
    return;
  }

  const stageDate = cfg.stageDateMode === "specific" && cfg.stageDate
    ? cfg.stageDate
    : new Date().toISOString().slice(0, 10);

  const dates = { ...(client.pipeline_stage_dates || {}), [stageId]: stageDate };
  const { error } = await supabase
    .from("clients")
    .update({ pipeline_stage_id: stageId, pipeline_stage_dates: dates })
    .eq("id", enrollment.entity_id);
  if (error) throw error;
}

async function executeAssignMember(supabase: any, step: any, enrollment: any, flow: any) {
  if (enrollment.entity_type !== "contact") return;
  const cfg = step?.conditions?.action_config || {};
  const mode = cfg.assignMode || "specific";

  let userId: string | null = null;
  if (mode === "specific") {
    userId = cfg.assigneeUserId || null;
  } else if (mode === "round_robin") {
    const pool: string[] = Array.isArray(cfg.roundRobinPool) ? cfg.roundRobinPool : [];
    if (pool.length === 0) return;
    // Rotate based on current count of contacts already owned by pool members in this org
    const { data: ownedRows } = await supabase
      .from("clients").select("owner_user_id").eq("org_id", flow.org_id).in("owner_user_id", pool);
    const counts = new Map<string, number>(pool.map((u) => [u, 0]));
    for (const r of (ownedRows || [])) {
      if (r.owner_user_id) counts.set(r.owner_user_id, (counts.get(r.owner_user_id) || 0) + 1);
    }
    // Pick the user with the fewest assignments (deterministic round-robin tie-break by pool order)
    userId = pool.reduce((best, u) => (counts.get(u)! < counts.get(best)! ? u : best), pool[0]);
  }
  if (!userId) return;
  const { error } = await supabase.from("clients").update({ owner_user_id: userId }).eq("id", enrollment.entity_id);
  if (error) throw error;
}

async function executeAddNote(supabase: any, step: any, enrollment: any, flow: any) {
  if (enrollment.entity_type !== "contact") return;
  const cfg = step?.conditions?.action_config || {};
  const content = cfg.note || step.body || "";
  if (!content) return;

  const { data: orgData } = await supabase
    .from("organizations").select("owner_id").eq("id", flow.org_id).single();
  const userId = orgData?.owner_id || flow.org_id;

  const validTypes = new Set(["note", "call", "meeting", "email", "other"]);
  const noteType = validTypes.has(cfg.noteType) ? cfg.noteType : "other";

  const { error } = await supabase.from("client_comments").insert({
    client_id: enrollment.entity_id,
    user_id: userId,
    content,
    subject: cfg.subject || null,
    comm_type: noteType,
  });
  if (error) throw error;
}

async function executeSendPush(supabase: any, step: any, enrollment: any, flow: any) {
  const cfg = step?.conditions?.action_config || {};
  const title = cfg.title || step.subject || step.name || "Notification";
  const body = cfg.body || step.body || "";
  await supabase.functions.invoke("send-push-notification", {
    body: {
      type: "flow_notification",
      org_id: flow.org_id,
      title,
      body,
      contact_id: enrollment.entity_type === "contact" ? enrollment.entity_id : null,
    },
  }).catch((e: any) => console.error("[process-flows] send_push failed:", e));
}


async function scheduleNextStep(
  supabase: any,
  currentStep: any,
  enrollment: any
) {
  // Walk forward through steps; if a contact_date step resolves to "skip",
  // mark it skipped and continue to the step after it.
  let cursorSortOrder = currentStep.sort_order;

  while (true) {
    const { data: allSteps } = await supabase
      .from("flow_steps")
      .select("id, sort_order, delay_days, delay_time, status, schedule_type, scheduled_date, conditions, flows!inner(org_id)")
      .eq("flow_id", currentStep.flow_id)
      .eq("status", "live")
      .order("sort_order")
      .gt("sort_order", cursorSortOrder)
      .limit(1);

    if (!allSteps || allSteps.length === 0) {
      // Belt-and-braces: only mark the enrollment as completed if there are
      // genuinely no more pending step runs. The upfront backfill can pre-create
      // runs for sibling steps in the same folder; if any are still scheduled
      // or processing, we must not close the enrollment yet.
      const { count: pendingCount } = await supabase
        .from("flow_step_runs")
        .select("id", { count: "exact", head: true })
        .eq("enrollment_id", enrollment.id)
        .in("status", ["scheduled", "processing"]);

      if ((pendingCount || 0) === 0) {
        await supabase
          .from("flow_enrollments")
          .update({ status: "completed" })
          .eq("id", enrollment.id);
      }
      return;
    }

    const nextStep = allSteps[0];
    const orgTimezone = await getOrgTimezone(supabase, nextStep.flows?.org_id);

    let scheduledAt: string;
    if (nextStep.schedule_type === "contact_date") {
      const resolved = await resolveContactDateScheduledAt(
        supabase, nextStep, enrollment, orgTimezone, nextStep.delay_time
      );
      if (resolved === "skip") {
        // Insert a skipped run for traceability and advance cursor
        await supabase.from("flow_step_runs").upsert({
          enrollment_id: enrollment.id,
          step_id: nextStep.id,
          scheduled_at: new Date().toISOString(),
          status: "skipped",
          completed_at: new Date().toISOString(),
        }, { onConflict: "enrollment_id,step_id", ignoreDuplicates: true });
        cursorSortOrder = nextStep.sort_order;
        continue;
      }
      scheduledAt = resolved;
    } else {
      scheduledAt = computeScheduledAt(nextStep.delay_days, nextStep.delay_time, nextStep.schedule_type, nextStep.scheduled_date, orgTimezone);
    }

    await supabase.from("flow_step_runs").upsert({
      enrollment_id: enrollment.id,
      step_id: nextStep.id,
      scheduled_at: scheduledAt,
      status: "scheduled",
    }, { onConflict: "enrollment_id,step_id", ignoreDuplicates: true });
    return;
  }
}

// ───────────────────────────────────────────
// BATCH TODO: one shared todo per step, with explode option
// ───────────────────────────────────────────
async function executeOrAppendBatchTodo(
  supabase: any,
  step: any,
  enrollment: any,
  flow: any,
  runId: string
) {
  // Look for an existing open batch todo for this flow_step_id
  const { data: existing } = await supabase
    .from("todos")
    .select("id, batch_count, title")
    .eq("flow_step_id", step.id)
    .eq("org_id", flow.org_id)
    .in("status", ["open", "in_progress"])
    .limit(1);

  if (existing && existing.length > 0) {
    // Append to existing batch todo — increment batch_count
    const batchTodo = existing[0];
    await supabase
      .from("todos")
      .update({ batch_count: (batchTodo.batch_count || 1) + 1 })
      .eq("id", batchTodo.id);

    // Link step run to this batch todo
    await supabase
      .from("flow_step_runs")
      .update({ created_todo_id: batchTodo.id })
      .eq("id", runId);
    return;
  }

  // No existing batch todo — create one (without contact-specific tokens)
  const { data: orgData } = await supabase
    .from("organizations")
    .select("owner_id")
    .eq("id", flow.org_id)
    .single();
  const createdBy = orgData?.owner_id || flow.org_id;

  const actionLabel = step.action_type === "email" ? "Email" : step.action_type === "sms" ? "Message" : step.action_type === "phone" ? "Call" : "Task";
  const title = `${actionLabel}: ${step.subject || step.name || "Flow Task"}`;

  const insertPayload: any = {
    title,
    description: step.body || `Batch ${actionLabel.toLowerCase()} task from flow`,
    org_id: flow.org_id,
    created_by: createdBy,
    client_id: enrollment.entity_type === "contact" ? enrollment.entity_id : null,
    source: "flow",
    flow_step_id: step.id,
    priority: flow.conditions?.[`step_${step.id}_priority`] || "medium",
    status: "open",
    batch_count: 1,
    action_type: step.action_type,
  };

  if (step.action_type === "email") {
    insertPayload.action_subject = step.subject || step.name || "Email";
    insertPayload.action_body = step.body || "";
  } else if (step.action_type === "sms" || step.action_type === "phone") {
    insertPayload.action_body = step.body || "";
    // For batch SMS/phone, fetch the first contact's phone for the recipient
    if (enrollment.entity_type === "contact") {
      const { data: contactData } = await supabase
        .from("clients")
        .select("phone")
        .eq("id", enrollment.entity_id)
        .single();
      insertPayload.action_recipient = contactData?.phone || null;
    }
  }

  const { data: todo, error } = await supabase
    .from("todos")
    .insert(insertPayload)
    .select("id")
    .single();

  if (error) throw error;

  if (todo) {
    await supabase
      .from("flow_step_runs")
      .update({ created_todo_id: todo.id })
      .eq("id", runId);
  }
}

// ───────────────────────────────────────────
// HELPERS
// ───────────────────────────────────────────
// ───────────────────────────────────────────
// TIMEZONE & QUIET HOURS (TCPA/CASL compliance)
// ───────────────────────────────────────────
// Quiet-hours window in the org's local timezone. Outside of this window,
// automated SMS and emails are pushed forward to the next allowed slot.
// 8 AM – 9 PM matches U.S. TCPA and Canadian CASL guidance.
const QUIET_HOURS_START = 8;  // 8 AM (inclusive)
const QUIET_HOURS_END = 21;   // 9 PM (exclusive)
const DEFAULT_TIMEZONE = "America/Los_Angeles";

// In-memory cache for org timezone lookups (one cron tick = one fresh fetch chain)
const orgTimezoneCache = new Map<string, string>();

async function getOrgTimezone(supabase: any, orgId: string | null | undefined): Promise<string> {
  if (!orgId) return DEFAULT_TIMEZONE;
  if (orgTimezoneCache.has(orgId)) return orgTimezoneCache.get(orgId)!;
  try {
    const { data } = await supabase
      .from("organizations")
      .select("timezone")
      .eq("id", orgId)
      .single();
    const tz = data?.timezone || DEFAULT_TIMEZONE;
    orgTimezoneCache.set(orgId, tz);
    return tz;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

// Get the local hour (0-23) of a UTC date in a given timezone.
function getLocalHour(utcDate: Date, timezone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hour12: false,
    }).formatToParts(utcDate);
    const hourPart = parts.find((p) => p.type === "hour");
    const h = hourPart ? parseInt(hourPart.value, 10) : 12;
    // "24" can appear for midnight in some locales — normalize to 0
    return h === 24 ? 0 : h;
  } catch {
    return utcDate.getUTCHours();
  }
}

// Build a UTC Date that represents a specific local wall-clock time
// (yyyy-mm-dd hh:mm) in the given IANA timezone. Handles DST correctly.
function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timezone: string): Date {
  // First guess: treat the inputs as if they were UTC.
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  // Find what local time that UTC moment maps to in the target tz.
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(guess);
  const get = (t: string) => parseInt(parts.find((p) => p.type === t)!.value, 10);
  const localAsUtc = Date.UTC(
    get("year"), get("month") - 1, get("day"),
    get("hour") === 24 ? 0 : get("hour"),
    get("minute"), get("second")
  );
  // Offset between what we wanted and what we got
  const offset = guess.getTime() - localAsUtc;
  return new Date(guess.getTime() + offset);
}

// Push a UTC instant forward until it falls within the quiet-hours window
// in the target timezone. If the time is before 8 AM local, jump to 8 AM
// the same local day. If at/after 9 PM local, jump to 8 AM next local day.
function enforceQuietHours(utcDate: Date, timezone: string): Date {
  // Look up to 7 days ahead just to be safe (DST + edge cases)
  for (let i = 0; i < 8; i++) {
    const localHour = getLocalHour(utcDate, timezone);
    if (localHour >= QUIET_HOURS_START && localHour < QUIET_HOURS_END) {
      return utcDate;
    }
    // Get local Y/M/D for this instant
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(utcDate);
    const get = (t: string) => parseInt(parts.find((p) => p.type === t)!.value, 10);
    let y = get("year"), m = get("month"), d = get("day");
    if (localHour >= QUIET_HOURS_END) {
      // After 9 PM local — bump to 8 AM the following local day
      const next = zonedTimeToUtc(y, m, d, QUIET_HOURS_START, 0, timezone);
      utcDate = new Date(next.getTime() + 24 * 60 * 60 * 1000);
    } else {
      // Before 8 AM local — jump to 8 AM the same local day
      utcDate = zonedTimeToUtc(y, m, d, QUIET_HOURS_START, 0, timezone);
    }
  }
  return utcDate;
}

/**
 * Resolves a "contact date" delay step into a concrete UTC ISO scheduled_at.
 * Reads cfg.contactDateField (system: "created_at" / "updated_at", or "cf:<custom_field_id>")
 * and applies cfg.contactDateOffset (days; can be negative).
 *
 * Returns:
 *   - ISO string  → schedule the step at this time
 *   - "skip"      → date is missing or in the past → skip this step entirely
 */
async function resolveContactDateScheduledAt(
  supabase: any,
  step: any,
  enrollment: any,
  orgTimezone: string,
  delayTime: string | null,
): Promise<string | "skip"> {
  if (enrollment?.entity_type !== "contact" || !enrollment?.entity_id) return "skip";
  const cfg = step?.conditions?.action_config || {};
  const fieldKey: string = cfg.contactDateField || "";
  const offset: number = parseInt(cfg.contactDateOffset ?? 0) || 0;
  if (!fieldKey) return "skip";

  let rawDate: string | null = null;
  try {
    if (fieldKey.startsWith("cf:")) {
      const customFieldId = fieldKey.slice(3);
      const { data } = await supabase
        .from("custom_field_values")
        .select("value")
        .eq("entity_id", enrollment.entity_id)
        .eq("custom_field_id", customFieldId)
        .maybeSingle();
      rawDate = data?.value || null;
    } else {
      // System field on clients (created_at, updated_at, etc.)
      const { data } = await supabase
        .from("clients")
        .select(fieldKey)
        .eq("id", enrollment.entity_id)
        .maybeSingle();
      rawDate = data?.[fieldKey] || null;
    }
  } catch (e) {
    console.error("[process-flows] resolveContactDateScheduledAt fetch error:", e);
    return "skip";
  }

  if (!rawDate) return "skip";
  const baseDate = new Date(rawDate);
  if (isNaN(baseDate.getTime())) return "skip";

  // Apply day offset
  const target = new Date(baseDate.getTime() + offset * 24 * 60 * 60 * 1000);

  // Apply delay_time (local hh:mm in org tz) if provided
  let finalTarget = target;
  if (delayTime) {
    const [hours, minutes] = delayTime.split(":").map(Number);
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: orgTimezone,
      year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(target);
    const get = (t: string) => parseInt(parts.find((p) => p.type === t)!.value, 10);
    finalTarget = zonedTimeToUtc(get("year"), get("month"), get("day"), hours, minutes, orgTimezone);
  }

  // Skip past dates per product decision
  if (finalTarget.getTime() <= Date.now()) return "skip";

  return enforceQuietHours(finalTarget, orgTimezone).toISOString();
}

function computeScheduledAt(
  delayDays: number,
  delayTime: string | null,
  scheduleType?: string,
  scheduledDate?: string | null,
  orgTimezone: string = DEFAULT_TIMEZONE,
  baseTime?: Date
): string {
  // If schedule_type is "specific_date" and a date is provided, use that directly
  if (scheduleType === "specific_date" && scheduledDate) {
    const target = new Date(scheduledDate);
    if (target.getTime() <= Date.now()) {
      return enforceQuietHours(new Date(), orgTimezone).toISOString();
    }
    return enforceQuietHours(target, orgTimezone).toISOString();
  }

  const base = baseTime || new Date();

  // If delay is 0 days, run immediately (still respect quiet hours)
  if (delayDays === 0) {
    return enforceQuietHours(base, orgTimezone).toISOString();
  }

  // Add the day offset, then set the local hh:mm in the org's timezone
  const target = new Date(base.getTime() + delayDays * 24 * 60 * 60 * 1000);

  if (delayTime) {
    const [hours, minutes] = delayTime.split(":").map(Number);
    // Read the local Y/M/D of `target` in the org's tz
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: orgTimezone,
      year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(target);
    const get = (t: string) => parseInt(parts.find((p) => p.type === t)!.value, 10);
    const localTarget = zonedTimeToUtc(get("year"), get("month"), get("day"), hours, minutes, orgTimezone);
    return enforceQuietHours(localTarget, orgTimezone).toISOString();
  }

  return enforceQuietHours(target, orgTimezone).toISOString();
}

function replaceTokens(
  text: string,
  client: { first_name?: string; last_name?: string; email?: string }
): string {
  return text
    .replace(/\{\{first_name\}\}/g, client.first_name || "")
    .replace(/\{\{last_name\}\}/g, client.last_name || "")
    .replace(/\{\{email\}\}/g, client.email || "")
    .replace(/\{\{full_name\}\}/g, `${client.first_name || ""} ${client.last_name || ""}`.trim());
}
