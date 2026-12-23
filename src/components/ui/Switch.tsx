/** Przełącznik na całą szerokość (Opcje). */
export function Switch({
  on,
  onChange,
  label,
  disabled,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-lg ring-1 disabled:opacity-60 ${
        on ? "bg-surface-2 font-semibold ring-2 ring-cream" : "bg-surface ring-line"
      }`}
    >
      <span className="flex-1">{label}</span>
      <span aria-hidden className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${on ? "justify-end bg-green" : "justify-start bg-line"}`}>
        <span className="size-5 rounded-full bg-white shadow" />
      </span>
    </button>
  );
}
