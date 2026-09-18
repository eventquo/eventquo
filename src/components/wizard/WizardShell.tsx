import { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, SkipForward, X, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { TOTAL_STEPS } from "@/hooks/useAccountWizard";
import logoWhite from "@/assets/logo-eventquo-white.png";
import logoDark from "@/assets/logo-dark-long.png";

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

  if (isFinal) {
    return <div className="min-h-screen bg-background">{children}</div>;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* Brand rail — matches the signup experience */}
      <aside
        className="hidden lg:flex lg:w-[380px] xl:w-[440px] shrink-0 flex-col justify-between p-10 text-white relative overflow-hidden"
        style={{
          background:
            "var(--gradient-testimonial), linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 100%)",
        }}
      >
        <img src={logoWhite} alt="EventQuo" className="h-8 w-auto self-start opacity-95" />

        <div className="space-y-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-white/70 font-sans">
              Account setup
            </p>
            <h2 className="mt-3 text-3xl font-serif font-semibold leading-tight">
              Let's shape EventQuo around the way you work.
            </h2>
            <p className="mt-3 text-sm text-white/80 leading-relaxed font-sans">
              A few quick questions and your invoices, portal and calendar all arrive
              already wearing your brand.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-sm font-sans">
              <span className="text-white/80">
                Step {currentStep} of {TOTAL_STEPS - 1}
              </span>
              <span className="font-semibold">{progress}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/25 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-white"
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.4, ease: "easeOut" }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-white/70 font-sans">
          <Sparkles className="w-3.5 h-3.5" />
          You can skip anything and finish it later in Settings.
        </div>
      </aside>

      {/* Content column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <div className="lg:hidden sticky top-0 z-50 bg-background border-b border-border px-5 py-3">
          <div className="flex items-center justify-between mb-2">
            <img src={logoDark} alt="EventQuo" className="h-6 w-auto" />
            <div className="flex items-center gap-3">
              <span className="text-xs font-sans font-semibold text-muted-foreground">
                {currentStep}/{TOTAL_STEPS - 1}
              </span>
              {onClose && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
          <Progress value={progress} className="h-1.5" />
        </div>

        {/* Desktop close */}
        {onClose && (
          <div className="hidden lg:flex justify-end px-8 pt-6">
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        )}

        <div className="flex-1 flex items-center justify-center px-5 sm:px-10 py-10">
          <div className="w-full max-w-xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.25 }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Navigation footer */}
        <div className="sticky bottom-0 bg-background/95 backdrop-blur border-t border-border px-5 sm:px-10 py-4">
          <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
            <div>
              {currentStep > 1 && (
                <Button variant="ghost" onClick={onBack} className="gap-2">
                  <ArrowLeft className="w-4 h-4" /> Back
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {canSkip && currentStep > 1 && (
                <Button variant="ghost" onClick={onSkip} className="text-muted-foreground gap-2">
                  <SkipForward className="w-4 h-4" /> Skip for now
                </Button>
              )}
              <button
                onClick={onNext}
                disabled={!canProceed}
                className="px-6 py-3 rounded-md text-action-foreground font-sans font-semibold text-sm transition-all duration-200 disabled:opacity-50 disabled:hover:translate-y-0 flex items-center justify-center gap-2 shadow-lg shadow-[hsl(var(--vibrant-1)/0.35)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.45)] hover:-translate-y-0.5 bg-gradient-to-r from-[hsl(var(--vibrant-1))] via-[hsl(var(--action))] to-[hsl(var(--vibrant-2))]"
              >
                {nextLabel} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WizardShell;
