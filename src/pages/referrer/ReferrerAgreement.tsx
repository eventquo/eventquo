import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, FileText } from "lucide-react";

const ReferrerAgreement = () => {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("referral_settings").select("agreement_text").limit(1);
      if (data?.[0]) setText((data[0] as any).agreement_text || "");
      setLoading(false);
    })();
  }, []);

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold text-white mb-1">Referral Agreement</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm">Terms and conditions of the referral program.</p>
      </div>

      {text ? (
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,22%)] rounded-xl p-6">
          <div className="prose prose-invert prose-sm max-w-none whitespace-pre-wrap text-[hsl(220,10%,70%)] leading-relaxed">
            {text}
          </div>
        </div>
      ) : (
        <div className="text-center py-16 text-[hsl(220,10%,50%)]">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No agreement terms have been published yet.</p>
        </div>
      )}
    </div>
  );
};

export default ReferrerAgreement;
