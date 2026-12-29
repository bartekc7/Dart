"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AddMemberForm } from "@/components/league/AddMemberForm";
import { AppHeader } from "@/components/ui/AppHeader";
import { endingSeason, SEASON_LOCKED } from "@/lib/game/gala";
import { Button, ButtonLink } from "@/components/ui/Button";
import { DuelIcon } from "@/components/ui/DuelIcon";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { FormError } from "@/components/ui/Field";
import { useLeague, useOrderMode, useOrderRows, usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { createGame, createModeGame, createTeamGame, DEFAULT_TARGET, enoughPlayers, MIN_PLAYERS, newId } from "@/lib/game/engine";
import { gameTitle, MODES, SNIPER_SERIES, type GameMode } from "@/lib/game/modes";
import { drawTeams, MIN_TEAM_PLAYERS, parseTeams, TEAM_TARGETS, teamSplits } from "@/lib/game/teams";
import { api, type ApiError } from "@/lib/api";
import { TOURNAMENT_TARGETS } from "@/lib/game/bracket";
import { roundRobinMatches } from "@/lib/game/roundRobin";
import { TOURNAMENT_KINDS, type TournamentKind } from "@/lib/game/tournament";
import { TURKISH_MAX_PLAYERS } from "@/lib/game/turkish";
import { orderPlayers, type OrderMode } from "@/lib/game/order";
import { useLastPlayerIds } from "@/lib/game/storage";
import type { GameState, Player } from "@/lib/game/types";
import type { Member } from "@/lib/server/league";
import { ChoiceRow } from "./ChoiceRow";
import { TeamPicker } from "./TeamPicker";

/** „classic” = zwykła gra do równego, „tournament” = turniej (osobny ekran, tu tylko skład i cel). */
type Kind = Exclude<GameMode, "match"> | "classic" | "tournament";

const KINDS: { id: Kind; name: string }[] = [
  { id: "classic", name: "Ligowa" },
  { id: "killer", name: MODES.killer.name },
  { id: "survival", name: MODES.survival.name },
  { id: "sniper", name: MODES.sniper.name },
  { id: "teams", name: MODES.teams.name },
  { id: "turkish", name: MODES.turkish.name },
  { id: "tournament", name: "🏆 Turniej" },
];

const TARGETS = [101, 201, 301, 501];

const ORDER_LABEL: Record<OrderMode, string> = {
  manual: "",
  ranking: "jak w F1",
  reverse: "od najsłabszych",
};

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function SetupView({
  members,
  inactive = [],
  myId,
  onStart,
}: {
  members: Member[];
  /** Nieaktywni gracze: widoczni wyszarzeni, nie do wybrania. */
  inactive?: Member[];
  myId: string;
  onStart: (g: GameState) => void;
}) {
  const [lastIds, setLastIds] = useLastPlayerIds();
  const [edited, setEdited] = useState<string[] | null>(null);
  const byId = new Map(members.map((m) => [m.id, m]));
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const fallback = lastIds?.filter((id) => byId.has(id)) ?? [];
  const orderMode = useOrderMode();
  const orderRows = useOrderRows();
  // „Jak w F1” / „Od najsłabszych”: kolejność zawsze wynika z rankingu, bez strzałek i losowania.
  const byRanking = orderMode !== "manual";
  const ids = orderPlayers((edited ?? (fallback.length ? fallback : [myId])).filter((id) => byId.has(id)), orderRows, orderMode);
  const setIds = (n: string[]) => setEdited(n);
  const players = ids.map((id) => byId.get(id)!);
  const others = members.filter((m) => !ids.includes(m.id));
  const [adding, setAdding] = useState(false);

  const [kind, setKind] = useState<Kind>("classic");
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [series, setSeries] = useState(SNIPER_SERIES[0]);
  const [teamTarget, setTeamTarget] = useState(TEAM_TARGETS[1]);
  // Wojna drużyn: składy wynikają z graczy, podziału i ziarna losowania; nazwy zmienione ręcznie trzymamy po kolorze.
  const [drawSeed, setDrawSeed] = useState(newId);
  const [split, setSplit] = useState<number | null>(null);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const splits = teamSplits(players.length);
  const teams = splits.length
    ? drawTeams(ids, split && splits.includes(split) ? split : splits[0], drawSeed).map((t) => ({ ...t, name: teamNames[t.color] ?? t.name }))
    : [];
  const teamGame = kind === "teams";
  const tournament = kind === "tournament";
  // Pary losuje aplikacja, więc kolejność na liście nic nie znaczy.
  const turkish = kind === "turkish";
  const unordered = teamGame || tournament || turkish;
  const tooMany = turkish && players.length > TURKISH_MAX_PLAYERS;
  const [cupKind, setCupKind] = useState<TournamentKind>("bracket");
  const cupMax = TOURNAMENT_KINDS[cupKind].maxPlayers;
  const [cupTarget, setCupTarget] = useState(TOURNAMENT_TARGETS[0]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { state: league, refresh } = useLeague();
  const openCup = league.status === "ready" ? league.data.tournament : null;
  const [customOpen, setCustomOpen] = useState(false);

  // Po rozstrzygnięciu sezonu nie zaczyna się gry do rankingu; turnieje i tryby działają.
  const locked = kind === "classic" && endingSeason(new Date()) !== null;

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    setIds(next);
  }

  const missing = Math.max(0, (teamGame ? MIN_TEAM_PLAYERS : MIN_PLAYERS) - players.length);
  const unevenTeams = teamGame && missing === 0 && !teams.length;
  // W lidze za mało aktywnych graczy, żeby w ogóle zacząć grę.
  const leagueTooSmall = members.length < MIN_PLAYERS;

  function newGame(list: Player[]): GameState {
    if (kind === "classic" || kind === "tournament") return createGame(list, target);
    if (kind !== "teams") return createModeGame(list, kind, series);
    // Pusta nazwa wraca do nazwy od koloru.
    return createTeamGame(list, parseTeams(teams), teamTarget);
  }

  async function createCup() {
    setCreating(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>("/api/tournaments", { body: { kind: cupKind, players: ids, target: cupTarget } });
      void refresh();
      router.push(`/turniej/${encodeURIComponent(id)}`);
    } catch (e) {
      setError((e as ApiError).message);
    }
    setCreating(false);
  }

  function start() {
    if (locked || !enoughPlayers(players.length) || missing > 0 || unevenTeams || tooMany) return;
    // Skład turnieju nie zastępuje podpowiedzi do zwykłej gry.
    if (tournament) return void createCup();
    setLastIds(ids);
    // Gra rusza dopiero, gdy wybrani gracze potwierdzą udział na swoich telefonach.
    const list = players.map((m) => ({ id: m.id, name: m.name }));
    // Turkish Tournament: kolejność rzucania zawsze losowa.
    onStart({ ...newGame(turkish ? shuffle(list) : list), waiting: true });
  }

  const validTarget = kind !== "classic" || (Number.isInteger(target) && target > 0 && target <= 9999);

  return (
    <main className="flex flex-1 flex-col gap-6">
      <AppHeader title="Nowa gra" backHref="/" />

      <section aria-label="Rodzaj gry">
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              aria-pressed={kind === k.id}
              className="min-h-12 rounded-2xl bg-surface-2 px-1 font-bold ring-1 ring-line first:col-span-2 aria-pressed:bg-cream aria-pressed:text-board"
            >
              {k.name}
            </button>
          ))}
          {/* 1 na 1 ma własny ekran (rywal, bilans, rekordy), więc to przejście, a nie wybór. */}
          <Link href="/1na1" className="flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-surface-2 px-1 font-bold ring-1 ring-line active:bg-line">
            <DuelIcon /> 1 na 1 ›
          </Link>
        </div>
        {tournament && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(Object.keys(TOURNAMENT_KINDS) as TournamentKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCupKind(k)}
                aria-pressed={cupKind === k}
                className="min-h-12 rounded-2xl bg-surface-2 px-1 font-bold ring-1 ring-line aria-pressed:bg-cream aria-pressed:text-board"
              >
                {TOURNAMENT_KINDS[k].name}
              </button>
            ))}
          </div>
        )}
        {kind !== "classic" && <p className="mt-2 text-sm text-muted">{kind === "tournament" ? TOURNAMENT_KINDS[cupKind].rules : MODES[kind].rules} Nie liczy się do rankingu.</p>}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
          {unordered ? "Gracze" : "Kolejność rzucania"} {players.length > 0 && `(${players.length})`}
          {byRanking && !unordered && <span className="normal-case tracking-normal"> · {ORDER_LABEL[orderMode]}</span>}
        </h2>

        {players.length > 0 ? (
          <ol className="flex flex-col gap-2">
            {players.map(({ id, name }, i) => (
              <li
                key={id}
                className="flex items-center gap-2 rounded-2xl bg-surface py-2 pr-2 pl-4 ring-1 ring-line"
              >
                {!unordered && <span className="w-6 text-center font-mono text-muted">{i + 1}.</span>}
                <PlayerDot color={colorOf(id)} icon={iconOf(id)} />
                <span className="flex-1 truncate text-lg font-medium">{name}</span>
                {!byRanking && !unordered && (
                  <>
                    <IconButton label={`Przesuń ${name} wyżej`} onClick={() => move(i, -1)} disabled={i === 0}>
                      ↑
                    </IconButton>
                    <IconButton
                      label={`Przesuń ${name} niżej`}
                      onClick={() => move(i, 1)}
                      disabled={i === players.length - 1}
                    >
                      ↓
                    </IconButton>
                  </>
                )}
                <IconButton label={`Usuń ${name} z gry`} onClick={() => setIds(ids.filter((_, k) => k !== i))}>
                  ✕
                </IconButton>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">
            {unordered ? `Dotknij graczy poniżej – ${turkish ? "kolejność i numery" : tournament ? "pary" : "drużyny"} wylosuje aplikacja.` : byRanking ? "Dotknij graczy poniżej – kolejność ustawi się wg rankingu." : "Dotknij graczy poniżej w kolejności rzucania."}
          </p>
        )}

        {missing > 0 && !teamGame && (players.length > 0 || leagueTooSmall) && <TooFewPlayers selected={players.length} leagueSize={members.length} leagueTooSmall={leagueTooSmall} />}

        {players.length > 1 && !byRanking && !unordered && (
          <button
            type="button"
            onClick={() => setIds(shuffle(ids))}
            className="mt-3 w-full rounded-2xl py-3 font-semibold text-cream ring-1 ring-line active:bg-surface-2"
          >
            🎲 Losuj kolejność
          </button>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
          Dodaj do gry
        </h2>
        <div className="flex flex-wrap gap-2">
          {others.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setIds([...ids, m.id])}
              className="flex min-h-12 items-center gap-2 rounded-full bg-surface-2 px-4 text-lg font-medium ring-1 ring-line active:bg-line"
            >
              <span aria-hidden>+</span>
              <PlayerDot color={colorOf(m.id)} icon={iconOf(m.id)} />
              {m.name}
            </button>
          ))}
          {inactive.map((m) => (
            <span
              key={m.id}
              aria-disabled
              title="Nieaktywny gracz – nie można go wybrać do gry"
              className="flex min-h-12 items-center rounded-full border border-dashed border-line px-4 text-lg text-muted opacity-60"
            >
              <span className="line-through decoration-1">{m.name}</span>
              <span className="ml-1.5 text-xs no-underline">nieaktywny</span>
            </span>
          ))}
          {!adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="min-h-12 rounded-full px-4 font-semibold text-cream border border-dashed border-line active:bg-surface-2"
            >
              + Nowy gracz
            </button>
          )}
        </div>
        {adding && (
          <div className="mt-3">
            <AddMemberForm
              onAdded={(m) => {
                setIds([...ids, m.id]);
                setAdding(false);
              }}
            />
            <p className="mt-1 text-sm text-muted">Nowy gracz zostanie dodany do ligi.</p>
          </div>
        )}
      </section>

      {kind === "classic" && <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
          Gramy do
        </h2>
        <ChoiceRow
          options={TARGETS}
          value={customOpen ? null : target}
          onPick={(t) => {
            setTarget(t);
            setCustomOpen(false);
          }}
        />
        {customOpen ? (
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={9999}
            autoFocus
            value={Number.isNaN(target) ? "" : target}
            onChange={(e) => setTarget(e.target.valueAsNumber)}
            aria-label="Własny cel"
            className="mt-2 min-h-14 w-full rounded-2xl bg-surface-2 px-4 text-center text-xl font-bold ring-2 ring-cream outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setCustomOpen(true)}
            className="mt-2 w-full py-2 text-muted underline-offset-4 hover:underline"
          >
            Inna liczba…
          </button>
        )}
      </section>}

      {kind === "sniper" && <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
          Liczba serii
        </h2>
        <ChoiceRow options={SNIPER_SERIES} value={series} onPick={setSeries} />
      </section>}

      {teamGame && teams.length > 0 && (
        <TeamPicker
          teams={teams}
          players={players}
          splits={splits}
          onSplit={setSplit}
          onRename={(color, name) => setTeamNames({ ...teamNames, [color]: name })}
          onRedraw={() => setDrawSeed(newId())}
        />
      )}

      {tournament && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Mecze do</h2>
          <ChoiceRow options={TOURNAMENT_TARGETS} value={cupTarget} onPick={setCupTarget} />
          {missing === 0 && (
            <p className="mt-2 text-center text-sm text-muted">Meczów w turnieju: {cupKind === "bracket" ? players.length - 1 : roundRobinMatches(players.length)}</p>
          )}
        </section>
      )}

      {teamGame && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Gramy do</h2>
          <ChoiceRow options={TEAM_TARGETS} value={teamTarget} onPick={setTeamTarget} />
        </section>
      )}

      <div className="sticky bottom-0 mt-auto bg-board pt-2 pb-[env(safe-area-inset-bottom)]">
        <FormError message={error} />
        {locked && <p className="mb-2 text-center font-semibold text-balance">🔒 {SEASON_LOCKED}</p>}
        {tournament && openCup ? (
          <ButtonLink href={`/turniej/${encodeURIComponent(openCup.id)}`}>Trwa już turniej, zobacz ›</ButtonLink>
        ) : (
          <Button onClick={start} disabled={locked || missing > 0 || unevenTeams || tooMany || !validTarget || creating || (tournament && players.length > cupMax)}>
            {locked ? "Start od jutra" : missing > 0 ? `Wybierz jeszcze ${missingLabel(missing)}` : tooMany ? `Najwyżej ${TURKISH_MAX_PLAYERS} osób` : unevenTeams ? "Potrzebna parzysta liczba graczy" : kind === "classic" ? `Start – do ${validTarget ? target : "…"}` : kind === "tournament" ? players.length > cupMax ? `Najwyżej ${cupMax} osób` : "Załóż turniej" : `Start – ${gameTitle(kind, teamGame ? teamTarget : series)}`}
          </Button>
        )}
      </div>
    </main>
  );
}

