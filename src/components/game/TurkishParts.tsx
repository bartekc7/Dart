import type { Turkish } from "@/lib/game/turkish";
import type { GameState } from "@/lib/game/types";

/** Numer gracza na tarczy, w kółku jak pole do trafienia. `mine` – numer oglądającego, szary; `out` – gracz odpadł, numer przekreślony. */
export function NumberBadge({ n, mine, out }: { n: number; mine?: boolean; out?: boolean }) {
  return (
    <span
      role="img"
      aria-label={mine ? `Twój numer ${n}` : `Numer ${n}`}
      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-lg font-bold tabular-nums ${out ? "text-muted line-through decoration-2 ring-2 ring-line" : mine ? "bg-neutral-400 text-neutral-900" : "bg-cream text-board"}`}
    >
      {n}
    </span>
  );
}

/** „Ola −3, Kuba −1, leczenie +2” – co wpisano w trwającej serii. */
function turnText(game: GameState, t: Turkish): string {
  return (t.turn?.hits ?? [])
    .map(({ to, by }) => (by > 0 ? `leczenie +${by}` : `${game.players.find((p) => p.id === to)?.name ?? ""} −${-by}`))
    .join(", ");
}

/** Środek belki rzucającego: jego numer i życia, a pod spodem wpisane trafienia. */
export function TurkishHeadline({ game, t }: { game: GameState; t: Turkish }) {
  const id = t.current!;
  return (
    <>
      <p className="text-4xl leading-tight font-bold tabular-nums land:text-6xl">
        <span className="text-xl font-semibold opacity-90">numer </span>
        {t.numbers.get(id)}
        <span className="ml-4">♥ {t.lives.get(id)}</span>
      </p>
      <p className="min-h-6 text-sm">{turnText(game, t) || "Turkish Tournament"}</p>
    </>
  );
}
