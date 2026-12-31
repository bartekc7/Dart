"use client";

import { useEffect, useState } from "react";
import { SeasonWrapCards } from "./SeasonWrapCards";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api } from "@/lib/api";
import { playerColor } from "@/lib/colors";
import { galaSeason } from "@/lib/game/gala";
import type { Gala, GalaPlayer } from "@/lib/server/gala";

const SEEN_KEY = "dart:galaSeen";

/**
 * Niespodzianka na koniec sezonu: podium i żartobliwe nagrody na cały ekran,
 * raz na telefon. Tylko na ekranie startowym, żeby nie przerwać gry.
 */
export function SeasonGala({ leagueId }: { leagueId: string }) {
  const [gala, setGala] = useState<Gala | null>(null);

  useEffect(() => {
    let alive = true;
    let busy = false;
    // Także po powrocie do aplikacji i dla otwartej o 16:00.
    const check = async () => {
      const season = galaSeason(new Date());
      if (!season || busy || document.hidden || localStorage.getItem(SEEN_KEY) === `${leagueId}:${season}`) return;
      busy = true;
      try {
        const r = await api<{ gala: Gala | null }>("/api/league/gala");
        if (alive && r.gala) setGala(r.gala);
      } catch {
        // Bez zasięgu: spróbujemy za chwilę.
      } finally {
        busy = false;
      }
    };
    void check();
    const timer = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [leagueId]);

  if (!gala) return null;
  return <GalaShow gala={gala} leagueId={leagueId} onClose={() => setGala(null)} />;
}

/** „🍾 Gala” na ekranie „Sezony”: to samo jeszcze raz. */
export function GalaReplay({ leagueId, season }: { leagueId: string; season: string }) {
  const [gala, setGala] = useState<Gala | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ gala: Gala | null }>(`/api/league/gala?season=${season}`);
      if (r.gala) setGala(r.gala);
      else setError("Gala tego sezonu nie jest dostępna.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        disabled={busy}
        className="-mt-2 self-center rounded-full bg-cream px-5 py-2 font-bold text-board active:opacity-70 disabled:opacity-50"
      >
        🍾 Gala
      </button>
      {error && <p className="-mt-4 text-center text-sm text-red">{error}</p>}
      {gala && <GalaShow gala={gala} leagueId={leagueId} onClose={() => setGala(null)} />}
    </>
  );
}

