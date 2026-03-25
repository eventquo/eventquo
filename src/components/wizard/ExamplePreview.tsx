import { useState } from "react";
import { Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatePresence, motion } from "framer-motion";

interface ExamplePreviewProps {
  title: string;
  children: React.ReactNode;
}

const ExamplePreview = ({ title, children }: ExamplePreviewProps) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-xs text-muted-foreground gap-1.5 hover:text-accent"
        onClick={() => setOpen(true)}
      >
        <Eye className="w-3.5 h-3.5" /> See an example
      </Button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mt-4 bg-muted/50 border border-border rounded-sm p-5 relative"
          >
            <button
              onClick={() => setOpen(false)}
              className="absolute top-2 right-2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans font-semibold mb-3">
              {title}
            </p>
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default ExamplePreview;
