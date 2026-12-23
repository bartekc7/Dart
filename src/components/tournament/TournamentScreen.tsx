"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLeague } from "@/components/league/LeagueProvider";
import { LoadError, Loading } from "@/components/league/StatusScreens";
import { LobbyPlayers } from "@/components/live/LobbyPlayers";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Field";
import { api, type ApiError } from "@/lib/api";
import { enoughPlayers, MIN_PLAYERS } from "@/lib/game/engine";
import { scheduleOf, TOURNAMENT_KINDS } from "@/lib/game/tournament";
import { lobbyStatus } from "@/lib/live/lobby";
import { FAST_POLL_MS, IDLE_POLL_MS, usePoll } from "@/lib/live/usePoll";
import type { Tournament } from "@/lib/server/tournaments";
import { MatchesView } from "./MatchesView";
import { TournamentInviteCard } from "./TournamentInvite";

const pollEvery = (d: { tournament: Tournament } | null) => (d?.tournament.status === "lobby" ? FAST_POLL_MS : IDLE_POLL_MS);

/** Turniej: zbieranie graczy, a od startu mecze. */
export function TournamentScreen({ id }: { id: string }) {
  const { state, refresh } = useLeague();
  const me = state.status === "ready" ? state.data.me : null;
  // Po każdej zmianie pytamy od razu, zamiast czekać na następne odpytanie.
  const [version, setVersion] = useState(0);
  const poll = usePoll<{ tournament: Tournament }>(me ? `/api/tournaments/${encodeURIComponent(id)}?v=${version}` : null, pollEvery);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const t = poll.status === "ready" ? poll.data.tournament : null;

  // Baner na starcie pokazuje najbliższy mecz, więc po zmianie odświeżamy też ligę.
  const progress = t && `${t.status}:${t.results.length}`;
  useEffect(() => {
    if (progress) void refresh();
  }, [progress, refresh]);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <LoadError {...state} />;
  if (!me || (poll.status === "error" && poll.error.status === 404))
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p className="text-muted">{me ? "Tego turnieju już nie ma." : "Ten telefon nie należy do żadnej ligi."}</p>
        <ButtonLink href="/" className="max-w-xs">
          Wróć na start
        </ButtonLink>
      </div>
    );
  if (poll.status === "error") return <p className="mt-6 text-center text-muted">Brak połączenia. Próbuję ponownie…</p>;
  if (!t) return <Loading />;

  async function act(action: string, body: object = {}): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/tournaments/${encodeURIComponent(id)}/${action}`, { body });
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setError((e as ApiError).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const canManage = me.member.isOrganizer || t.createdBy === me.member.id;
  const cancel = async () => {
    if (!(await act("cancel"))) return;
    await refresh();
    router.push("/");
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      {t.status === "lobby" ? (
        <Collecting t={t} myId={me.member.id} canManage={canManage} busy={busy} act={act} />
      ) : (
        <MatchesView
          t={t}
          bracket={scheduleOf(t.kind, t.players.map((p) => p.id), t.results)}
          myId={me.member.id}
          canManage={canManage}
          isOrganizer={me.member.isOrganizer}
          busy={busy}
          onWalkover={(match, winner) => act("walkover", { match, winner })}
          onChanged={() => setVersion((v) => v + 1)}
        />
      )}
      <FormError message={error} />
      {canManage && t.status !== "finished" && <CancelTournament busy={busy} onCancel={cancel} />}
    </div>
  );
}

function Collecting({
  t,
  myId,
  canManage,
  busy,
  act,
}: {
  t: Tournament;
  myId: string;
  canManage: boolean;
  busy: boolean;
  act: (action: string, body?: object) => Promise<boolean>;
}) {
  const { state } = useLeague();
  const statusOf = (id: string) => lobbyStatus(t.lobby, id);
  const playing = t.players.filter((p) => statusOf(p.id) !== "no");
  const waiting = playing.filter((p) => statusOf(p.id) === "waiting");
  const enough = enoughPlayers(playing.length);
  const host = state.status === "ready" ? state.data.members.find((m) => m.id === t.createdBy)?.name : undefined;
  return (
    <>
      {waiting.some((p) => p.id === myId) ? (
        <TournamentInviteCard
          invite={{ by: host ?? "Ktoś", kind: t.kind, target: t.target, players: t.players.map((p) => p.name) }}
          busy={busy}
          onAnswer={(yes) => void act("answer", { yes })}
        />
      ) : (
        <section className="rounded-3xl bg-surface-2 px-4 py-4 text-center ring-1 ring-line">
          <p className="text-sm uppercase tracking-wider text-muted">{TOURNAMENT_KINDS[t.kind].name} · mecze do {t.target}</p>
          <p className="mt-1 text-xl font-bold">
            {!enough ? "Za mało graczy" : `Czekamy na ${waiting.length === 1 ? waiting[0].name : `${waiting.length} osoby`}`}
          </p>
          <p className="mt-1 text-sm text-muted">
            {enough ? "Gdy wszyscy odpowiedzą, aplikacja wylosuje pary." : `Turniej jest od ${MIN_PLAYERS} osób. Anuluj go i wybierz graczy od nowa.`}
          </p>
        </section>
      )}
      <LobbyPlayers players={t.players} statusOf={statusOf} myId={myId} onRemove={canManage && playing.length > MIN_PLAYERS ? (player) => void act("remove", { player }) : undefined} />
    </>
  );
}

function CancelTournament({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <button
        type="button"
        onClick={() => setConfirm(true)}
        className="mt-auto w-full rounded-xl border border-dashed border-line py-3 font-semibold text-muted active:bg-surface-2"
      >
        ✕ Anuluj turniej
      </button>
    );
  return (
    <div className="mt-auto flex flex-col gap-3 rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
      <p className="text-lg font-semibold">Anulować turniej?</p>
      <p className="text-muted">Turniej zniknie u wszystkich i nie trafi do historii.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setConfirm(false)} disabled={busy}>
          Nie
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Anuluj
        </Button>
      </div>
    </div>
  );
}
