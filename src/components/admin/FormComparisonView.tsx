import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Download, AlertTriangle, ChevronRight, User, FileText } from "lucide-react";
import {
  FormSchema, FormField, FormStep,
  getInputFields, getSteps, hasSteps, isStaticField,
} from "@/lib/form-types";
import { parseSchema } from "@/components/FormRenderer";

interface ClientInfo {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

interface Submission {
  id: string;
  form_id: string;
  data: Record<string, string>;
  created_at: string;
  client_id: string | null;
  clients: { first_name: string; last_name: string; email: string | null } | null;
}

interface FormComparisonViewProps {
  formName: string;
  rawFields: any;
  submissions: Submission[];
  requiredRespondents: "one" | "all"; // kept for backward compat / header display
  totalClients: number;
  onDownloadPdf?: () => void;
}

const FormComparisonView = ({
  formName, rawFields, submissions, requiredRespondents, totalClients, onDownloadPdf,
}: FormComparisonViewProps) => {
  const schema = parseSchema(rawFields);
  const steps = getSteps(schema);
  const isMultiStep = hasSteps(schema) && steps.length > 1;
  const inputFields = getInputFields(schema);
  const [activeStepId, setActiveStepId] = useState(steps[0]?.id || "");

  // Get fields for currently active step
  const activeStep = steps.find((s) => s.id === activeStepId) || steps[0];
  const activeFields = activeStep
    ? activeStep.rows.flatMap((r) => r.fields.filter((f) => !isStaticField(f.type)))
    : inputFields;

  const clientNames = submissions.map((sub) =>
    sub.clients ? `${sub.clients.first_name} ${sub.clients.last_name}`.trim() : "Anonymous"
  );

  const detectConflict = (fieldId: string): boolean => {
    if (submissions.length < 2) return false;
    const answers = submissions.map((s) => (s.data?.[fieldId] || "").trim().toLowerCase());
    return answers.some((a, i) => i > 0 && a !== answers[0] && a !== "" && answers[0] !== "");
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-border">
        <div>
          <h3 className="text-lg font-serif font-semibold text-foreground">{formName}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {submissions.length} of {requiredRespondents === "all" ? totalClients : 1} response{totalClients !== 1 ? "s" : ""}
          </p>
        </div>
        {onDownloadPdf && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onDownloadPdf}>
            <Download className="w-3.5 h-3.5" /> PDF Summary
          </Button>
        )}
      </div>

      <div className="flex flex-1 mt-4 gap-4 min-h-0">
        {/* Step sidebar (if multi-step) */}
        {isMultiStep && (
          <div className="w-48 shrink-0 border-r border-border pr-4 hidden md:block">
            <p className="text-[10px] font-semibold tracking-widest uppercase text-muted-foreground mb-3">Steps</p>
            <div className="space-y-1">
              {steps.map((step, i) => (
                <button
                  key={step.id}
                  onClick={() => setActiveStepId(step.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                    activeStepId === step.id
                      ? "bg-accent/10 text-accent font-medium"
                      : "text-muted-foreground hover:bg-muted/50"
                  }`}
                >
                  <span className="text-[10px] text-muted-foreground mr-2">{i + 1}.</span>
                  {step.title || `Step ${i + 1}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Question-first answers */}
        <ScrollArea className="flex-1">
          {/* Mobile step selector */}
          {isMultiStep && (
            <div className="md:hidden mb-4 flex gap-1.5 overflow-x-auto pb-2">
              {steps.map((step, i) => (
                <button
                  key={step.id}
                  onClick={() => setActiveStepId(step.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    activeStepId === step.id
                      ? "bg-accent text-accent-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {step.title || `Step ${i + 1}`}
                </button>
              ))}
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeStepId}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {activeFields.map((field) => {
                const fieldRespondents = field.required_respondents || requiredRespondents || "one";
                const hasConflict = fieldRespondents === "all" && detectConflict(field.id);

                return (
                  <div
                    key={field.id}
                    className={`border rounded-lg p-4 ${
                      hasConflict
                        ? "border-amber-400/50 bg-amber-50/30 dark:bg-amber-950/10"
                        : "border-border bg-card"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-3">
                      <p className="text-xs font-semibold tracking-wider uppercase text-muted-foreground flex-1">
                        {field.label}
                      </p>
                      {hasConflict && (
                        <Badge variant="outline" className="text-amber-600 border-amber-300 gap-1 text-[10px]">
                          <AlertTriangle className="w-3 h-3" /> Differs
                        </Badge>
                      )}
                    </div>

                    {submissions.length === 0 ? (
                      <p className="text-sm text-muted-foreground italic">No responses yet</p>
                    ) : (
                      <div className="space-y-2">
                        {submissions.map((sub, i) => {
                          const answer = sub.data?.[field.id] || "";
                          const name = clientNames[i];
                          return (
                            <div key={sub.id} className="flex items-start gap-3">
                              <div className="w-7 h-7 rounded-full bg-accent/10 flex items-center justify-center shrink-0 mt-0.5">
                                <User className="w-3.5 h-3.5 text-accent" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[10px] font-medium text-muted-foreground mb-0.5">{name}</p>
                                <p className="text-sm text-foreground whitespace-pre-wrap">
                                  {answer || <span className="text-muted-foreground italic">—</span>}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </ScrollArea>
      </div>
    </div>
  );
};

export default FormComparisonView;
