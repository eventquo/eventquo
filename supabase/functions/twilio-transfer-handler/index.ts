import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

// Performs a transfer of a live conference call to a target extension's phone.
//   mode=blind → caller is moved to the new target; the original answerer is removed.
//   mode=warm  → original answerer is briefly muted/held while the new target answers,
//                then everyone is re-joined.
//
// In both cases we just dial the target into the same conference room. For "blind"
// we additionally drop the original answerer's leg once the target has joined.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const orgId = url.searchParams.get("org_id") || "";
    const conference = url.searchParams.get("conference") || "";
    const extension = url.searchParams.get("extension") || "";
    const mode = (url.searchParams.get("mode") || "blind") as "blind" | "warm";
    const fromCallSid = url.searchParams.get("from_call_sid") || "";

    if (!orgId || !conference || !extension) {
      return new Response("missing params", { status: 400, headers: corsHeaders });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const { data: twilio } = await supabaseAdmin
      .from("org_twilio_connections")
      .select("account_sid, auth_token, phone_number, forward_phones")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .single();

    if (!twilio) return new Response("no twilio", { status: 404, headers: corsHeaders });

    // Look up the phone number for this extension
    const targetPhone = findPhoneByExtension(twilio.forward_phones, extension);
    if (!targetPhone) {
      console.warn(`No phone for extension ${extension}`);
      return new Response("no extension", { status: 404, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const twilioAuth = "Basic " + btoa(`${twilio.account_sid}:${twilio.auth_token}`);

    const joinParams = new URLSearchParams({
      conference,
      org_id: orgId,
      caller_number: "transfer",
      caller_name: `Transfer to ext ${extension}`,
    });
    const joinUrl = `${supabaseUrl}/functions/v1/twilio-conference-events?event=join_target&${joinParams.toString()}`;

    // Dial the target into the conference
    const dialRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Calls.json`, {
      method: "POST",
      headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        To: targetPhone,
        From: twilio.phone_number,
        Url: joinUrl,
        Timeout: "25",
      }),
    });

    if (!dialRes.ok) {
      const txt = await dialRes.text();
      console.error("Transfer dial failed:", txt);
      return new Response("dial failed", { status: 500, headers: corsHeaders });
    }

    // For blind transfer, drop the original answerer once the target picks up.
    // We wait briefly then end their call leg.
    if (mode === "blind" && fromCallSid) {
      // Fire-and-forget: hang up after 8s so target has time to answer
      (async () => {
        await new Promise((r) => setTimeout(r, 8000));
        try {
          await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.account_sid}/Calls/${fromCallSid}.json`, {
            method: "POST",
            headers: { Authorization: twilioAuth, "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ Status: "completed" }),
          });
        } catch (e) {
          console.error("Failed to drop original leg:", e);
        }
      })();
    }

    return new Response(JSON.stringify({ success: true, target: targetPhone, mode }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("Transfer handler error:", e.message, e.stack);
    return new Response("error", { status: 500, headers: corsHeaders });
  }
});

function findPhoneByExtension(forwardPhones: any, extension: string): string | null {
  if (!Array.isArray(forwardPhones)) return null;
  for (const item of forwardPhones) {
    if (typeof item === "object" && item) {
      const ext = String(item.extension || "").trim();
      if (ext && ext === extension) {
        const num = String(item.number || "").trim();
        if (num) return num;
      }
    }
  }
  return null;
}
