"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FinalStandings, GameStats } from "@/components/game/FinalStandings";
import { useLeague, useMemberName, usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { RulesDialog } from "@/components/ui/RulesDialog";
import { accentBackground, activeRowStyle } from "@/lib/colors";
import { LoadError, Loading } from "@/components/league/StatusScreens";
import { Button, ButtonLink } from "@/components/ui/Button";
import { checkout, currentPlayer, finishedAt, finishOrder, formatCheckout, gameDuration, formatDuration, gameStart, placeOf, remainingFor, winnerName } from "@/lib/game/engine";
import { EliminationHeadline, Lives, RoundNote, RoundScore } from "@/components/game/EliminationParts";
import { eliminationOf, isElimination, roundNote } from "@/lib/game/elimination";
import { countsDown, ELIMINATION, gameTitle } from "@/lib/game/modes";
import { SniperHeadline } from "@/components/game/SniperParts";
import { formatOdds } from "@/lib/game/odds";
import { useOdds, type PlayerOdds } from "./useOdds";
import { gameRules } from "@/lib/game/rules";
import { isSniper, sniperNote, sniperOf } from "@/lib/game/sniper";
import { isTeamGame, teamOf } from "@/lib/game/teams";
import { isTurkish, turkishOf } from "@/lib/game/turkish";
import { NumberBadge, TurkishHeadline } from "@/components/game/TurkishParts";
import { TeamRows } from "@/components/game/TeamParts";
import { SinceFinish } from "@/components/game/SinceFinish";
import { GameClock } from "@/components/game/GameClock";
import { useNow } from "@/lib/useNow";
import { useWakeLockWhileChanging } from "@/lib/useWakeLock";
import { useSeenFinished } from "@/lib/game/storage";
import { FAST_POLL_MS, IDLE_POLL_MS, usePoll } from "@/lib/live/usePoll";
import type { LiveGame } from "@/lib/server/league";
import { AchievementToasts } from "@/components/achievements/AchievementToasts";
import { GameAchievements } from "@/components/achievements/GameAchievements";
import { useGameAchievements, useGameRecords } from "@/components/achievements/useAchievements";
import { AchCount } from "@/components/achievements/AchBadge";
import { removeLive } from "@/lib/live/publish";
import { isCollecting, lobbyStatus } from "@/lib/live/lobby";
import { LobbyPlayers } from "./LobbyPlayers";
import { SeriesList } from "./SeriesList";
import { answerGame, GameInviteCard } from "./GameInvite";
import { FormError } from "@/components/ui/Field";
import type { ApiError } from "@/lib/api";
import { Snowfall } from "@/components/ui/Snowfall";

const MEDALS = ["🥇", "🥈", "🥉"];
/** Trwająca gra: szybko; zakończona już się nie zmieni. */
const pollEvery = (data: { game: LiveGame } | null) => (data?.game.finished ? IDLE_POLL_MS : FAST_POLL_MS);

/** Podgląd gry na żywo dla graczy, którzy nie wpisują punktów. */
export function LiveView({ id }: { id: string }) {
  const { state } = useLeague();
  const me = state.status === "ready" ? state.data.me : null;
  const poll = usePoll<{ game: LiveGame }>(me ? `/api/live/${encodeURIComponent(id)}` : null, pollEvery);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <LoadError {...state} />;
  if (!me) return <Gone text="Ten telefon nie należy do żadnej ligi." />;
  if (poll.status === "loading") return <Loading />;
  if (poll.status === "error") {
    if (poll.error.status === 404) return <Gone text="Ta gra już się nie toczy." />;
    return <p className="mt-6 text-center text-muted">Brak połączenia. Próbuję ponownie…</p>;
  }

  const game = poll.data.game;
  if (!game.finished && isCollecting(game.lobby, game.state.players.map((p) => p.id), game.state.turns.length))
    return <Collecting game={game} myId={me.member.id} />;
  return game.finished ? (
    <Finished game={game} myId={me.member.id} />
  ) : (
    <Playing game={game} myId={me.member.id} />
  );
}

function Gone({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-muted">{text}</p>
      <ButtonLink href="/" className="max-w-xs">
        Wróć na start
      </ButtonLink>
    </div>
  );
}

/**
 * Znak gracza na belce „Rzuca…”: jego ikonka albo kropka w jego kolorze na
 * jasnym kółku (tło belki ma kolor gracza, więc sama kropka by znikła).
 */
function BannerMark({ color, icon }: { color: string; icon: string | null }) {
  return (
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/90 shadow">
      {icon ? (
        <span className="text-2xl leading-none">{icon}</span>
      ) : (
        <span className="size-4 rounded-full" style={{ backgroundColor: color }} />
      )}
    </span>
  );
}

const ODDS_RULE = "Kurs pokazuje szansę na wygraną, policzoną z wcześniejszych serii i tego, ile komu zostało. 2,00 to 50%, a 4,00 to 25%. Im niższy kurs, tym większa szansa. Strzałka mówi, czy kurs po ostatniej serii wzrósł, czy spadł.";

/** Kurs na wygraną w ramce, jak w ofercie bukmachera, ze strzałką po zmianie. */
function OddsTag({ odds, change }: PlayerOdds) {
  return (
    <span className="flex min-w-[4.75rem] items-center justify-center gap-1 rounded-lg bg-cream px-2 py-1 font-bold text-board tabular-nums">
      <span className="sr-only">kurs</span>
      {formatOdds(odds)}
      {change !== 0 && (
        <span className="text-[0.65rem]" aria-label={change > 0 ? "wzrósł" : "spadł"}>
          {change > 0 ? "▲" : "▼"}
        </span>
      )}
    </span>
  );
}

function Playing({ game, myId }: { game: LiveGame; myId: string }) {
  const { state } = game;
  const player = currentPlayer(state);
  const mine = player?.id === myId;
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const elim = isElimination(state) ? eliminationOf(state) : null;
  const sniper = isSniper(state) ? sniperOf(state) : null;
  const down = countsDown(state.mode);
  const turkish = isTurkish(state) ? turkishOf(state) : null;
  const team = player && teamOf(state, player.id);
  const hint = player && down ? checkout(remainingFor(state, player.id)) : null;
  const now = useNow(finishOrder(state).length > 0);
  const earned = useGameAchievements(state);
  const records = useGameRecords(state);
  const memberName = useMemberName();
  const [rules, setRules] = useState(false);
  const odds = useOdds(state);
  const about = gameRules(state);
  // Podgląd trwającej gry nie gasi ekranu (puszcza po 10 min bez rzutu).
  useWakeLockWhileChanging(game.updatedAt);

  return (
    <div className="flex flex-col gap-4">
      <Snowfall />
      <section
        aria-live="polite"
        className="relative rounded-3xl px-4 py-4 text-center text-white"
        style={player ? accentBackground(team?.color ?? colorOf(player.id)) : undefined}
      >
        <button
          type="button"
          onClick={() => setRules(true)}
          aria-label="Zasady tej gry"
          className="absolute top-1.5 right-1.5 flex size-11 items-center justify-center active:opacity-70"
        >
          <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-white/20 font-serif font-bold italic ring-1 ring-white/50">
            i
          </span>
        </button>
        <p className="flex items-center justify-center gap-2 px-8 text-lg">
          {player && <BannerMark color={colorOf(player.id)} icon={iconOf(player.id)} />}
          {mine ? (
            <strong className="text-2xl">Twoja kolej!</strong>
          ) : (
            <span className="min-w-0 truncate">
              Rzuca <strong>{player?.name}</strong>
            </span>
          )}
        </p>
        <GameClock start={gameStart(state)} className="mt-1 text-3xl leading-none" />
        {elim && player && <EliminationHeadline e={elim} id={player.id} />}
        {sniper && <SniperHeadline s={sniper} />}
        {turkish && player && <TurkishHeadline game={state} t={turkish} />}
        {down && (
          <p className="text-7xl leading-tight font-bold tabular-nums">
            {player ? remainingFor(state, player.id) : "–"}
          </p>
        )}
        {hint && (
          <p className="mx-auto mb-1 w-fit rounded-full bg-white/20 px-3 py-0.5 font-mono text-lg leading-snug font-bold">
            <span className="font-sans text-sm font-semibold opacity-90">🎯 kończ: </span>
            {formatCheckout(hint)}
          </p>
        )}
        {down && (
          <p className="text-sm uppercase tracking-wider opacity-90">
            {team ? `${team.name} · zostało` : `zostało · gra do ${state.settings.target}`}
          </p>
        )}
      </section>
      {rules && <RulesDialog {...about} rules={odds ? [...about.rules, ODDS_RULE] : about.rules} onClose={() => setRules(false)} />}

      {elim && <RoundNote text={roundNote(state, elim)} />}
      {sniper && <RoundNote text={sniperNote(state, sniper)} />}

      <ol aria-label="Wyniki" className="flex flex-col gap-1.5">
        {isTeamGame(state) && <TeamRows game={state} currentId={player?.id} now={now} />}
        {!state.teams && state.players.map((p) => {
          const active = p.id === player?.id;
          const place = placeOf(state, p.id);
          return (
            <li
              key={p.id}
              aria-current={active || undefined}
              className={`flex min-h-12 items-center gap-2 rounded-xl px-3 ${
                active ? "" : turkish && place ? "opacity-45 grayscale" : place ? "bg-surface/50 ring-1 ring-line/50" : "bg-surface ring-1 ring-line"
              }`}
              style={active ? activeRowStyle(colorOf(p.id)) : undefined}
            >
              {turkish && <NumberBadge n={turkish.numbers.get(p.id)!} mine={p.id === myId} out={!!place} />}
              <PlayerDot color={colorOf(p.id)} icon={iconOf(p.id)} big={active} />
              <span className="flex min-w-0 flex-1 flex-col py-1 leading-tight">
                <span className={`truncate text-lg font-medium ${place ? "text-muted" : ""} ${turkish && place ? "line-through decoration-2" : ""}`}>
                  {p.name}
                  {p.id === myId && <span className="font-normal text-muted"> (Ty)</span>}
                  <span className="ml-1.5 align-middle"><AchCount n={earned?.[p.id]?.length} /></span>
                </span>
                {place && !elim && <SinceFinish at={finishedAt(state, p.id)} now={now} />}
                {place && elim && <span className="truncate text-xs text-muted">runda {elim.outRound.get(p.id)}</span>}
                {!place && elim && ELIMINATION[elim.mode].lives > 1 && (
                  <span className="text-sm text-red">
                    <Lives left={elim.lives.get(p.id) ?? 0} of={ELIMINATION[elim.mode].lives} />
                  </span>
                )}
              </span>
              {odds?.has(p.id) && <OddsTag {...odds.get(p.id)!} />}
              {place ? (
                <span className="text-lg font-bold" aria-label={`${place}. miejsce`}>
                  {MEDALS[place - 1] ?? `${place}.`}
                </span>
              ) : elim ? (
                <RoundScore e={elim} id={p.id} />
              ) : turkish ? (
                <span className="text-lg font-bold tabular-nums whitespace-nowrap" aria-label={`Życia: ${turkish.lives.get(p.id)}`}>
                  <span className="text-red">♥</span> {turkish.lives.get(p.id)}
                </span>
              ) : (
                <span className={`font-mono text-xl font-bold tabular-nums ${odds ? "w-11 text-right" : ""}`}>{sniper ? sniper.scores.get(p.id) : remainingFor(state, p.id)}</span>
              )}
            </li>
          );
        })}
      </ol>

      {!turkish && <SeriesList state={state} myId={myId} colorOf={colorOf} iconOf={iconOf} />}

      <AchievementToasts
        earned={earned}
        records={records}
        nameOf={(id) => state.players.find((p) => p.id === id)?.name ?? ""}
        holderName={memberName}
        onlyFor={myId}
      />
      <p className="text-center text-sm text-muted">
        Punkty wpisuje {game.scorer.name ?? "inny telefon"}. Ekran odświeża się sam.
      </p>
      {state.turns.length === 0 && <CancelUnstarted id={game.id} />}
    </div>
  );
}

/**
 * Gra zbiera potwierdzenia: kto już gra, na kogo czekamy. Zaproszony gracz
 * odpowiada tutaj (to samo co w oknie zaproszenia).
 */
function Collecting({ game, myId }: { game: LiveGame; myId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { state, lobby } = game;
  const statusOf = (id: string) => lobbyStatus(lobby, id);
  const mine = state.players.some((p) => p.id === myId) ? statusOf(myId) : null;
  const host = state.players.find((p) => p.id === lobby?.by)?.name ?? game.scorer.name ?? "Ktoś";

  async function onAnswer(yes: boolean) {
    setBusy(true);
    setError(null);
    try {
      await answerGame(game.id, yes);
      if (!yes) router.push("/");
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Snowfall />
      {mine === "waiting" ? (
        <GameInviteCard
          invite={{ by: host, target: state.settings.target, mode: state.mode, players: state.players.map((p) => p.name) }}
          busy={busy}
          error={error}
          onAnswer={onAnswer}
        />
      ) : (
        <section className="rounded-3xl bg-surface-2 px-4 py-4 text-center ring-1 ring-line">
          <p className="text-sm uppercase tracking-wider text-muted">{gameTitle(state.mode, state.settings.target)}</p>
          <p className="mt-1 text-xl font-bold">
            {mine === "no" ? "Nie grasz w tej grze" : "Czekamy na pozostałych graczy"}
          </p>
          <p className="mt-1 text-sm text-muted">Zaprasza {host}. Gra ruszy, gdy wszyscy potwierdzą.</p>
          <FormError message={error} />
        </section>
      )}
      <LobbyPlayers players={state.players} statusOf={statusOf} myId={myId} />
      <CancelUnstarted id={game.id} />
    </div>
  );
}

/**
 * Gra jeszcze bez żadnej serii może wisieć jako „Trwa gra”, gdy telefon liczący
 * odłożono albo zgubił zasięg. Wtedy każdy z ligi może ją anulować – nic nie przepada.
 */
function CancelUnstarted({ id }: { id: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <button
        type="button"
        onClick={() => setConfirm(true)}
        className="w-full rounded-xl border border-dashed border-line py-2 text-sm font-semibold text-muted active:bg-surface-2"
      >
        ✕ Anuluj grę
      </button>
    );
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
      <p className="text-lg font-semibold">Anulować grę?</p>
      <p className="text-muted">Nikt jeszcze nie rzucał. Gra zniknie u wszystkich.</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setConfirm(false)}
          className="min-h-14 rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line"
        >
          Nie
        </button>
        <button
          type="button"
          onClick={() => {
            removeLive(id);
            router.push("/");
          }}
          className="min-h-14 rounded-2xl bg-red text-lg font-semibold text-white"
        >
          Anuluj grę
        </button>
      </div>
    </div>
  );
}

function Finished({ game, myId }: { game: LiveGame; myId: string }) {
  const router = useRouter();
  const { refresh } = useLeague();
  const [, markSeen] = useSeenFinished();
  const won = placeOf(game.state, myId) === 1;
  const winner = winnerName(game.state);
  const { tournament } = game.state;

  useEffect(() => {
    refresh(); // ranking na starcie już z tą grą
  }, [refresh]);

  return (
    <div className="flex flex-1 flex-col">
      <Snowfall />
      <section className="flex flex-col items-center pt-2 text-center">
        <p className="text-6xl">🏆</p>
        <h2 className="mt-3 text-3xl font-bold">
          {game.state.teams ? (won ? "Wygrywacie!" : `Wygrywa: ${winner}`) : won ? "Wygrywasz!" : `${winner} wygrywa!`}
        </h2>
        <p className="mt-1 text-muted">
          {gameTitle(game.state.mode, game.state.settings.target)}
          {gameDuration(game.state) !== null && ` · ⏱ ${formatDuration(gameDuration(game.state)!)}`} · klasyfikacja końcowa
        </p>
      </section>
      <div className="mt-6 flex flex-col gap-4">
        <FinalStandings game={game.state} myId={myId} />
        <GameStats game={game.state} />
        <GameAchievements game={game.state} myId={myId} />
      </div>
      <div className="mt-auto pt-6">
        <Button
          onClick={() => {
            markSeen(game.id);
            router.push(tournament ? `/turniej/${encodeURIComponent(tournament.id)}` : "/");
          }}
        >
          {tournament ? "🏆 Zobacz turniej" : "Wróć do rankingu"}
        </Button>
      </div>
    </div>
  );
}
