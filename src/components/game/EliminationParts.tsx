import type { Elimination } from "@/lib/game/elimination";
import { ELIMINATION, MODES } from "@/lib/game/modes";
import type { PlayerId } from "@/lib/game/types";

/** Życia gracza: pełne serca zostały, puste stracone. */
export function Lives({ left, of }: { left: number; of: number }) {
  return (
    <span role="img" aria-label={`Życia: ${left} z ${of}`} className="whitespace-nowrap">
      {"♥".repeat(left)}
      <span className="opacity-30">{"♥".repeat(of - left)}</span>
    </span>
  );
}

/**
 * Środek belki rzucającego w grze na eliminację: życia (Killer) albo numer rundy,
 * a pod spodem, ile punktów wystarczy, żeby być bezpiecznym.
 */
export function EliminationHeadline({ e, id }: { e: Elimination; id: PlayerId }) {
  const { name } = MODES[e.mode];
  const { lives } = ELIMINATION[e.mode];
  const part = e.playoff ? "Dogrywka" : `Runda ${e.round}`;
  return (
    <>
      <p className="text-5xl leading-tight font-bold tabular-nums max-[380px]:text-4xl land:text-7xl">
        {lives > 1 ? <Lives left={e.lives.get(id) ?? 0} of={lives} /> : part}
      </p>
      {/* Próg zastępuje podpis, tak jak podpowiedź „kończ” w zwykłej grze – nie zabiera miejsca. */}
      {e.safeFrom !== null && e.safeFrom <= 180 ? (
        <p className="mx-auto w-fit rounded-full bg-white/20 px-3 text-lg leading-snug font-bold land:text-2xl">
          <span className="text-sm font-semibold opacity-90">{lives > 1 && `${part} · `}bezpiecznie od </span>
          {e.safeFrom}
        </p>
      ) : (
        <p className="mt-1 text-sm uppercase tracking-wider opacity-90">{lives > 1 ? `${part} · ${name}` : name}</p>
      )}
    </>
  );
}

/** Wynik poprzedniej rundy albo dogrywka – nad listą graczy. */
export function RoundNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="status" className="rounded-xl bg-surface-2 px-3 py-1 text-center text-sm font-semibold">
      {text}
    </p>
  );
}

/** Prawa strona wiersza gracza: punkty w tej rundzie („–”, dopóki nie rzucił). */
export function RoundScore({ e, id }: { e: Elimination; id: PlayerId }) {
  const score = e.scores.get(id);
  return (
    <span className="text-right font-mono text-xl font-bold tabular-nums land:text-3xl" aria-label={score === undefined ? "Bez rzutu w tej rundzie" : `W tej rundzie ${score}`}>
      {score ?? <span className="text-muted">–</span>}
    </span>
  );
}
