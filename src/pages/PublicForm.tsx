import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import FormRenderer, { isMultiStepRaw } from "@/components/FormRenderer";

const PublicForm = () => {
  const { formId } = useParams<{ formId: string }>();
  const [searchParams] = useSearchParams();
  const isEmbed = searchParams.get("embed") === "1";
  const [form, setForm] = useState<any>(null);
  const [org, setOrg] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!formId) return;
    let cancelled = false;

    const fetchForm = async () => {
      return await supabase
        .from("forms")
        .select("*")
        .eq("id", formId)
        .eq("is_active", true)
        .maybeSingle();
    };

    const load = async () => {
      setLoading(true);
      setLoadFailed(false);

      let { data: f, error } = await fetchForm();

      // Transient network/API hiccup — retry once before giving up
      if (error) {
        await new Promise((r) => setTimeout(r, 1200));
        ({ data: f, error } = await fetchForm());
      }
      if (cancelled) return;

      if (error) {
        setLoadFailed(true);
        setLoading(false);
        return;
      }
      if (!f) {
        setLoading(false);
        return;
      }
      setForm(f);
      if (f.org_id) {
        const { data: o } = await supabase
          .from("organizations")
          .select("name, logo_url, header_image_url, brand_color")
          .eq("id", f.org_id)
          .maybeSingle();
        if (!cancelled) setOrg(o);
      }
      if (!cancelled) setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [formId]);

  useEffect(() => {
    if (!isEmbed || typeof window === "undefined" || window.parent === window) return;

    let lastHeight = 0;
    const sendHeight = () => {
      const h = document.documentElement.scrollHeight;
      if (h !== lastHeight) {
        lastHeight = h;
        window.parent.postMessage(
          { type: "eventquo:form-height", formId, height: h },
          "*",
        );
      }
    };

    // Initial send
    const timeout = window.setTimeout(sendHeight, 50);

    // ResizeObserver for layout changes
    const resizeObs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sendHeight) : null;
    if (resizeObs && document.body) resizeObs.observe(document.body);

    // MutationObserver for DOM changes (validation errors, new fields, etc.)
    const mutObs = new MutationObserver(sendHeight);
    mutObs.observe(document.body, { childList: true, subtree: true, attributes: true });

    // Interval fallback for edge cases (input growth, etc.)
    const interval = window.setInterval(sendHeight, 300);

    window.addEventListener("load", sendHeight);
    window.addEventListener("resize", sendHeight);

    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
      resizeObs?.disconnect();
      mutObs.disconnect();
      window.removeEventListener("load", sendHeight);
      window.removeEventListener("resize", sendHeight);
    };
  }, [formId, isEmbed, loading, submitted, form]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSubmitting(true);
    try {
      const res = await supabase.functions.invoke("submit-form", { body: { form_id: form.id, ...values } });
      if (res.error) throw res.error;
      setSubmitted(true);
    } catch {
      alert("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  const defaultFont = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const frameShellStyle: React.CSSProperties = {
    minHeight: isEmbed ? "auto" : "100vh",
    display: "flex",
    alignItems: isEmbed ? "stretch" : "flex-start",
    justifyContent: "center",
    padding: isEmbed ? "0" : "40px 16px",
    background: isEmbed ? "transparent" : "#f0ebe4",
    fontFamily: defaultFont,
  };

  if (loading) {
    return (
      <div style={frameShellStyle}>
        <p style={{ color: "#999" }}>Loading…</p>
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div style={{ ...frameShellStyle, flexDirection: "column", gap: "12px", textAlign: "center" }}>
        <p style={{ color: "#666" }}>We couldn't load this form just now.</p>
        <button
          onClick={() => window.location.reload()}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #ddd",
            background: "#fff",
            cursor: "pointer",
            fontFamily: "inherit",
            fontSize: "14px",
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!form) {
    return (
      <div style={frameShellStyle}>
        <p style={{ color: "#666" }}>Form not found or inactive.</p>
      </div>
    );
  }

  const brandColor = form.brand_color || org?.brand_color || "#c9a96e";
  const headerImage = org?.header_image_url || "";
  const logoUrl = org?.logo_url || "";
  const orgName = org?.name || "";
  const fontFamily = form.font_family || defaultFont;
  const isTransparent = form.transparent_background ?? false;
  const formBgColor = isTransparent ? "transparent" : (form.background_color || "#f0ebe4");
  const bgColor = isEmbed ? formBgColor : formBgColor;
  const radius = form.border_radius ?? 12;
  const buttonStyle = form.button_style || "filled";
  const buttonColor = form.button_color || brandColor;
  const inputRadius = form.input_border_radius ?? 6;
  const padding = form.form_padding ?? 36;
  const labelStyle = form.label_style || "above";
  const widthType = form.form_width_type || "fixed";
  const maxWidth = widthType === "full" ? "100%" : (form.form_max_width ?? 640);
  const showTopBar = form.show_top_bar ?? true;
  const buttonIcon = form.button_icon || null;
  const buttonHoverAnimation = form.button_hover_animation || "none";
  const formBorderColor = form.form_border_color || "#cccccc";
  const formBorderWidth = form.form_border_width ?? 0;

  const BUTTON_ICONS: Record<string, string> = {
    "arrow-right": `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
    send: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>`,
    check: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
    sparkles: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>`,
    heart: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
  };

  const iconSvg = buttonIcon ? BUTTON_ICONS[buttonIcon] : null;

  const hoverCssMap: Record<string, string> = {
    none: "",
    scale: "form-btn-scale",
    glow: "form-btn-glow",
    slide: "form-btn-slide",
    lift: "form-btn-lift",
  };

  const buttonBaseStyle: React.CSSProperties = {
    width: "100%",
    padding: 12,
    fontSize: 14,
    fontWeight: 600,
    cursor: submitting ? "not-allowed" : "pointer",
    opacity: submitting ? 0.7 : 1,
    marginTop: 16,
    fontFamily,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  };

  const buttonStyles: Record<string, React.CSSProperties> = {
    filled: { ...buttonBaseStyle, background: buttonColor, color: "#fff", border: "none", borderRadius: radius / 1.5 },
    outline: { ...buttonBaseStyle, background: "transparent", color: buttonColor, border: `2px solid ${buttonColor}`, borderRadius: radius / 1.5 },
    rounded: { ...buttonBaseStyle, background: buttonColor, color: "#fff", border: "none", borderRadius: 999 },
  };

  return (
    <>
      <Helmet>
        <title>{form.name}{orgName ? ` — ${orgName}` : ""}</title>
      </Helmet>
      {fontFamily !== defaultFont && (
        <Helmet>
          <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@300;400;500;600;700&display=swap`} />
        </Helmet>
      )}
      <style>{`
        .form-btn-scale { transition: transform 0.2s, box-shadow 0.3s; }
        .form-btn-scale:hover { transform: scale(1.03); }
        .form-btn-glow { transition: box-shadow 0.3s; }
        .form-btn-glow:hover { box-shadow: 0 0 20px rgba(0,0,0,0.2); }
        .form-btn-slide { transition: transform 0.2s; }
        .form-btn-slide:hover { transform: translateX(4px); }
        .form-btn-lift { transition: transform 0.2s, box-shadow 0.3s; }
        .form-btn-lift:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.15); }
      `}</style>
      {isEmbed && <style>{`html, body { background: ${formBgColor} !important; }`}</style>}
      <div style={{ minHeight: isEmbed ? "auto" : "100vh", display: "flex", alignItems: isEmbed ? "stretch" : "flex-start", justifyContent: "center", padding: isEmbed ? "0" : "40px 16px", background: bgColor, fontFamily }}>
        <div style={{ maxWidth: typeof maxWidth === "number" ? maxWidth : undefined, width: "100%", borderRadius: radius, overflow: "hidden", boxShadow: isTransparent && !isEmbed ? "none" : "0 4px 24px rgba(0,0,0,0.08)", border: formBorderWidth > 0 ? `${formBorderWidth}px solid ${formBorderColor}` : undefined }}>
          {headerImage && !isEmbed ? (
            <div style={{ width: "100%", height: 200, background: `url('${headerImage}') center/cover no-repeat`, borderRadius: `${radius}px ${radius}px 0 0` }} />
          ) : showTopBar ? (
            <div style={{ width: "100%", height: 12, background: brandColor, borderRadius: `${radius}px ${radius}px 0 0` }} />
          ) : null}
          <div style={{ background: "#fff", padding: `${padding}px`, fontFamily, borderRadius: (!headerImage && !showTopBar) ? radius : undefined }}>
            {logoUrl && <div style={{ marginBottom: 16 }}><img src={logoUrl} alt={orgName} style={{ maxHeight: 48, maxWidth: 200, objectFit: "contain" }} /></div>}
            {!submitted ? (
              <>
                <h1 style={{ fontSize: 24, fontWeight: 700, color: "#1a2238", marginBottom: 6, fontFamily }}>{form.name}</h1>
                {form.description && <p style={{ fontSize: 15, color: "#555", marginBottom: 24, lineHeight: 1.5, fontFamily }}>{form.description}</p>}
                {!form.description && <div style={{ marginBottom: 20 }} />}
                <form onSubmit={handleSubmit}>
                  {(() => {
                    const multiStep = isMultiStepRaw(form.fields);
                    const submitBtn = (
                      <button
                        type="submit"
                        disabled={submitting}
                        className={hoverCssMap[buttonHoverAnimation] || ""}
                        style={buttonStyles[buttonStyle] || buttonStyles.filled}
                      >
                        {submitting ? "Submitting…" : form.submit_button_text}
                        {iconSvg && !submitting && <span dangerouslySetInnerHTML={{ __html: iconSvg }} />}
                      </button>
                    );
                    return (
                      <>
                        <FormRenderer
                          rawFields={form.fields}
                          values={values}
                          onChange={setValues}
                          brandColor={brandColor}
                          labelStyle={labelStyle}
                          inputBorderRadius={inputRadius}
                          inputSize={(form as any).input_size || "md"}
                          submitButton={multiStep ? submitBtn : undefined}
                        />
                        {!multiStep && submitBtn}
                      </>
                    );
                  })()}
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
