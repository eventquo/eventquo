const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Meta sends a POST with signed_request containing user_id
    const formData = await req.formData();
    const signedRequest = formData.get("signed_request");

    if (!signedRequest) {
      return new Response(JSON.stringify({ error: "Missing signed_request" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Parse the signed request to get user ID
    const parts = (signedRequest as string).split(".");
    const payload = JSON.parse(atob(parts[1]));
    const metaUserId = payload.user_id;

    // Generate a confirmation code
    const confirmationCode = crypto.randomUUID();

    console.log(`[META-DATA-DELETION] Request for Meta user: ${metaUserId}, confirmation: ${confirmationCode}`);

    // Meta expects this specific response format
    const response = {
      url: `https://eventquo.lovable.app/data-deletion?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[META-DATA-DELETION] Error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