/** „1 gracza”, „2 graczy”, „3 graczy”. */
function missingLabel(n: number): string {
  return `${n} ${n === 1 ? "gracza" : "graczy"}`;
}

/**
 * Za mało graczy do gry ligowej: krótko dlaczego i dokąd iść zamiast tego
 * (solo → trening, we dwóch → 1 na 1).
 */
function TooFewPlayers({
  selected,
  leagueSize,
  leagueTooSmall,
}: {
  selected: number;
  leagueSize: number;
  leagueTooSmall: boolean;
}) {
  return (
    <div role="status" className="mt-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <p className="font-semibold">Gra ligowa jest od {MIN_PLAYERS} graczy.</p>
      <p className="mt-1 text-sm text-muted">
        {leagueTooSmall
          ? `W lidze ${leagueSize === 1 ? "jesteś tylko Ty" : `są ${leagueSize} osoby`}. Dodaj kogoś przyciskiem „+ Nowy gracz” poniżej.`
          : `Dodaj do gry jeszcze ${missingLabel(MIN_PLAYERS - selected)}.`}{" "}
        Sam zagraj trening, a we dwóch – 1 na 1.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <ButtonLink href="/trening" variant="secondary" className="min-h-12 px-2 text-base">
          🎯 Trening
        </ButtonLink>
        <ButtonLink href="/1na1" variant="secondary" className="min-h-12 px-2 text-base">
          <DuelIcon /> 1 na 1
        </ButtonLink>
      </div>
    </div>
  );
}

function IconButton({
  label,
  children,
  ...props
}: { label: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex size-11 items-center justify-center rounded-xl bg-surface-2 text-lg text-ink disabled:opacity-25"
      {...props}
    >
      {children}
    </button>
  );
}
