"use client";

import { usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { PlayerDot } from "@/components/ui/PlayerDot";
import type { LobbyStatus } from "@/lib/live/lobby";
import type { Player } from "@/lib/game/types";

const LABEL: Record<LobbyStatus, { text: string; className: string }> = {
  host: { text: "✓ zaprasza", className: "text-green" },
  ok: { text: "✓ gra", className: "text-green" },
  free: { text: "✓ bez telefonu", className: "text-muted" },
  waiting: { text: "⏳ czeka", className: "text-muted" },
  no: { text: "✕ nie gra", className: "text-red" },
};

/** Lista graczy gry czekającej na potwierdzenia: kto już potwierdził, a na kogo czekamy. */
export function LobbyPlayers({
  players,
  statusOf,
  myId,
  onRemove,
}: {
  players: Player[];
  statusOf: (id: string) => LobbyStatus;
  myId: string;
  /** Usunięcie z gry kogoś, kto nie odpowiada (tylko u zaczynającego). */
  onRemove?: (id: string) => void;
}) {
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  return (
    <ol className="flex flex-col gap-2">
      {players.map(({ id, name }, i) => {
        const status = statusOf(id);
        const label = LABEL[status];
        return (
          <li
            key={id}
            className={`flex min-h-14 items-center gap-2 rounded-2xl bg-surface py-2 pr-2 pl-4 ring-1 ring-line ${
              status === "no" ? "opacity-60" : ""
            }`}
          >
            <span className="w-6 text-center font-mono text-muted">{i + 1}.</span>
            <PlayerDot color={colorOf(id)} icon={iconOf(id)} />
            <span className={`flex-1 truncate text-lg font-medium ${status === "no" ? "line-through decoration-1" : ""}`}>
              {name}
              {id === myId && <span className="font-normal text-muted"> (Ty)</span>}
            </span>
            <span className={`shrink-0 text-sm font-semibold ${label.className} ${status === "waiting" ? "animate-pulse" : ""}`}>
              {label.text}
            </span>
            {onRemove && status === "waiting" && (
              <button
                type="button"
                aria-label={`Usuń ${name} z gry`}
                onClick={() => onRemove(id)}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-lg"
              >
                ✕
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
