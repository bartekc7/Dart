/**
 * Czapka Mikołaja nakładana na logo i ikonkę w ładowaniu. Rysowana zawsze,
 * widoczna tylko w motywie świątecznym (CSS: :root[data-festive] .santa-hat).
 */
export function SantaHat() {
  return (
    <svg viewBox="0 0 34 28" className="santa-hat" aria-hidden>
      <path
        d="M5 20 C6 9 13 3.5 21 3.5 C27 3.5 30 7 30.5 13 C28 10 25 9.5 22.5 11 C25 14 26.5 17 26.5 20 Z"
        fill="#d42f3c"
      />
      <path d="M21 3.5 C27 3.5 30 7 30.5 13 C28 10 25 9.5 22.5 11 C24 8 23.5 5.5 21 3.5 Z" fill="#a51f2b" />
      <circle cx="30" cy="14" r="3.6" fill="#fbfbf8" stroke="#cfd4d8" strokeWidth="0.8" />
      <rect x="2.5" y="18" width="27" height="7.5" rx="3.75" fill="#fbfbf8" stroke="#cfd4d8" strokeWidth="0.8" />
    </svg>
  );
}
