/** Rząd przycisków z liczbami (cel, liczba serii, podział na drużyny); wybrany jest wyróżniony. */
export function ChoiceRow({
  options,
  value,
  onPick,
  label = String,
  small,
}: {
  options: number[];
  /** Wybrana liczba albo null, gdy żadna. */
  value: number | null;
  onPick: (n: number) => void;
  label?: (n: number) => string;
  small?: boolean;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onPick(n)}
          aria-pressed={value === n}
          className={`rounded-2xl bg-surface-2 font-bold ring-1 ring-line aria-pressed:bg-cream aria-pressed:text-board ${small ? "min-h-12 px-1" : "min-h-14 text-xl"}`}
        >
          {label(n)}
        </button>
      ))}
    </div>
  );
}
