import { supabase } from "@/integrations/supabase/client";

interface FormAttemptPayload {
  form_name: string;
  form_data?: Record<string, unknown>;
  status: "success" | "error";
  error_message?: string;
}

export const logFormAttempt = (payload: FormAttemptPayload) => {
  supabase
    .from("form_attempts" as any)
    .insert({
      form_name: payload.form_name,
      form_data: payload.form_data || {},
      status: payload.status,
      error_message: payload.error_message || null,
      page_url: window.location.pathname,
      user_agent: navigator.userAgent,
    } as any)
    .then(); // fire-and-forget
};
