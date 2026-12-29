import type { Turkish } from "@/lib/game/turkish";
import type { GameState } from "@/lib/game/types";

/** Numer gracza na tarczy, w kółku jak pole do trafienia. */
export function NumberBadge({ n }: { n: number }) {
  return (
    <span
      role="img"
      aria-label={`Numer ${n}`}
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-cream text-lg font-bold text-board tabular-nums"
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
