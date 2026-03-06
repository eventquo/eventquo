import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface OnboardingStep {
  key: string;
  label: string;
  description: string;
  completed: boolean;
  link: string;
}

export function useOnboarding() {
  const { user, role } = useAuth();
  const [steps, setSteps] = useState<OnboardingStep[]>([]);
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  const checkSteps = useCallback(async () => {
    if (!user || (role !== "admin" && role !== "super_admin")) {
      setLoading(false);
      return;
    }

    try {
      // First get the user's org_id
      const { data: roleData } = await supabase
        .from("user_roles" as any)
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();

      const orgId = (roleData as any)?.org_id;
      if (!orgId) {
        setLoading(false);
        return;
      }

      // Fetch all data in parallel
      const [
        orgResult,
        clientsResult,
        tripsResult,
        vendorsResult,
        agreementsResult,
        paymentTermsResult,
        lineItemsResult,
        stripeCheck,
        paymentsResult,
        bookingLinksResult,
        onboardingResult,
      ] = await Promise.all([
        supabase.from("organizations").select("logo_url, brand_color").eq("id", orgId).maybeSingle(),
        supabase.from("clients").select("id").limit(1),
        supabase.from("trips").select("id").limit(1),
        supabase.from("vendors").select("id").limit(1),
        supabase.from("agreement_templates").select("id").limit(1),
        supabase.from("payment_terms").select("id").limit(1),
        supabase.from("invoice_line_items").select("id").limit(1),
        supabase.functions.invoke("manage-stripe-key", { body: { action: "check" } }).catch(() => ({ data: null })),
        supabase.from("payments").select("id").limit(1),
        supabase.from("booking_links").select("id").limit(1),
        supabase.from("onboarding_progress" as any).select("dismissed_at").eq("org_id", orgId).maybeSingle(),
      ]);

      const org = orgResult.data;
      const clients = clientsResult.data;
      const trips = tripsResult.data;
      const vendors = vendorsResult.data;
      const agreements = agreementsResult.data;
      const paymentTerms = paymentTermsResult.data;
      const lineItems = lineItemsResult.data;
      const payments = paymentsResult.data;
      const bookingLinks = bookingLinksResult.data;
      const onboardingRow = onboardingResult.data;

      const orgRow = org?.[0];
      const hasLogo = !!(orgRow?.logo_url);
      const hasBrandColor = !!(orgRow?.brand_color && orgRow.brand_color !== "#c9a96e");
      console.log("[Onboarding] org check:", { orgRow, hasLogo, hasBrandColor, orgError: orgResult.error?.message });

      setDismissed(!!(onboardingRow as any)?.[0]?.dismissed_at);

      setSteps([
        {
          key: "branding",
          label: "Upload Logo & Branding",
          description: "Customize your company logo and brand color in Settings",
          completed: hasLogo || hasBrandColor,
          link: "/admin/settings?section=company",
        },
        {
          key: "contact",
          label: "Add First Contact",
          description: "Create your first client or lead",
          completed: (clients?.length ?? 0) > 0,
          link: "/admin/clients",
        },
        {
          key: "event",
          label: "Create First Event",
          description: "Build your first trip or event itinerary",
          completed: (trips?.length ?? 0) > 0,
          link: "/admin/events",
        },
        {
          key: "vendor",
          label: "Add First Vendor",
          description: "Add a vendor to your directory",
          completed: (vendors?.length ?? 0) > 0,
          link: "/admin/vendors",
        },
        {
          key: "agreement",
          label: "Add Agreement Template",
          description: "Create a reusable contract template",
          completed: (agreements?.length ?? 0) > 0,
          link: "/admin/settings?section=agreements",
        },
        {
          key: "payment_terms",
          label: "Add Payment Terms",
          description: "Set up deposit percentages and due dates",
          completed: (paymentTerms?.length ?? 0) > 0,
          link: "/admin/settings?section=payment_terms",
        },
        {
          key: "line_items",
          label: "Add Invoice Items",
          description: "Configure your pricing line items",
          completed: (lineItems?.length ?? 0) > 0,
          link: "/admin/settings?section=invoices",
        },
        {
          key: "stripe",
          label: "Connect Stripe",
          description: "Add your Stripe API key to accept payments",
          completed: !!(stripeCheck?.data?.is_valid),
          link: "/admin/settings?section=stripe",
        },
        {
          key: "invoice",
          label: "Create a Test Invoice",
          description: "Send your first invoice to a client",
          completed: (payments?.length ?? 0) > 0,
          link: "/admin/payments",
        },
        {
          key: "booking_link",
          label: "Create a Booking Link",
          description: "Generate a shareable booking link for a trip",
          completed: (bookingLinks?.length ?? 0) > 0,
          link: "/admin/events",
        },
      ]);
    } catch (err) {
      console.error("Onboarding check error:", err);
    } finally {
      setLoading(false);
    }
  }, [user, role]);

  useEffect(() => {
    checkSteps();
  }, [checkSteps]);

  const dismiss = useCallback(async () => {
    setDismissed(true);
    // Upsert the row
    const { data: existing } = await supabase
      .from("onboarding_progress" as any)
      .select("id")
      .limit(1);

    if ((existing as any)?.length > 0) {
      await supabase
        .from("onboarding_progress" as any)
        .update({ dismissed_at: new Date().toISOString() } as any)
        .eq("id", (existing as any)[0].id);
    } else {
      // Need org_id
      const { data: orgData } = await supabase
        .from("organizations")
        .select("id")
        .limit(1);
      if (orgData?.[0]) {
        await supabase
          .from("onboarding_progress" as any)
          .insert({ org_id: orgData[0].id, dismissed_at: new Date().toISOString() } as any);
      }
    }
  }, []);

  const completedCount = steps.filter((s) => s.completed).length;
  const totalCount = steps.length;
  const allCompleted = totalCount > 0 && completedCount === totalCount;

  return {
    steps,
    loading,
    dismissed,
    dismiss,
    completedCount,
    totalCount,
    allCompleted,
    refresh: checkSteps,
  };
}
