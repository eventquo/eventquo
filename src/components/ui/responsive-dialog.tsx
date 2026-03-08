import * as React from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface ResponsiveDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

const ResponsiveDialog = ({ open, onOpenChange, children }: ResponsiveDialogProps) => {
  const isMobile = useIsMobile();
  if (isMobile) {
    return <Drawer open={open} onOpenChange={onOpenChange}>{children}</Drawer>;
  }
  return <Sheet open={open} onOpenChange={onOpenChange}>{children}</Sheet>;
};

const ResponsiveDialogTrigger = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogTrigger>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerTrigger {...props}>{children}</DrawerTrigger>;
  return <SheetTrigger {...props}>{children}</SheetTrigger>;
};

const ResponsiveDialogContent = ({ children, className, ...props }: React.ComponentPropsWithoutRef<typeof SheetContent> & { className?: string }) => {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <DrawerContent>
        <div className="overflow-y-auto max-h-[85vh] px-4 pb-4">
          {children}
        </div>
      </DrawerContent>
    );
  }
  return (
    <SheetContent side="right" className={cn("sm:max-w-2xl overflow-y-auto [&>button.absolute]:hidden flex flex-col", className)} {...props}>
      {children}
    </SheetContent>
  );
};

const ResponsiveDialogHeader = ({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerHeader className={className} {...props}>{children}</DrawerHeader>;
  return (
    <SheetHeader className={cn("flex-row items-center justify-between pb-4 mb-2 border-b border-border space-y-0 gap-3 -mx-6 px-6", className)} {...props}>
      <div className="flex items-center gap-2.5 min-w-0">
        {children}
      </div>
      <SheetClose className="rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none shrink-0">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </SheetClose>
    </SheetHeader>
  );
};

const ResponsiveDialogFooter = ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerFooter {...props}>{children}</DrawerFooter>;
  return <SheetFooter {...props}>{children}</SheetFooter>;
};

const ResponsiveDialogTitle = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogTitle>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerTitle {...props}>{children}</DrawerTitle>;
  return <SheetTitle {...props}>{children}</SheetTitle>;
};

const ResponsiveDialogDescription = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogDescription>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerDescription {...props}>{children}</DrawerDescription>;
  return <SheetDescription {...props}>{children}</SheetDescription>;
};

const ResponsiveDialogClose = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogClose>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerClose {...props}>{children}</DrawerClose>;
  return <SheetClose {...props}>{children}</SheetClose>;
};

export {
  ResponsiveDialog,
  ResponsiveDialogTrigger,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogFooter,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
  ResponsiveDialogClose,
};