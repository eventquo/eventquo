import { useState, ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  FormSchema, FormRow, FormField, FormStep,
  isLegacySchema, migrateToV2, getInputFields, getAllFields,
  isStaticField, isFieldVisible, getSteps, hasSteps,
} from "@/lib/form-types";

interface FormRendererProps {
  rawFields: any;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  brandColor?: string;
  readOnly?: boolean;
  labelStyle?: "above" | "floating" | "placeholder" | "inline";
  inputBorderRadius?: number;
  /** Submit button rendered inline on the last step of a multi-step form. When provided and the form is multi-step, the parent should NOT render its own external submit button. */
  submitButton?: ReactNode;
  inputSize?: "sm" | "md" | "lg";
}

export type InputSize = "sm" | "md" | "lg";

export const inputSizeClasses = (size: InputSize = "md") => {
  switch (size) {
    case "sm": return "h-9 text-sm py-2";
    case "lg": return "h-14 text-base py-4";
    default: return "h-11 text-sm py-3";
  }
};

export const inputSizeFloatingPad = (size: InputSize = "md") => {
  // Extra top padding so the floating label fits above the value
  switch (size) {
    case "sm": return "pt-4";
    case "lg": return "pt-6";
    default: return "pt-5";
  }
};

/** Parse raw fields into a normalized v2 schema */
export function parseSchema(rawFields: any): FormSchema {
  if (!rawFields) return migrateToV2([]);
  if (isLegacySchema(rawFields)) return migrateToV2(rawFields);
  if (rawFields.version === 2) return rawFields as FormSchema;
  return migrateToV2([]);
}

/** Get flat list of input fields from raw fields */
export function getFieldsFromRaw(rawFields: any): FormField[] {
  return getInputFields(parseSchema(rawFields));
}

/** True when the raw fields define more than one step */
export function isMultiStepRaw(rawFields: any): boolean {
  const schema = parseSchema(rawFields);
  return hasSteps(schema) && getSteps(schema).length > 1;
}

