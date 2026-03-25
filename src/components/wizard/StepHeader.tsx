interface StepHeaderProps {
  emoji?: string;
  title: string;
  subtitle: string;
}

const StepHeader = ({ emoji, title, subtitle }: StepHeaderProps) => (
  <div className="mb-8">
    {emoji && <span className="text-3xl mb-3 block">{emoji}</span>}
    <h2 className="text-2xl font-serif font-semibold text-foreground mb-2">{title}</h2>
    <p className="text-sm text-muted-foreground font-sans leading-relaxed">{subtitle}</p>
  </div>
);

export default StepHeader;
