"use client";

import Link from "next/link";
import { useLeague } from "@/components/league/LeagueProvider";
import { isReady } from "@/lib/game/bracket";
import { scheduleOf } from "@/lib/game/tournament";

/** Pasek na ekranie głównym: trwający turniej i najbliższy mecz (najpierw mój). */
export function TournamentBanner({ myId }: { myId: string }) {
  const { state } = useLeague();
  const t = state.status === "ready" ? state.data.tournament : null;
  if (!t) return null;
  const nameOf = (id: string | null) => t.players.find((p) => p.id === id)?.name ?? "";
  const ready = scheduleOf(t.kind, t.players.map((p) => p.id), t.results)
    .rounds.flatMap((r) => r.matches.map((m) => ({ ...m, round: r.name })))
    .filter(isReady);
  const mine = ready.find((m) => m.a.player === myId || m.b.player === myId);
  const next = mine ?? ready[0];
  const text =
    t.status === "lobby" ? "Zbieramy graczy" : mine ? `Grasz z: ${nameOf(mine.a.player === myId ? mine.b.player : mine.a.player)}` : next ? `Teraz: ${nameOf(next.a.player)} i ${nameOf(next.b.player)}` : "Zobacz mecze";
  return (
    <Link
      href={`/turniej/${encodeURIComponent(t.id)}`}
      className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${mine && t.status === "active" ? "bg-green/15 ring-2 ring-green/60" : "bg-surface ring-1 ring-line active:bg-surface-2"}`}
    >
      <span className="text-2xl" aria-hidden>
        🏆
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Turniej{t.status === "active" && next ? `: ${next.round.toLowerCase()}` : ""}</span>
        <span className="block truncate text-sm text-muted">{text}</span>
      </span>
      <span className="text-xl text-muted" aria-hidden>
        ›
      </span>
    </Link>
  );
}
