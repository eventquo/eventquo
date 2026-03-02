import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";

interface FormField {
  id: string;
  label: string;
  type: string;
  placeholder?: string;
  required?: boolean;
}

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
      const { data: f } = await supabase
        .from("forms")
        .select("*")
        .eq("id", formId)
        .eq("is_active", true)
        .maybeSingle();
      if (!f) { setLoading(false); return; }
      setForm(f);
      if (f.org_id) {
        const { data: o } = await supabase
          .from("organizations")
          .select("name, logo_url, header_image_url, brand_color")
          .eq("id", f.org_id)
          .single();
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
      const res = await supabase.functions.invoke("submit-form", {
        body: { form_id: form.id, ...values },
      });
      if (res.error) throw res.error;
      setSubmitted(true);
    } catch {
      alert("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0ebe4", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}>
        <p style={{ color: "#999" }}>Loading…</p>
      </div>
    );
  }

  if (!form) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0ebe4", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}>
        <p style={{ color: "#666" }}>Form not found or inactive.</p>
      </div>
    );
  }

  const brandColor = form.brand_color || org?.brand_color || "#c9a96e";
  const headerImage = org?.header_image_url || "";
  const logoUrl = org?.logo_url || "";
  const orgName = org?.name || "";
  const fields: FormField[] = form.fields || [];

  return (
    <>
      <Helmet>
        <title>{form.name}{orgName ? ` — ${orgName}` : ""}</title>
      </Helmet>
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "40px 16px", background: "#f0ebe4", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}>
        <div style={{ maxWidth: 640, width: "100%", borderRadius: 12, overflow: "hidden", boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}>
          {headerImage ? (
            <div style={{ width: "100%", height: 200, background: `url('${headerImage}') center/cover no-repeat`, borderRadius: "12px 12px 0 0" }} />
          ) : (
            <div style={{ width: "100%", height: 12, background: brandColor, borderRadius: "12px 12px 0 0" }} />
          )}
          <div style={{ background: "#fff", padding: "32px 36px 36px" }}>
            {logoUrl && (
              <div style={{ marginBottom: 16 }}>
                <img src={logoUrl} alt={orgName} style={{ maxHeight: 48, maxWidth: 200, objectFit: "contain" }} />
              </div>
            )}

            {!submitted ? (
              <>
                <h1 style={{ fontSize: 24, fontWeight: 700, color: "#1a2238", marginBottom: 6 }}>{form.name}</h1>
                {form.description && <p style={{ fontSize: 15, color: "#555", marginBottom: 24, lineHeight: 1.5 }}>{form.description}</p>}
                {!form.description && <div style={{ marginBottom: 20 }} />}
                <form onSubmit={handleSubmit}>
                  {fields.map((f) => (
                    <div key={f.id} style={{ marginBottom: 16 }}>
                      <label style={{ display: "block", fontSize: 14, fontWeight: 500, marginBottom: 4, color: "#333" }}>
                        {f.label}{f.required && <span style={{ color: "#e53e3e" }}> *</span>}
                      </label>
                      {f.type === "textarea" ? (
                        <textarea
                          name={f.id}
                          placeholder={f.placeholder || ""}
                          required={f.required}
                          value={values[f.id] || ""}
                          onChange={(e) => setValues({ ...values, [f.id]: e.target.value })}
                          style={{ width: "100%", padding: "10px 12px", border: "1px solid #ddd", borderRadius: 8, fontSize: 14, fontFamily: "inherit", minHeight: 80, boxSizing: "border-box", resize: "vertical" }}
                        />
                      ) : (
                        <input
                          type={f.type}
                          name={f.id}
                          placeholder={f.placeholder || ""}
                          required={f.required}
                          value={values[f.id] || ""}
                          onChange={(e) => setValues({ ...values, [f.id]: e.target.value })}
                          style={{ width: "100%", padding: "10px 12px", border: "1px solid #ddd", borderRadius: 8, fontSize: 14, fontFamily: "inherit", boxSizing: "border-box" }}
                        />
                      )}
                    </div>
                  ))}
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ width: "100%", padding: 12, background: brandColor, color: "#fff", border: "none", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: submitting ? "not-allowed" : "pointer", opacity: submitting ? 0.7 : 1, transition: "opacity 0.2s" }}
                  >
                    {submitting ? "Submitting…" : form.submit_button_text}
                  </button>
                </form>
              </>
            ) : (
              <div style={{ textAlign: "center", padding: "48px 24px" }}>
                <div style={{ width: 56, height: 56, borderRadius: "50%", background: brandColor, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 28, marginBottom: 16 }}>✓</div>
                <h2 style={{ fontSize: 20, color: "#333", marginBottom: 8 }}>Submitted!</h2>
                <p style={{ color: "#666", fontSize: 14, lineHeight: 1.5 }}>{form.success_message}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default PublicForm;
