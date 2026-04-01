import { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, SkipForward, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { TOTAL_STEPS } from "@/hooks/useAccountWizard";

interface WizardShellProps {
  currentStep: number;
  progress: number;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onClose?: () => void;
  canSkip?: boolean;
  canProceed?: boolean;
  nextLabel?: string;
  children: ReactNode;
}

const WizardShell = ({
  currentStep,
  progress,
  onNext,
  onBack,
  onSkip,
  onClose,
  canSkip = true,
  canProceed = true,
  nextLabel = "Continue",
  children,
}: WizardShellProps) => {
  const isFinal = currentStep === TOTAL_STEPS;

  return (
    <div className="min-h-screen bg-secondary flex flex-col">
      {/* Progress header */}
      {!isFinal && (
        <div className="sticky top-0 z-50 bg-background border-b border-border px-6 py-4">
          <div className="max-w-2xl mx-auto">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-sans font-medium text-muted-foreground tracking-wide uppercase">
                Step {currentStep} of {TOTAL_STEPS - 1}
              </span>
              <div className="flex items-center gap-3">
                <span className="text-xs font-sans font-semibold text-accent">
                  {progress}% complete
                </span>
                {onClose && (
                  <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 text-muted-foreground hover:text-foreground">
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        </div>
      )}

      {/* Step content */}
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-2xl">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Navigation footer */}
      {!isFinal && (
        <div className="sticky bottom-0 bg-background border-t border-border px-6 py-4">
          <div className="max-w-2xl mx-auto flex items-center justify-between">
            <div>
              {currentStep > 1 && (
                <Button variant="ghost" onClick={onBack} className="gap-2">
                  <ArrowLeft className="w-4 h-4" /> Back
                </Button>
              )}
            </div>
            <div className="flex items-center gap-3">
              {canSkip && currentStep > 1 && (
                <Button variant="ghost" onClick={onSkip} className="text-muted-foreground gap-2">
                  <SkipForward className="w-4 h-4" /> Skip for now
                </Button>
              )}
              <Button onClick={onNext} disabled={!canProceed} className="gap-2">
                {nextLabel} <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WizardShell;
