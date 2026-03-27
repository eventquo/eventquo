import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Loader2, CreditCard, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

const ClientProfile = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; brand?: string; last4?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [cardLoading, setCardLoading] = useState(true);
  const [addingCard, setAddingCard] = useState(false);

  useEffect(() => {
    if (!user) return;

    const fetchProfile = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, phone")
        .eq("id", user.id)
        .single();
      if (data) {
        setFullName(data.full_name || "");
        setPhone(data.phone || "");
      }
      setLoading(false);
    };

    const fetchCard = async () => {
      const { data: client } = await supabase
        .from("clients")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!client) {
        setCardLoading(false);
        return;
      }
      setClientId(client.id);
      try {
        const { data, error } = await supabase.functions.invoke("get-card-info", {
          body: { client_id: client.id },
        });
        if (!error && data) setCardInfo(data);
      } catch {
        // silently fail
      }
      setCardLoading(false);
    };

    fetchProfile();
    fetchCard();
  }, [user]);

  useEffect(() => {
    if (searchParams.get("card_saved") === "true") {
      toast.success("Card saved successfully!");
      searchParams.delete("card_saved");
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleAddCard = async () => {
    if (!clientId) return;
    setAddingCard(true);
    try {
      const { data, error } = await supabase.functions.invoke("save-card", {
        body: { client_id: clientId, return_url: window.location.href },
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (e: any) {
      toast.error(e.message || "Unable to set up card. Please try again.");
    }
    setAddingCard(false);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone })
      .eq("id", user.id);
    if (error) {
      toast.error("Failed to save profile");
    } else {
      toast.success("Profile updated");
    }
    setSaving(false);
  };

  if (loading)
    return (
      <div className="flex items-center gap-2 text-muted-foreground p-6">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    );

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-sans font-bold text-foreground tracking-tight mb-1">Profile</h1>
      <p className="text-sm text-muted-foreground mb-8">Update your personal information.</p>

      <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
        <div>
          <label className="block text-xs font-sans font-medium text-muted-foreground mb-1.5">
            Email
          </label>
          <p className="text-sm text-foreground">{user?.email}</p>
        </div>
        <div>
          <label className="block text-xs font-sans font-medium text-muted-foreground mb-1.5">
            Full Name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2.5 border border-border rounded-xl text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        <div>
          <label className="block text-xs font-sans font-medium text-muted-foreground mb-1.5">
            Phone
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2.5 border border-border rounded-xl text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2.5 bg-primary text-primary-foreground text-sm font-sans font-medium rounded-xl hover:opacity-90 transition-all disabled:opacity-50 flex items-center gap-2"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save Changes
        </button>
      </div>

      {/* Card on File */}
      <h2 className="text-base font-sans font-semibold text-foreground mt-8 mb-3">Card on File</h2>
      <div className="bg-card border border-border rounded-2xl p-6">
        {cardLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading card info…
          </div>
        ) : !clientId ? (
          <p className="text-sm text-muted-foreground">No account linked. Please contact your planner.</p>
        ) : cardInfo?.has_card ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                <CreditCard className="w-5 h-5 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium text-foreground capitalize">
                  {cardInfo.brand || "Card"} •••• {cardInfo.last4}
                </p>
                <p className="text-xs text-muted-foreground">
                  Expires {String(cardInfo.exp_month).padStart(2, "0")}/{cardInfo.exp_year}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleAddCard}
              disabled={addingCard}
              className="rounded-xl text-xs font-sans font-medium gap-1.5"
            >
              {addingCard ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
              Update Card
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">No card on file. Add a card to make future payments seamless.</p>
            <Button
              size="sm"
              onClick={handleAddCard}
              disabled={addingCard}
              className="rounded-xl text-xs font-sans font-medium gap-1.5"
            >
              {addingCard ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />}
              Add Card
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ClientProfile;
