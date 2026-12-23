"use client";

import { PlayerDot } from "@/components/ui/PlayerDot";
import { MAX_TEAM_NAME } from "@/lib/game/teams";
import type { Player, Team } from "@/lib/game/types";
import { ChoiceRow } from "./ChoiceRow";

/** Drużyny na ekranie nowej gry: podział, wylosowane składy i nazwy do zmiany. */
export function TeamPicker({
  teams,
  players,
  splits,
  onSplit,
  onRename,
  onRedraw,
}: {
  teams: Team[];
  players: Player[];
  /** Na ile drużyn można się podzielić. */
  splits: number[];
  onSplit: (count: number) => void;
  onRename: (color: string, name: string) => void;
  onRedraw: () => void;
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Drużyny</h2>
      {splits.length > 1 && (
        <div className="mb-3">
          <ChoiceRow options={splits} value={teams.length} onPick={onSplit} label={(n) => `${n} × ${players.length / n} os.`} small />
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {teams.map((t) => (
          <li key={t.color} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 ring-1 ring-line">
            <PlayerDot color={t.color} big />
            <span className="min-w-0 flex-1">
              <input
                value={t.name}
                maxLength={MAX_TEAM_NAME}
                onChange={(e) => onRename(t.color, e.target.value)}
                aria-label="Nazwa drużyny"
                className="w-full border-b border-dashed border-line bg-transparent py-1 text-lg font-semibold outline-none focus:border-cream"
              />
              <span className="mt-1 block text-sm text-muted">{t.players.map((id) => players.find((p) => p.id === id)?.name).join(", ")}</span>
            </span>
            <span aria-hidden className="text-muted">
              ✎
            </span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onRedraw} className="mt-3 w-full rounded-2xl py-3 font-semibold text-cream ring-1 ring-line active:bg-surface-2">
        🎲 Losuj drużyny od nowa
      </button>
    </section>
  );
}
