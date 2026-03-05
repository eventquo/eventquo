import { useState } from "react";
import { Eye, EyeOff, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import type { CardDefinition } from "@/hooks/useCardPreferences";

interface Props {
  cards: CardDefinition[];
  hiddenCards: Set<string>;
  onToggle: (key: string) => void;
}

const CardVisibilityToggle = ({ cards, hiddenCards, onToggle }: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 text-muted-foreground">
          <Settings2 className="w-4 h-4" />
          <span className="hidden sm:inline">Customize</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-3">Show / Hide Sections</p>
        <div className="space-y-2">
          {cards.map((card) => (
            <div key={card.key} className="flex items-center justify-between">
              <span className="text-sm font-sans text-foreground">{card.label}</span>
              <Switch
                checked={!hiddenCards.has(card.key)}
                onCheckedChange={() => onToggle(card.key)}
              />
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default CardVisibilityToggle;
