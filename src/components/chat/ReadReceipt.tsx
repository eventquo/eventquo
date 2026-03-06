import { Check, CheckCheck } from "lucide-react";

interface ReadReceiptProps {
  sent: boolean;
  read: boolean;
  readAt?: string | null;
  variant?: "light" | "dark";
}

const ReadReceipt = ({ sent, read, readAt, variant = "light" }: ReadReceiptProps) => {
  if (!sent) return null;

  const baseColor = variant === "dark" ? "text-white/40" : "text-primary-foreground/40";
  const readColor = variant === "dark" ? "text-[hsl(210,100%,70%)]" : "text-accent";

  return (
    <span className="inline-flex items-center ml-1" title={read && readAt ? `Read ${new Date(readAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Sent"}>
      {read ? (
        <CheckCheck className={`w-3.5 h-3.5 ${readColor}`} />
      ) : (
        <Check className={`w-3.5 h-3.5 ${baseColor}`} />
      )}
    </span>
  );
};

export default ReadReceipt;
