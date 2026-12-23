"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api";
import { FAST_POLL_MS, usePoll } from "@/lib/live/usePoll";
import type { DuelsMe } from "@/lib/server/duels";
import type { GameInvite, LiveGame } from "@/lib/server/league";
import { GameInviteDialog } from "@/components/live/GameInvite";
import { TournamentInviteDialog } from "@/components/tournament/TournamentInvite";
import type { TournamentInvite } from "@/lib/server/tournaments";
import { InviteCard } from "./InviteCard";

/** Gdy czekam na odpowiedź rywala albo ktoś w lidze gra – szybciej (zmiany widać po 1–2 s). */
const BUSY_POLL_MS = FAST_POLL_MS;
/** Gdy nic się nie dzieje: rzadko, żeby nie zużywać limitów serwera i bazy. */
const IDLE_POLL_MS = 10_000;

type Pulse = DuelsMe & { live?: LiveGame[] | null; gameInvite?: GameInvite | null; tournamentInvite?: TournamentInvite | null };

const DuelContext = createContext<DuelsMe | null>(null);
const LiveContext = createContext<{ games: LiveGame[] | null; want: (on: boolean) => void } | null>(null);

const pollEvery = (d: Pulse | null) => (d?.outgoing || d?.live?.some((g) => !g.finished) ? BUSY_POLL_MS : IDLE_POLL_MS);

/**
 * Gry 1 na 1 w tle całej aplikacji: telefon co kilka sekund sprawdza, czy ktoś
 * go zaprasza (do 1 na 1 albo do gry ligowej – potwierdzenie udziału). Zaproszenie wyskakuje jako okno nad każdym ekranem.
 * Gdy ekran startowy pokazuje banery gier ligi (useLiveGames), to samo zapytanie
 * przynosi też trwające gry ligi – jedno zapytanie w tle zamiast dwóch.
 */
export function DuelProvider({ children }: { children: ReactNode }) {
  const [liveWanted, setLiveWanted] = useState(0);
  const poll = usePoll<Pulse>(liveWanted > 0 ? "/api/duels/me?live=1" : "/api/duels/me", pollEvery);
  const data = poll.status === "ready" ? poll.data : null;
  const [live] = useState(() => ({ want: (on: boolean) => setLiveWanted((n) => n + (on ? 1 : -1)) }));
  const games = liveWanted > 0 && Array.isArray(data?.live) ? data.live : null;
  return (
    <DuelContext.Provider value={data}>
      <LiveContext.Provider value={{ games, want: live.want }}>
        {children}
        {data?.incoming && <IncomingInvite key={data.incoming.id} duel={data.incoming} />}
        {data?.gameInvite && <GameInviteDialog key={data.gameInvite.id} invite={data.gameInvite} />}
        {data?.tournamentInvite && !data.gameInvite && <TournamentInviteDialog key={data.tournamentInvite.id} invite={data.tournamentInvite} />}
      </LiveContext.Provider>
    </DuelContext.Provider>
  );
}

/**
 * Trwające (i świeżo zakończone) gry ligi dla banerów na ekranie startowym.
 * null, dopóki się nie wczytają. Dopóki komponent jest na ekranie, zapytanie w tle
 * dokłada gry ligi i przyspiesza, gdy ktoś gra.
 */
export function useLiveGames(): LiveGame[] | null {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error("useLiveGames poza DuelProvider");
  const { want } = ctx;
  useEffect(() => {
    want(true);
    return () => want(false);
  }, [want]);
  return ctx.games;
}

/** Stan 1 na 1 tego telefonu (null = jeszcze nie wczytano albo brak bazy). */
export function useDuels(): DuelsMe | null {
  return useContext(DuelContext);
}

function IncomingInvite({ duel }: { duel: NonNullable<DuelsMe["incoming"]> }) {
  const router = useRouter();
  const path = usePathname();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Krótka wibracja, żeby zaproszenie nie umknęło (Android).
  useEffect(() => {
    try {
      navigator.vibrate?.([60, 60, 60]);
    } catch {}
  }, []);
  // Na ekranie tej gry zaproszenie jest już pokazane w treści.
  if (hidden || path === `/1na1/${duel.id}`) return null;

  async function act(action: "accept" | "decline") {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/duels/${duel.id}/${action}`, { method: "POST" });
      setHidden(true);
      if (action === "accept") router.push(`/1na1/${duel.id}`);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal aria-label="Zaproszenie do gry 1 na 1">
      <div className="w-full max-w-sm">
        <InviteCard duel={duel} busy={busy} error={error} onAccept={() => act("accept")} onDecline={() => act("decline")} />
      </div>
    </div>
  );
}
