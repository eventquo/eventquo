import * as React from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Dialog,
  DialogClose,
  DialogContent,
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
  return <Dialog open={open} onOpenChange={onOpenChange}>{children}</Dialog>;
};

const ResponsiveDialogTrigger = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogTrigger>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerTrigger {...props}>{children}</DrawerTrigger>;
  return <DialogTrigger {...props}>{children}</DialogTrigger>;
};

const ResponsiveDialogContent = ({ children, className, ...props }: React.ComponentPropsWithoutRef<typeof DialogContent>) => {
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
  return <DialogContent className={className} {...props}>{children}</DialogContent>;
};

const ResponsiveDialogHeader = ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerHeader {...props}>{children}</DrawerHeader>;
  return <DialogHeader {...props}>{children}</DialogHeader>;
};

const ResponsiveDialogFooter = ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerFooter {...props}>{children}</DrawerFooter>;
  return <DialogFooter {...props}>{children}</DialogFooter>;
};

const ResponsiveDialogTitle = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogTitle>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerTitle {...props}>{children}</DrawerTitle>;
  return <DialogTitle {...props}>{children}</DialogTitle>;
};

const ResponsiveDialogDescription = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogDescription>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerDescription {...props}>{children}</DrawerDescription>;
  return <DialogDescription {...props}>{children}</DialogDescription>;
};

const ResponsiveDialogClose = ({ children, ...props }: React.ComponentPropsWithoutRef<typeof DialogClose>) => {
  const isMobile = useIsMobile();
  if (isMobile) return <DrawerClose {...props}>{children}</DrawerClose>;
  return <DialogClose {...props}>{children}</DialogClose>;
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
