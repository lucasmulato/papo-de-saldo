import { INDUSTRIES } from "@/lib/prompts";
import type { Industry } from "@/lib/bank/types";
import { cn } from "@/lib/utils";

interface Props {
  value: Industry;
  onChange: (value: Industry) => void;
}

export function IndustrySwitcher({ value, onChange }: Props) {
  return (
    <div role="radiogroup" aria-label="Setor do assistente" className="inline-flex rounded-full border bg-card p-1">
      {Object.values(INDUSTRIES).map((ind) => (
        <button
          key={ind.id}
          type="button"
          role="radio"
          aria-checked={value === ind.id}
          onClick={() => onChange(ind.id)}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-semibold transition",
            value === ind.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {ind.label}
        </button>
      ))}
    </div>
  );
}
