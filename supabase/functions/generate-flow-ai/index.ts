import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const AVAILABLE_ACTION_TYPES = [
  "delay",
  "auto_email",
  "auto_sms",
  "phone",
  "todo",
  "webhook",
  "update_contact",
  "add_tag",
  "remove_tag",
  "change_lead_type",
  "change_pipeline_stage",
  "send_push",
  "assign_member",
  "add_note",
  "create_event",
  "send_booking_link",
];

const AVAILABLE_TRIGGERS = [
  "contact_created",
  "contact_date_reached",
  "contact_tag_added",
  "contact_type_changed",
  "contact_pipeline_changed",
  "contact_assigned",
  "event_created",
  "event_days_before",
  "event_days_after",
  "event_status_changed",
  "form_submitted",
  "agreement_signed",
  "payment_received",
  "invoice_overdue",
  "appointment_booked",
  "appointment_cancelled",
  "task_completed",
];

const TRIGGER_TO_ENTITY: Record<string, { entity: string; event: string }> = {
  contact_created: { entity: "contact", event: "created" },
  contact_date_reached: { entity: "contact", event: "date_reached" },
  contact_tag_added: { entity: "contact", event: "tag_added" },
  contact_type_changed: { entity: "contact", event: "type_changed" },
  contact_pipeline_changed: { entity: "contact", event: "pipeline_changed" },
  contact_assigned: { entity: "contact", event: "assigned" },
  event_created: { entity: "event", event: "created" },
  event_days_before: { entity: "event", event: "days_before" },
  event_days_after: { entity: "event", event: "days_after" },
  event_status_changed: { entity: "event", event: "status_changed" },
  form_submitted: { entity: "form", event: "form_submitted" },
  agreement_signed: { entity: "form", event: "agreement_signed" },
  payment_received: { entity: "payment", event: "payment_received" },
  invoice_overdue: { entity: "payment", event: "invoice_overdue" },
  appointment_booked: { entity: "appointment", event: "appointment_booked" },
  appointment_cancelled: { entity: "appointment", event: "appointment_cancelled" },
  task_completed: { entity: "task", event: "completed" },
};

const ACTION_TYPE_ALIASES: Record<string, string> = {
  email: "auto_email",
  send_email: "auto_email",
  automated_email: "auto_email",
  sms: "auto_sms",
  send_sms: "auto_sms",
  text: "auto_sms",
  text_message: "auto_sms",
};

const stripCodeFences = (value: string) =>
  value
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

const normalizeActionType = (value: unknown) => {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const mapped = ACTION_TYPE_ALIASES[normalized] || normalized;
  return AVAILABLE_ACTION_TYPES.includes(mapped) ? mapped : null;
};

