import { Link } from "react-router-dom";
import { CheckCircle2, Circle, ChevronRight, X, PartyPopper, Rocket } from "lucide-react";
import { useOnboarding } from "@/hooks/useOnboarding";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useState, useEffect, useRef } from "react";
import confetti from "canvas-confetti";

const OnboardingChecklist = () => {
  const { steps, loading, dismissed, dismiss, completedCount, totalCount, allCompleted } = useOnboarding();
  const [expanded, setExpanded] = useState(true);
  const [showCelebration, setShowCelebration] = useState(false);
  const confettiFired = useRef(false);

  useEffect(() => {
    if (allCompleted && !dismissed && !confettiFired.current) {
      confettiFired.current = true;
      setShowCelebration(true);
      // Fire confetti
      const duration = 3000;
      const end = Date.now() + duration;
      const fire = () => {
        confetti({
          particleCount: 3,
          angle: 60,
          spread: 55,
          origin: { x: 0, y: 0.7 },
          colors: ["#c9a96e", "#1a2b4a", "#976ec9", "#f5f0e8"],
        });
        confetti({
          particleCount: 3,
          angle: 120,
          spread: 55,
          origin: { x: 1, y: 0.7 },
          colors: ["#c9a96e", "#1a2b4a", "#976ec9", "#f5f0e8"],
        });
        if (Date.now() < end) requestAnimationFrame(fire);
      };
      fire();
    }
  }, [allCompleted, dismissed]);

  if (loading || dismissed === null) return null;
  if (dismissed) return null;

  // Show celebration state
  if (allCompleted && showCelebration) {
    return (
      <div className="bg-background border border-accent rounded-sm mb-8 overflow-hidden p-8 text-center">
        <div className="flex justify-center mb-4">
          <div className="w-14 h-14 rounded-full bg-accent/20 flex items-center justify-center">
            <PartyPopper className="w-7 h-7 text-accent" />
          </div>
        </div>
        <h3 className="text-lg font-serif font-semibold text-foreground mb-2">
          You're All Set! 🎉
        </h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-md mx-auto">
          Congratulations! You've completed all the setup steps. Your account is ready to go.
        </p>
        <Button onClick={dismiss} variant="outline" size="sm">
          Dismiss
        </Button>
      </div>
    );
  }

  if (allCompleted) return null;

  const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="bg-background border border-border rounded-sm mb-8 overflow-hidden">
      {/* Header */}
      <div className="p-5 pb-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-sm bg-accent flex items-center justify-center shrink-0">
              <Rocket className="w-5 h-5 text-accent-foreground" />
            </div>
            <div>
              <h3 className="text-sm font-sans font-semibold text-foreground">Getting Started</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {completedCount} of {totalCount} steps completed
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground h-7 px-2"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Collapse" : "Expand"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={dismiss}
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
        <Progress value={progress} className="h-1.5" />
      </div>

      {/* Steps */}
      {expanded && (
        <div className="px-5 pb-5">
          <div className="space-y-1">
            {steps.map((step) => (
              <Link
                key={step.key}
                to={step.link}
                className={`flex items-center gap-3 p-3 rounded-sm transition-colors group ${
                  step.completed
                    ? "opacity-60 hover:opacity-80"
                    : "hover:bg-muted/50"
                }`}
              >
                {step.completed ? (
                  <CheckCircle2 className="w-5 h-5 text-accent shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-muted-foreground/40 shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-sans font-medium ${
                      step.completed
                        ? "line-through text-muted-foreground"
                        : "text-foreground group-hover:text-accent"
                    } transition-colors`}
                  >
                    {step.label}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{step.description}</p>
                </div>
                {!step.completed && (
                  <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                )}
              </Link>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-border">
            <button
              onClick={dismiss}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors underline"
            >
              Dismiss walkthrough
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default OnboardingChecklist;