function GalaShow({ gala, leagueId, onClose }: { gala: Gala; leagueId: string; onClose: () => void }) {
  const [awards, setAwards] = useState(false);
  const [wrap, setWrap] = useState(false);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  const close = () => {
    // Obejrzana = nie wyskoczy już sama. Stare sezony nie ruszają tego znacznika.
    if (gala.season === galaSeason(new Date())) localStorage.setItem(SEEN_KEY, `${leagueId}:${gala.season}`);
    onClose();
  };

  // Po gali: karty o oglądającym. `mine` brakuje, gdy w sezonie nie grał.
  const more = gala.mine ? () => setWrap(true) : close;
  const last = awards || !gala.awards.length;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="gala-title" className="gala fixed inset-0 z-[60] overflow-y-auto bg-board">
      {!awards && !wrap && <Confetti />}
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[calc(max(1rem,env(safe-area-inset-top))+1rem)] pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
        {wrap && gala.mine ? (
          <SeasonWrapCards wrap={gala.mine} label={gala.label} onDone={close} />
        ) : (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">{awards ? "Nie samym podium żyje człowiek" : "Gala końca sezonu"}</p>
            <h2 id="gala-title" className="mt-1 break-words text-3xl font-bold tracking-tight short:text-2xl">
              {awards ? "Nagrody specjalne" : gala.label}
            </h2>
            {awards ? <Awards gala={gala} /> : <Podium gala={gala} />}
            <button
              key={String(awards)}
              type="button"
              onClick={() => (last ? more() : setAwards(true))}
              className="sticky bottom-3 mt-4 flex min-h-14 w-full shrink-0 items-center justify-center rounded-2xl bg-red text-lg font-semibold text-white shadow-lg shadow-red/20 active:scale-[0.98]"
            >
              {!last ? "Nagrody specjalne ›" : gala.mine ? "Twój sezon w liczbach ›" : "Do nowego sezonu! 🥂"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const STEPS = [
  { place: 2, height: "h-28 short:h-16", color: "bg-[#c9ced3]", delay: "1.4s" },
  { place: 1, height: "h-40 short:h-24", color: "bg-[#f2c14e]", delay: "2.6s" },
  { place: 3, height: "h-20 short:h-12", color: "bg-[#d18b5a]", delay: "0.3s" },
];

function Podium({ gala }: { gala: Gala }) {
  return (
    <div className="flex flex-1 flex-col justify-center">
      <p aria-hidden className="gala-pop mt-4 text-6xl short:mt-1 short:text-4xl tiny:hidden" style={{ animationDelay: "3.2s" }}>
        🍾🥂🎆
      </p>
      <ol className="mt-6 flex items-end short:mt-2 justify-center gap-2">
        {STEPS.map((step) => {
          const players = gala.podium.filter((p) => p.place === step.place);
          return (
            <li key={step.place} className="gala-pop flex min-w-0 flex-1 flex-col items-center" style={{ animationDelay: step.delay }}>
              {step.place === 1 && (
                <span aria-hidden className="-mb-1 text-4xl">
                  👑
                </span>
              )}
              {players.map((p) => (
                <div key={p.id} className="mb-2 flex w-full flex-col items-center">
                  <Avatar player={p} big={step.place === 1 && players.length === 1} />
                  <p className="mt-1 w-full break-words font-bold leading-tight">{p.name}</p>
                  <p className="text-xs text-muted">
                    śr. {p.avgPlace.toFixed(1).replace(".", ",")} · {p.wins} 🏆
                  </p>
                </div>
              ))}
              <div className={`flex w-full justify-center rounded-t-2xl pt-2 text-5xl font-extrabold text-[#0f1412] short:pt-1 short:text-3xl ${step.height} ${step.color}`}>
                {players.length > 0 && step.place}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Awards({ gala }: { gala: Gala }) {
  return (
    <ul className="mt-5 flex flex-1 flex-col justify-center gap-2.5 text-left short:mt-2 short:gap-1.5">
      {gala.awards.map((a, i) => (
        <li key={a.title} className="gala-pop flex items-center gap-3 rounded-2xl bg-surface p-3 ring-1 ring-line short:py-1.5" style={{ animationDelay: `${0.2 + i * 0.5}s` }}>
          <span aria-hidden className="w-11 shrink-0 text-center text-3xl">
            {a.icon}
          </span>
          <div className="min-w-0">
            <p className="font-semibold leading-snug">{a.title}</p>
            <p className="flex items-center gap-1 text-sm font-bold">
              <PlayerDot color={playerColor(a.player.color)} icon={a.player.icon} />
              <span className="truncate">{a.player.name}</span>
            </p>
            <p className="text-sm leading-snug text-muted short:text-xs">{a.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Duży znak gracza: ikonka albo inicjał w jego kolorze. */
function Avatar({ player, big }: { player: GalaPlayer; big: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex items-center justify-center rounded-full bg-surface-2 ring-2 ${big ? "size-20 text-5xl short:size-16 short:text-4xl" : "size-16 text-4xl short:size-12 short:text-2xl"}`}
      style={{ ["--tw-ring-color" as string]: player.icon ? "var(--c-line)" : playerColor(player.color) }}
    >
      {player.icon ?? (
        <span className="font-bold" style={{ color: playerColor(player.color) }}>
          {player.name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

const CONFETTI = ["#f2c14e", "#e23b3b", "#1f9d55", "#4aa3ff", "#f2e3b6"];

function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {Array.from({ length: 44 }, (_, i) => (
        <i
          key={i}
          className="gala-confetti"
          style={{ left: `${(i * 37) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${3 + (i % 11) * 0.35}s`, animationDuration: `${3.5 + (i % 5) * 0.6}s` }}
        />
      ))}
    </div>
  );
}
