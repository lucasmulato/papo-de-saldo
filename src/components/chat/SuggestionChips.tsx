interface Props {
  suggestions: string[];
  disabled?: boolean;
  onPick: (text: string) => void;
}

export function SuggestionChips({ suggestions, disabled, onPick }: Props) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      {suggestions.map((s) => (
        <button
          key={s}
          type="button"
          disabled={disabled}
          onClick={() => onPick(s)}
          className="shrink-0 rounded-full border border-primary/20 bg-card px-3.5 py-1.5 text-sm font-medium text-primary transition hover:border-primary/40 hover:bg-secondary disabled:opacity-50"
        >
          {s}
        </button>
      ))}
    </div>
  );
}

export default SuggestionChips;
