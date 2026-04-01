import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Settings, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";

const SuperAdminReferralSettings = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [commType, setCommType] = useState("percentage");
  const [commValue, setCommValue] = useState(10);
  const [commTerm, setCommTerm] = useState("lifetime");
  const [cookieDays, setCookieDays] = useState(30);
  const [agreementText, setAgreementText] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("referral_settings").select("*").limit(1);
      if (data?.[0]) {
        const s = data[0] as any;
        setCommType(s.default_commission_type);
        setCommValue(s.default_commission_value);
        setCommTerm(s.default_commission_term);
        setCookieDays(s.cookie_duration_days);
        setAgreementText(s.agreement_text || "");
      }
      setLoading(false);
    })();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const { data: existing } = await supabase.from("referral_settings").select("id").limit(1);
    if (!existing?.[0]) { setSaving(false); return; }

    const { error } = await supabase
      .from("referral_settings")
      .update({
        default_commission_type: commType,
        default_commission_value: commValue,
        default_commission_term: commTerm,
        cookie_duration_days: cookieDays,
        agreement_text: agreementText,
      } as any)
      .eq("id", existing[0].id);

    if (error) toast.error("Failed to save: " + error.message);
    else toast.success("Referral settings saved.");
    setSaving(false);
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[hsl(210,100%,55%)]" /></div>;

  const inputCls = "w-full bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] text-white text-sm rounded-lg px-4 py-2.5 focus:outline-none focus:border-[hsl(210,100%,55%)]";
  const labelCls = "block text-xs text-[hsl(220,10%,50%)] mb-1.5 uppercase tracking-wider";

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white mb-1">Referral Settings</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm">Configure default commission rates and agreement terms.</p>
        </div>
        <button onClick={handleSave} disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-[hsl(210,100%,55%)] text-white text-sm font-semibold rounded-lg hover:bg-[hsl(210,100%,50%)] disabled:opacity-50 transition-colors">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
        </button>
      </div>

      {/* Default Commission */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white flex items-center gap-2"><Settings className="w-4 h-4 text-[hsl(210,100%,55%)]" /> Default Commission</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Type</label>
            <select value={commType} onChange={(e) => setCommType(e.target.value)} className={inputCls}>
              <option value="percentage">Percentage of Sale</option>
              <option value="fixed">Fixed Amount</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Value</label>
            <input type="number" value={commValue} onChange={(e) => setCommValue(Number(e.target.value))} className={inputCls}
              min={0} step={commType === "percentage" ? 1 : 0.01} />
          </div>
          <div>
            <label className={labelCls}>Term</label>
            <select value={commTerm} onChange={(e) => setCommTerm(e.target.value)} className={inputCls}>
              <option value="one_month">One Month</option>
              <option value="one_year">One Year</option>
              <option value="lifetime">Lifetime</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tracking */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Tracking Cookie Duration</h2>
        <div className="max-w-xs">
          <label className={labelCls}>Days</label>
          <input type="number" value={cookieDays} onChange={(e) => setCookieDays(Number(e.target.value))} className={inputCls} min={1} max={365} />
          <p className="text-xs text-[hsl(220,10%,40%)] mt-1.5">How long the referral cookie persists after a click.</p>
        </div>
      </div>

      {/* Agreement Text */}
      <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Referral Agreement Terms</h2>
        <p className="text-xs text-[hsl(220,10%,40%)]">This text is displayed to referrers in their dashboard.</p>
        <textarea
          value={agreementText}
          onChange={(e) => setAgreementText(e.target.value)}
          rows={12}
          placeholder="Enter the full referral agreement terms here..."
          className={`${inputCls} resize-y`}
        />
      </div>
    </div>
  );
};

export default SuperAdminReferralSettings;
