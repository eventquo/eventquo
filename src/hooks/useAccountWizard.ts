import { useState, useCallback } from "react";
import { toast } from "sonner";

export interface WizardData {
  // Step 1
  first_name: string;
  last_name: string;
  // Step 2
  company_name: string;
  // Step 3 — Persona
  persona_preset_id: string;
  // Step 4
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  // Step 5
  logo_file: File | null;
  logo_preview: string;
  // Step 6
  letterhead_file: File | null;
  footer_file: File | null;
  // Step 7
  connect_email: boolean;
  // Step 8
  lead_labels: string[];
  // Step 9
  pipeline_stages: string[];
  // Step 10
  payment_provider: "stripe" | "square" | "skip" | "";
  // Step 11
  enable_sms: boolean;
  // Step 12
  team_emails: string[];
  // Step 13
  tax_rate: string;
  service_fee: string;
  // Step 14
  csv_file: File | null;
  // Step 15
  wants_consultation: boolean;
  // Step 16
  timezone: string;
  currency: string;
  // Step 17
  email_signature: string;
  // Step 18
  website: string;
  instagram: string;
  facebook: string;
  linkedin: string;
  // Step 19
  notification_pref: "instant" | "daily" | "none";
}

const INITIAL_DATA: WizardData = {
  first_name: "",
  last_name: "",
  company_name: "",
  persona_preset_id: "",
  street: "",
  city: "",
  state: "",
  zip: "",
  country: "",
  logo_file: null,
  logo_preview: "",
  letterhead_file: null,
  footer_file: null,
  connect_email: false,
  lead_labels: ["New", "Booked", "Current", "Lost"],
  pipeline_stages: ["Inquiry", "Proposal Sent", "Contract Signed"],
  payment_provider: "",
  enable_sms: false,
  team_emails: [""],
  tax_rate: "",
  service_fee: "",
  csv_file: null,
  wants_consultation: false,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
  currency: "USD",
  email_signature: "",
  website: "",
  instagram: "",
  facebook: "",
  linkedin: "",
  notification_pref: "instant",
};

export const TOTAL_STEPS = 19; // 18 steps + final (signature step removed — auto-built from profile)

export function useAccountWizard() {
  const [currentStep, setCurrentStep] = useState(1);
  const [data, setData] = useState<WizardData>(INITIAL_DATA);
  const [skippedSteps, setSkippedSteps] = useState<Set<number>>(new Set());

  const progress = Math.round((currentStep / TOTAL_STEPS) * 100);

  const updateData = useCallback((partial: Partial<WizardData>) => {
    setData((prev) => ({ ...prev, ...partial }));
  }, []);

  const next = useCallback(() => {
    setCurrentStep((s) => Math.min(s + 1, TOTAL_STEPS));
  }, []);

  const back = useCallback(() => {
    setCurrentStep((s) => Math.max(s - 1, 1));
  }, []);

  const skip = useCallback(() => {
    setSkippedSteps((prev) => new Set(prev).add(currentStep));
    toast("No worries! You can always set this up later in your Settings page.", {
      icon: "👋",
      duration: 3000,
    });
    setCurrentStep((s) => Math.min(s + 1, TOTAL_STEPS));
  }, [currentStep]);

  const goToStep = useCallback((step: number) => {
    setCurrentStep(step);
  }, []);

  return {
    currentStep,
    data,
    progress,
    skippedSteps,
    updateData,
    next,
    back,
    skip,
    goToStep,
  };
}
