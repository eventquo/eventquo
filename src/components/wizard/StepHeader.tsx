interface StepHeaderProps {
  emoji?: string;
  title: string;
  subtitle: string;
}

const StepHeader = ({ emoji, title, subtitle }: StepHeaderProps) => (
  <div className="mb-8">
    {emoji && (
      <span
        className="inline-flex items-center justify-center w-11 h-11 rounded-xl text-xl mb-4"
        style={{
          background:
            "linear-gradient(135deg, hsl(var(--vibrant-1) / 0.15) 0%, hsl(var(--vibrant-2) / 0.15) 100%)",
        }}
      >
        {emoji}
      </span>
    )}
    <h2 className="text-2xl sm:text-3xl font-serif font-semibold text-foreground mb-2 leading-tight">
      {title}
    </h2>
    <p className="text-sm text-muted-foreground font-sans leading-relaxed">{subtitle}</p>
  </div>
);

export default StepHeader;
