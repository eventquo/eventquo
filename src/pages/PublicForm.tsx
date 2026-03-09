import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import FormRenderer, { parseSchema, getFieldsFromRaw } from "@/components/FormRenderer";

const PublicForm = () => {
  const { formId } = useParams<{ formId: string }>();
  const [form, setForm] = useState<any>(null);
  const [org, setOrg] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!formId) return;
    const load = async () => {
      const { data: f } = await supabase.from("forms").select("*").eq("id", formId).eq("is_active", true).maybeSingle();
      if (!f) { setLoading(false); return; }
      setForm(f);
      if (f.org_id) {
        const { data: o } = await supabase.from("organizations").select("name, logo_url, header_image_url, brand_color").eq("id", f.org_id).single();
        setOrg(o);
      }
      setLoading(false);
    };
    load();
  }, [formId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSubmitting(true);
    try {
      const res = await supabase.functions.invoke("submit-form", { body: { form_id: form.id, ...values } });
      if (res.error) throw res.error;
      setSubmitted(true);
    } catch { alert("Something went wrong. Please try again."); }
    setSubmitting(false);
  };

  if (loading) return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0ebe4", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}><p style={{ color: "#999" }}>Loading…</p></div>;
  if (!form) return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0ebe4", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}><p style={{ color: "#666" }}>Form not found or inactive.</p></div>;

  const brandColor = form.brand_color || org?.brand_color || "#c9a96e";
  const headerImage = org?.header_image_url || "";
  const logoUrl = org?.logo_url || "";
  const orgName = org?.name || "";
  const fontFamily = form.font_family || "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const bgColor = form.background_color || "#f0ebe4";
  const radius = form.border_radius ?? 12;
  const buttonStyle = form.button_style || "filled";

  const buttonBaseStyle: React.CSSProperties = {
    width: "100%", padding: 12, fontSize: 14, fontWeight: 600,
    cursor: submitting ? "not-allowed" : "pointer",
    opacity: submitting ? 0.7 : 1, transition: "opacity 0.2s", marginTop: 16,
    fontFamily,
  };

  const buttonStyles: Record<string, React.CSSProperties> = {
    filled: { ...buttonBaseStyle, background: brandColor, color: "#fff", border: "none", borderRadius: radius / 1.5 },
    outline: { ...buttonBaseStyle, background: "transparent", color: brandColor, border: `2px solid ${brandColor}`, borderRadius: radius / 1.5 },
    rounded: { ...buttonBaseStyle, background: brandColor, color: "#fff", border: "none", borderRadius: 999 },
  };

  return (
    <>
      <Helmet><title>{form.name}{orgName ? ` — ${orgName}` : ""}</title></Helmet>
      {fontFamily !== "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" && (
        <Helmet>
          <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@300;400;500;600;700&display=swap`} />
        </Helmet>
      )}
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "40px 16px", background: bgColor, fontFamily }}>
        <div style={{ maxWidth: 640, width: "100%", borderRadius: radius, overflow: "hidden", boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}>
          {headerImage ? (
            <div style={{ width: "100%", height: 200, background: `url('${headerImage}') center/cover no-repeat`, borderRadius: `${radius}px ${radius}px 0 0` }} />
          ) : (
            <div style={{ width: "100%", height: 12, background: brandColor, borderRadius: `${radius}px ${radius}px 0 0` }} />
          )}
          <div style={{ background: "#fff", padding: "32px 36px 36px", fontFamily }}>
            {logoUrl && <div style={{ marginBottom: 16 }}><img src={logoUrl} alt={orgName} style={{ maxHeight: 48, maxWidth: 200, objectFit: "contain" }} /></div>}
            {!submitted ? (
              <>
                <h1 style={{ fontSize: 24, fontWeight: 700, color: "#1a2238", marginBottom: 6, fontFamily }}>{form.name}</h1>
                {form.description && <p style={{ fontSize: 15, color: "#555", marginBottom: 24, lineHeight: 1.5, fontFamily }}>{form.description}</p>}
                {!form.description && <div style={{ marginBottom: 20 }} />}
                <form onSubmit={handleSubmit}>
                  <FormRenderer rawFields={form.fields} values={values} onChange={setValues} brandColor={brandColor} />
                  <button type="submit" disabled={submitting} style={buttonStyles[buttonStyle] || buttonStyles.filled}>
                    {submitting ? "Submitting…" : form.submit_button_text}
                  </button>
                </form>
              </>
            ) : (
              <div style={{ textAlign: "center", padding: "48px 24px" }}>
                <div style={{ width: 56, height: 56, borderRadius: "50%", background: brandColor, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 28, marginBottom: 16 }}>✓</div>
                <h2 style={{ fontSize: 20, color: "#333", marginBottom: 8, fontFamily }}>Submitted!</h2>
                <p style={{ color: "#666", fontSize: 14, lineHeight: 1.5, fontFamily }}>{form.success_message}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default PublicForm;
