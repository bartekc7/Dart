"use client";

import { useState } from "react";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { playerColor } from "@/lib/colors";
import type { GalaPlayer, Wrap } from "@/lib/server/gala";
import { shareWrap } from "./shareWrap";

interface Card {
  icon: string;
  title: string;
  value: string;
  player?: GalaPlayer;
  text: string;
}

function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** Karty po jednej liczbie (bez form „rzuciłeś/rzuciłaś”, bo nie znamy płci). */
export function wrapCards(w: Wrap): Card[] {
  const cards: Card[] = [
    {
      icon: "🎯",
      title: "Przy tarczy",
      value: `${w.games} ${plural(w.games, "gra", "gry", "gier")}`,
      text: w.wins ? `W tym ${w.wins} ${plural(w.wins, "wygrana", "wygrane", "wygranych")}. Skromność można odłożyć.` : "Wygrane zostają na nowy sezon. Będzie z czego się cieszyć.",
    },
  ];
  if (w.bestSeries) cards.push({ icon: "🚀", title: "Najlepsza seria", value: String(w.bestSeries), text: "Ten moment warto opowiadać. Najlepiej kilka razy." });
  if (w.field)
    cards.push({ icon: "📍", title: "Ulubione pole", value: w.field.name, text: `${w.field.hits} ${plural(w.field.hits, "trafienie", "trafienia", "trafień")}. To już związek.` });
  cards.push({
    icon: "💥",
    title: "Serie „za dużo”",
    value: String(w.busts),
    text: w.busts ? "Kto nie ryzykuje, ten nie przestrzela." : "Ani razu. Chirurgiczna precyzja.",
  });
  if (w.nemesis)
    cards.push({
      icon: "😈",
      title: "Twoja zmora",
      value: w.nemesis.player.name,
      player: w.nemesis.player,
      text: `Przed Tobą w ${w.nemesis.times} z ${w.nemesis.shared} wspólnych gier. Czas na rewanż.`,
    });
  if (w.victim)
    cards.push({
      icon: "😎",
      title: "Ogląda Twoje plecy",
      value: w.victim.player.name,
      player: w.victim.player,
      text: `Za Tobą w ${w.victim.times} z ${w.victim.shared} wspólnych gier.`,
    });
  return cards;
}

/** „Twój sezon w liczbach”: po jednej karcie, na końcu podsumowanie do wysłania. */
export function SeasonWrapCards({ wrap, label, onDone }: { wrap: Wrap; label: string; onDone: () => void }) {
  const cards = wrapCards(wrap);
  const [i, setI] = useState(0);
  const [failed, setFailed] = useState(false);
  const card = cards[i];
  const button = "flex min-h-14 w-full shrink-0 items-center justify-center rounded-2xl text-lg font-semibold active:scale-[0.98]";

  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">Twój sezon w liczbach</p>
      <h2 id="gala-title" className="mt-1 break-words text-2xl font-bold tracking-tight">
        {label}
      </h2>
      {card ? (
        <div key={i} className="gala-pop my-4 flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl bg-surface p-6 ring-1 ring-line short:gap-1 short:p-3">
          <span aria-hidden className="text-7xl short:text-4xl">{card.icon}</span>
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">{card.title}</p>
          <p className="flex max-w-full items-center gap-2 text-5xl font-extrabold short:text-3xl">
            {card.player && <PlayerDot color={playerColor(card.player.color)} icon={card.player.icon} big />}
            <span className="min-w-0 break-words">{card.value}</span>
          </p>
          <p className="text-balance text-muted">{card.text}</p>
        </div>
      ) : (
        <div className="gala-pop my-4 flex flex-1 flex-col justify-center rounded-3xl bg-surface p-5 ring-1 ring-line short:p-3">
          <p className="flex items-center justify-center gap-2 text-2xl font-bold">
            <PlayerDot color={playerColor(wrap.player.color)} icon={wrap.player.icon} big />
            <span className="min-w-0 break-words">{wrap.player.name}</span>
          </p>
          <p className="mt-1 text-muted">
            {wrap.place}. miejsce z {wrap.of}
          </p>
          <ul className="mt-4 divide-y divide-line text-left short:mt-2 short:text-sm">
            {cards.map((c) => (
              <li key={c.title} className="flex justify-between gap-3 py-2 short:py-1">
                <span className="text-muted">
                  <span aria-hidden>{c.icon}</span> {c.title}
                </span>
                <span className="min-w-0 truncate font-bold">{c.value}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="sticky bottom-3 flex flex-col gap-2">
        {card ? (
          <button type="button" onClick={() => setI(i + 1)} className={`${button} bg-red text-white`}>
            Dalej ›
          </button>
        ) : (
          <>
            {failed && <p className="text-sm text-red">Nie udało się przygotować obrazka. Zrób zrzut ekranu.</p>}
            <button
              type="button"
              onClick={() => shareWrap(wrap, cards, label).catch(() => setFailed(true))}
              className={`${button} bg-cream text-board`}
            >
              📤 Wyślij na czat
            </button>
            <button type="button" onClick={onDone} className={`${button} bg-red text-white`}>
              Do nowego sezonu! 🥂
            </button>
          </>
        )}
      </div>
    </>
  );
}