const parseGeneratedFlow = (aiData: any) => {
  const message = aiData?.choices?.[0]?.message;
  const toolArgs = message?.tool_calls?.[0]?.function?.arguments;
  const rawContent = typeof message?.content === "string" ? message.content : "";

  let parsed: any = null;

  if (typeof toolArgs === "string") {
    parsed = JSON.parse(toolArgs);
  } else if (rawContent.trim()) {
    parsed = JSON.parse(stripCodeFences(rawContent));
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("AI did not return a valid flow format");
  }

  if (typeof parsed.trigger !== "string" || !AVAILABLE_TRIGGERS.includes(parsed.trigger)) {
    throw new Error("AI returned an invalid trigger");
  }

  const steps = Array.isArray(parsed.steps)
    ? parsed.steps
        .map((step: any, index: number) => {
          const action_type = normalizeActionType(step?.action_type);
          if (!action_type) return null;

          return {
            action_type,
            name: typeof step?.name === "string" && step.name.trim() ? step.name.trim() : `Step ${index + 1}`,
            delay_days:
              typeof step?.delay_days === "number" && Number.isFinite(step.delay_days)
                ? Math.max(0, Math.round(step.delay_days))
                : 0,
            subject: typeof step?.subject === "string" && step.subject.trim() ? step.subject.trim() : null,
            body: typeof step?.body === "string" && step.body.trim() ? step.body.trim() : null,
          };
        })
        .filter(Boolean)
    : [];

  if (!steps.length) {
    throw new Error("AI did not return any valid modules");
  }

  return { trigger: parsed.trigger, steps };
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!lovableApiKey) throw new Error("LOVABLE_API_KEY not configured");

    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) throw new Error("Unauthorized");

    const { description, flow_id } = await req.json();
    if (!description || !flow_id) throw new Error("Missing description or flow_id");

    // Verify user owns this flow
    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: flowData, error: flowErr } = await adminClient
      .from("flows")
      .select("id, org_id, name, trigger_type, trigger_entity, trigger_event")
      .eq("id", flow_id)
      .single();
    if (flowErr || !flowData) throw new Error("Flow not found");

    // Verify user belongs to org
    const { data: role } = await adminClient
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .single();
    if (!role || role.org_id !== flowData.org_id) throw new Error("Access denied");

    const systemPrompt = `You are an expert workflow automation builder for an event planning CRM platform.

Given a user's description of what they want a flow/workflow to do, generate the flow configuration as JSON.

The flow already exists with these settings:
- Flow ID: ${flow_id}
- Current trigger: ${flowData.trigger_type || "not set"}

Available trigger types: ${AVAILABLE_TRIGGERS.join(", ")}
Available action types: ${AVAILABLE_ACTION_TYPES.join(", ")}

Action type descriptions:
- delay: Wait a number of days before the next action. Set delay_days.
- auto_email: Send an automated email. Set subject and body (HTML).
- auto_sms: Send a message. Set body (plain text, max 160 chars).
- phone: Reminder to make a phone call. Set name/body for call notes.
- todo: Create a to-do task. Set name for the task title, body for description.
- webhook: Fire a webhook. Set body for the URL.
- update_contact: Update contact fields. Set conditions with field updates.
- add_tag: Add a tag to the contact. Name describes which tag.
- remove_tag: Remove a tag. Name describes which tag.
- change_lead_type: Change the contact's lead type.
- change_pipeline_stage: Move contact to a pipeline stage.
- send_push: Send a push notification. Set name for title, body for message.
- assign_member: Assign a team member.
- add_note: Add a note to the contact. Set body for the note content.
- create_event: Create a new event.
- send_booking_link: Send the booking link to the contact.

You MUST respond with ONLY valid JSON using this tool call format. Generate practical, professional content for each step.

For emails, write professional event-industry email content with merge tokens like {{first_name}}, {{event_name}}, {{event_date}}, {{company_name}}.
For delays, use realistic intervals (1-7 days typically).
For messages, keep under 160 characters.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Create a workflow for: ${description}` },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "generate_flow",
              description: "Generate a complete workflow with trigger and action steps",
              parameters: {
                type: "object",
                properties: {
                  trigger: {
                    type: "string",
                    enum: AVAILABLE_TRIGGERS,
                    description: "The trigger type for when this flow should start",
                  },
                  steps: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        action_type: {
                          type: "string",
                          enum: AVAILABLE_ACTION_TYPES,
                        },
                        name: {
                          type: "string",
                          description: "Display name for this step",
                        },
                        delay_days: {
                          type: "number",
                          description: "Number of days to wait (for delay steps)",
                        },
                        subject: {
                          type: "string",
                          description: "Email subject line (for auto_email steps)",
                        },
                        body: {
                          type: "string",
                          description: "Content body - HTML for emails, plain text for messages/notes",
                        },
                      },
                      required: ["action_type", "name"],
                    },
                  },
                },
                required: ["trigger", "steps"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "generate_flow" } },
      }),
    });

    if (!aiResponse.ok) {
      const status = aiResponse.status;
      const txt = await aiResponse.text();
      console.error("AI gateway error:", status, txt);
      if (status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited, please try again shortly." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error("AI generation failed");
    }

    const aiData = await aiResponse.json();
    const { trigger, steps: generatedSteps } = parseGeneratedFlow(aiData);

    // Update flow trigger
    const triggerMapping = TRIGGER_TO_ENTITY[trigger];
    if (triggerMapping) {
      const { error: updateErr } = await adminClient
        .from("flows")
        .update({
          trigger_type: trigger,
          trigger_entity: triggerMapping.entity,
          trigger_event: triggerMapping.event,
        })
        .eq("id", flow_id);

      if (updateErr) {
        throw new Error(`Failed to update flow trigger: ${updateErr.message}`);
      }
    }

    // Insert steps
    const stepsToInsert = generatedSteps.map((step: any, index: number) => ({
      flow_id,
      sort_order: index,
      name: step.name || "Untitled Step",
      action_type: step.action_type,
      delay_days: step.delay_days || 0,
      delay_time: "09:00:00",
      status: "live",
      is_batch: true,
      subject: step.subject || null,
      body: step.body || null,
    }));

    const { data: insertedSteps, error: insertErr } = await adminClient
      .from("flow_steps")
      .insert(stepsToInsert)
      .select();

    if (insertErr) {
      console.error("Insert error:", insertErr);
      throw new Error(`Failed to create steps: ${insertErr.message}`);
    }

    // Deduct quos: 8 base + 2 per module
    const totalCost = 8 + generatedSteps.length * 2;
    const deductRes = await fetch(`${supabaseUrl}/functions/v1/deduct-quos`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        apikey: supabaseKey,
      },
      body: JSON.stringify({ action: "ai_flow_builder", cost: totalCost }),
    });
    const deductData = await deductRes.json();

    if (deductData?.error === "insufficient_quos") {
      // Rollback: delete inserted steps
      if (insertedSteps?.length) {
        await adminClient
          .from("flow_steps")
          .delete()
          .in("id", insertedSteps.map((s: any) => s.id));
      }
      return new Response(JSON.stringify({ error: "insufficient_quos", monthly_quos: deductData.monthly_quos, top_up_quos: deductData.top_up_quos }), {
        status: 402,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!deductRes.ok) {
      if (insertedSteps?.length) {
        await adminClient
          .from("flow_steps")
          .delete()
          .in("id", insertedSteps.map((s: any) => s.id));
      }

      throw new Error(deductData?.error || "Failed to deduct Quos");
    }

    return new Response(
      JSON.stringify({
        success: true,
        trigger,
        steps: insertedSteps,
        total_cost: totalCost,
        module_count: generatedSteps.length,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("generate-flow-ai error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
