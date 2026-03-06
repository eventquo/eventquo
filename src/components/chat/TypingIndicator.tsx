interface TypingIndicatorProps {
  typingUsers: string[];
  variant?: "light" | "dark";
}

const TypingIndicator = ({ typingUsers, variant = "light" }: TypingIndicatorProps) => {
  if (typingUsers.length === 0) return null;

  const text =
    typingUsers.length === 1
      ? `${typingUsers[0]} is typing`
      : typingUsers.length === 2
      ? `${typingUsers[0]} and ${typingUsers[1]} are typing`
      : "Several people are typing";

  const dotColor = variant === "dark" ? "bg-[hsl(220,10%,50%)]" : "bg-muted-foreground/60";
  const textColor = variant === "dark" ? "text-[hsl(220,10%,50%)]" : "text-muted-foreground";

  return (
    <div className={`flex items-center gap-1.5 px-3 py-1.5 ${textColor}`}>
      <div className="flex gap-0.5">
        <span className={`w-1.5 h-1.5 rounded-full ${dotColor} animate-bounce`} style={{ animationDelay: "0ms" }} />
        <span className={`w-1.5 h-1.5 rounded-full ${dotColor} animate-bounce`} style={{ animationDelay: "150ms" }} />
        <span className={`w-1.5 h-1.5 rounded-full ${dotColor} animate-bounce`} style={{ animationDelay: "300ms" }} />
      </div>
      <span className="text-[11px] font-sans italic">{text}</span>
    </div>
  );
};

export default TypingIndicator;