const FormRenderer = ({ rawFields, values, onChange, brandColor, readOnly = false, labelStyle = "above", inputBorderRadius, submitButton, inputSize = "md" }: FormRendererProps) => {
  const schema = parseSchema(rawFields);
  const allFields = getAllFields(schema);
  const inputFields = getInputFields(schema);
  const steps = getSteps(schema);
  const isMultiStep = hasSteps(schema) && steps.length > 1;
  const [currentStep, setCurrentStep] = useState(0);

  const filledCount = inputFields.filter((f) => (values[f.id] || "").trim() !== "").length;
  const progress = inputFields.length > 0 ? (filledCount / inputFields.length) * 100 : 0;

  const setValue = (fieldId: string, val: string) => {
    onChange({ ...values, [fieldId]: val });
  };

  // For step-based progress
  const stepProgress = isMultiStep
    ? ((currentStep + 1) / steps.length) * 100
    : progress;

  const showProgressBar = schema.settings.progressBar && !readOnly;
  const isStepProgress = schema.settings.progressType === "pages" && isMultiStep;

  const canGoNext = currentStep < steps.length - 1;
  const canGoPrev = currentStep > 0;

  const renderRows = (rows: FormRow[]) => (
    <div className="space-y-4">
      {rows.map((row) => {
        const visibleFields = row.fields.filter((f) => isFieldVisible(f, values, allFields));
        if (visibleFields.length === 0) return null;
        return (
          <div
            key={row.id}
            style={row.columns > 1 ? { display: "grid", gridTemplateColumns: `repeat(${row.columns}, 1fr)`, gap: 12 } : undefined}
          >
            {visibleFields.map((field) => (
              <RenderField
                key={field.id}
                field={field}
                value={values[field.id] || ""}
                onChange={(v) => setValue(field.id, v)}
                readOnly={readOnly}
                labelStyle={labelStyle}
                inputBorderRadius={inputBorderRadius}
                inputSize={inputSize}
              />
            ))}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Progress bar */}
      {showProgressBar && (
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] text-muted-foreground">
            {isStepProgress ? (
              <>
                <span>Step {currentStep + 1} of {steps.length}</span>
                <span>{Math.round(stepProgress)}%</span>
              </>
            ) : (
              <>
                <span>{filledCount} of {inputFields.length} fields</span>
                <span>{Math.round(progress)}%</span>
              </>
            )}
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${isStepProgress ? stepProgress : progress}%`, backgroundColor: brandColor || "hsl(var(--accent))" }}
            />
          </div>
        </div>
      )}

      {/* Multi-step rendering */}
      {isMultiStep ? (
        <div>
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
            >
              {steps[currentStep]?.title && (
                <h3 className="text-lg font-serif font-semibold text-foreground mb-4">{steps[currentStep].title}</h3>
              )}
              {renderRows(steps[currentStep]?.rows || [])}
            </motion.div>
          </AnimatePresence>

          {/* Step navigation */}
          {!readOnly && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentStep((s) => s - 1)}
                disabled={!canGoPrev}
                className="gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" /> Back
              </Button>

              {/* Step dots */}
              <div className="flex items-center gap-1.5">
                {steps.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentStep(i)}
                    className="transition-all duration-200"
                    style={{
                      width: i === currentStep ? 20 : 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: i <= currentStep ? (brandColor || "hsl(var(--accent))") : "hsl(var(--muted))",
                    }}
                  />
                ))}
              </div>

              {canGoNext ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCurrentStep((s) => s + 1)}
                  className="gap-1.5"
                  style={{ backgroundColor: brandColor || undefined }}
                >
                  Next <ChevronRight className="w-4 h-4" />
                </Button>
              ) : submitButton ? (
                <div>{submitButton}</div>
              ) : (
                <div style={{ width: 80 }} /> /* spacer for submit button alignment */
              )}
            </div>
          )}
        </div>
      ) : (
        renderRows(steps[0]?.rows || [])
      )}
    </div>
  );
};

// ─── Field Renderer ───

const RenderField = ({
  field, value, onChange, readOnly, labelStyle = "above", inputBorderRadius, inputSize = "md",
}: {
  field: FormField; value: string; onChange: (v: string) => void; readOnly: boolean;
  labelStyle?: string; inputBorderRadius?: number; inputSize?: InputSize;
}) => {
  const [focused, setFocused] = useState(false);

  if (field.type === "heading") return <h3 className="text-lg font-serif font-semibold text-foreground pt-2">{field.label}</h3>;
  if (field.type === "paragraph") return <p className="text-sm text-muted-foreground">{field.label}</p>;
  if (field.type === "divider") return <hr className="border-border" />;

  if (field.type === "repeater") {
    return <RepeaterField field={field} value={value} onChange={onChange} readOnly={readOnly} inputBorderRadius={inputBorderRadius} inputSize={inputSize} />;
  }

  if (readOnly) {
    return (
      <div className="border border-border rounded-sm p-3">
        <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">{field.label}</p>
        <p className="text-sm text-foreground whitespace-pre-wrap">{value || <span className="text-muted-foreground italic">—</span>}</p>
      </div>
    );
  }

  const radiusStyle = inputBorderRadius !== undefined ? { borderRadius: inputBorderRadius } : undefined;
  const labelText = <>{field.label}{field.required && <span className="text-destructive"> *</span>}</>;
  const sizeCls = inputSizeClasses(inputSize);
  const floatPad = inputSizeFloatingPad(inputSize);
  // Date / time / color inputs always show a native placeholder, so floating
  // labels can't overlap them — keep label permanently raised for these.
  const ft = field.type as string;
  const isAlwaysActiveType = ft === "date" || ft === "time" || ft === "datetime-local" || ft === "month" || ft === "week" || ft === "color";

  if (labelStyle === "floating") {
    const hasValue = value.length > 0;
    const isActive = focused || hasValue || isAlwaysActiveType;
    return (
      <div className="relative" style={{ marginTop: 8 }}>
        {field.type === "textarea" ? (
          <Textarea id={field.id} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={radiusStyle} className={`peer ${floatPad}`} />
        ) : field.type === "select" ? (
          <select id={field.id} className={`w-full border border-input rounded-md px-3 bg-background text-foreground peer ${sizeCls} ${floatPad}`} style={radiusStyle} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
            <option value=""></option>
            {(field.options || []).filter(Boolean).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          </select>
        ) : (
          <Input id={field.id} type={field.type || "text"} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={radiusStyle} className={`peer ${sizeCls} ${floatPad}`} placeholder=" " />
        )}
        <label htmlFor={field.id} className="absolute left-3 transition-all duration-200 pointer-events-none text-muted-foreground bg-background px-1" style={{ top: isActive ? 0 : "50%", fontSize: isActive ? 10 : 14, transform: isActive ? "translateY(-50%)" : "translateY(-50%)" }}>
          {labelText}
        </label>
      </div>
    );
  }

  if (labelStyle === "placeholder") {
    const placeholder = `${field.label}${field.required ? " *" : ""}`;
    return (
      <div>
        {field.type === "textarea" ? (
          <Textarea id={field.id} placeholder={placeholder} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} style={radiusStyle} />
        ) : field.type === "select" ? (
          <select id={field.id} className={`w-full border border-input rounded-md px-3 bg-background text-foreground ${sizeCls}`} style={radiusStyle} required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">{placeholder}</option>
            {(field.options || []).filter(Boolean).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          </select>
        ) : (
          <Input id={field.id} type={field.type || "text"} placeholder={placeholder} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} style={radiusStyle} className={sizeCls} />
        )}
      </div>
    );
  }

  if (labelStyle === "inline") {
    return (
      <div className="flex items-center gap-3">
        <Label htmlFor={field.id} className="shrink-0 min-w-[100px] text-right text-sm">{labelText}</Label>
        <div className="flex-1">
          {field.type === "textarea" ? (
            <Textarea id={field.id} placeholder={field.placeholder || ""} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} style={radiusStyle} />
          ) : field.type === "select" ? (
            <select id={field.id} className={`w-full border border-input rounded-md px-3 bg-background text-foreground ${sizeCls}`} style={radiusStyle} required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
              <option value="">Select…</option>
              {(field.options || []).filter(Boolean).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
            </select>
          ) : (
            <Input id={field.id} type={field.type || "text"} placeholder={field.placeholder || ""} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} style={radiusStyle} className={sizeCls} />
          )}
        </div>
      </div>
    );
  }

  // Default: above
  return (
    <div className="space-y-1.5">
      <Label htmlFor={field.id}>{labelText}</Label>
      {field.type === "textarea" ? (
        <Textarea id={field.id} placeholder={field.placeholder || ""} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} style={radiusStyle} />
      ) : field.type === "select" ? (
        <select id={field.id} className={`w-full border border-input rounded-md px-3 bg-background text-foreground ${sizeCls}`} style={radiusStyle} required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {(field.options || []).filter(Boolean).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      ) : (
        <Input id={field.id} type={field.type || "text"} placeholder={field.placeholder || ""} required={field.required} value={value} onChange={(e) => onChange(e.target.value)} style={radiusStyle} className={sizeCls} />
      )}
    </div>
  );
};

// ─── Repeater Field ───

function parseRepeater(value: string): string[] {
  if (!value) return [];
  try {
    const arr = JSON.parse(value);
    return Array.isArray(arr) ? arr.map((v) => String(v ?? "")) : [];
  } catch {
    return [];
  }
}

function serializeRepeater(items: string[]): string {
  const cleaned = items.map((s) => s ?? "");
  if (cleaned.every((s) => !s.trim())) return "";
  return JSON.stringify(cleaned);
}

const RepeaterField = ({
  field, value, onChange, readOnly, inputBorderRadius, inputSize = "md",
}: {
  field: FormField; value: string; onChange: (v: string) => void; readOnly: boolean; inputBorderRadius?: number; inputSize?: InputSize;
}) => {
  const max = Math.max(1, field.max_items || 5);
  const stored = parseRepeater(value);
  const items = stored.length > 0 ? stored : (readOnly ? [] : [""]);
  const radiusStyle = inputBorderRadius !== undefined ? { borderRadius: inputBorderRadius } : undefined;
  const sizeCls = inputSizeClasses(inputSize);

  const update = (i: number, v: string) => {
    const next = [...items];
    next[i] = v;
    onChange(serializeRepeater(next));
  };

  const add = () => {
    if (items.length >= max) return;
    onChange(serializeRepeater([...items, ""]));
  };

  const remove = (i: number) => {
    const next = items.filter((_, idx) => idx !== i);
    onChange(serializeRepeater(next.length ? next : [""]));
  };

  if (readOnly) {
    const filled = stored.filter((s) => s.trim());
    return (
      <div className="border border-border rounded-sm p-3">
        <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">{field.label}</p>
        {filled.length ? (
          <ol className="list-decimal list-inside text-sm text-foreground space-y-0.5">
            {filled.map((s, i) => <li key={i} className="whitespace-pre-wrap">{s}</li>)}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground italic">—</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Label>{field.label}{field.required && <span className="text-destructive"> *</span>}</Label>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground w-5 shrink-0 text-right">{i + 1}.</span>
            <Input
              type="text"
              value={item}
              required={field.required && i === 0}
              placeholder={field.placeholder || ""}
              onChange={(e) => update(i, e.target.value)}
              style={radiusStyle}
              className={sizeCls}
            />
            {items.length > 1 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => remove(i)} className="shrink-0 h-8 px-2">
                ✕
              </Button>
            )}
          </div>
        ))}
      </div>
      {items.length < max && (
        <Button type="button" variant="outline" size="sm" onClick={add} className="mt-1">
          + Add ({items.length}/{max})
        </Button>
      )}
    </div>
  );
};

export default FormRenderer;
