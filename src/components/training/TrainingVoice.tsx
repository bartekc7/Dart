"use client";

import { DARTS_PER_TURN, fieldValue } from "@/lib/game/engine";
import { dartWords, firstMatch, numberWords, parseAim, parseCheckoutResult, parseClock, parseDarts } from "@/lib/game/voice";
import { addAim, addCheckout, addClock, addFree, AIM_DARTS, CLOCK_LAST, clockField, type AimHit, type TrainingState } from "@/lib/training";
import { dartChip, VoiceBar, type Understood, type VoiceChoice } from "@/components/game/VoiceEntry";

const AIM_WORDS: Record<AimHit, string> = { S: "pojedyncza", D: "podwójna", T: "potrójna", "0": "pudło" };

/**
 * Głos w treningach (gdy włączony w Opcjach): Swobodny – rzutki jak w grze,
 * Celowanie – „potrójna, pudło, pojedyncza” albo pola, Dookoła tarczy –
 * „trafiona / pudło” albo pola, Kończenie – „udało się / nie”.
 * Zapis po potwierdzeniu, jak w grze. „⌨️ Ręcznie” – do końca treningu bez głosu.
 */
export function TrainingVoice({ id, s, onChange }: { id: string; s: TrainingState; onChange: (s: TrainingState) => void }) {
  const count = s.mode === "checkout" ? s.results.length : s.darts.length;
  return (
    <VoiceBar
      key={count}
      offKey={id}
      who=""
      example={EXAMPLES[s.mode]}
      understand={(alts) => understand(s, onChange, alts)}
    />
  );
}

const EXAMPLES: Record<TrainingState["mode"], string> = {
  free: "„dwa, tripple osiem, double dziewiętnaście”",
  aim: "„potrójna, pudło, pojedyncza”",
  clock: "„trafiona, pudło, trafiona”",
  checkout: "„udało się” albo „nie”",
};

function understand(s: TrainingState, onChange: (s: TrainingState) => void, alts: string[]): Understood {
  if (s.mode === "free") {
    const open = s.darts.length % DARTS_PER_TURN;
    const m = firstMatch(alts, (t) => parseDarts(t, DARTS_PER_TURN - open));
    const choices = m.results.map((r): VoiceChoice => {
      const fields = r.darts.map((d) => d.field);
      const total = s.darts.slice(s.darts.length - open).reduce((a, f) => a + (fieldValue(f) ?? 0), 0) + r.darts.reduce((a, d) => a + d.value, 0);
      return {
        label: fields.join(" · "),
        right: `${r.darts.length} rz. · ${total}`,
        chips: r.darts.map((d) => dartChip(d.field, d.value)),
        summary: (
          <>
            {open > 0 && <span className="text-muted">z wpisanymi ręcznie · </span>}
            seria <b className="font-mono text-2xl">{total}</b>
          </>
        ),
        speak: `${fields.map(dartWords).join(", ")}. Razem ${numberWords(total)}.`,
        accept: () => onChange(fields.reduce<TrainingState>((st, f) => addFree(st, f), s)),
      };
    });
    return { heard: m.heard, choices };
  }
  if (s.mode === "aim") {
    const left = Math.min(DARTS_PER_TURN, AIM_DARTS - s.darts.length);
    const m = firstMatch(alts, (t) => parseAim(t, s.target, left));
    const bull = s.target === "25";
    const label = (h: AimHit) => (h === "0" ? "✕" : bull ? (h === "D" ? "Bull" : "25") : h === "S" ? s.target : `${h}${s.target}`);
    const choices = m.results.map(
      (hits): VoiceChoice => ({
        label: hits.map(label).join(" · "),
        chips: hits.map((h) => ({ big: label(h), small: h === "0" ? "pudło" : "trafiona" })),
        summary: (
          <>
            trafione <b className="font-mono text-2xl">{hits.filter((h) => h !== "0").length}</b> z {hits.length}
          </>
        ),
        speak: `${hits.map((h) => (bull && h !== "0" ? (h === "D" ? "bull" : "dwadzieścia pięć") : AIM_WORDS[h])).join(", ")}.`,
        accept: () => onChange(hits.reduce<TrainingState>((st, h) => addAim(st, h), s)),
      }),
    );
    return { heard: m.heard, choices };
  }
  if (s.mode === "clock") {
    const field = clockField(s.darts);
    let heard = alts[0] ?? "";
    let hits: boolean[] = [];
    for (const a of alts) {
      hits = parseClock(a, field, CLOCK_LAST, DARTS_PER_TURN);
      if (hits.length) {
        heard = a;
        break;
      }
    }
    // Nie dalej niż do końca (Bull).
    const upTo: boolean[] = [];
    let f = field;
    for (const h of hits) {
      if (f > CLOCK_LAST) break;
      upTo.push(h);
      if (h) f++;
    }
    let target = field;
    const chips = upTo.map((h) => {
      const name = target >= CLOCK_LAST ? "Bull" : String(target);
      if (h) target++;
      return { big: h ? `✓ ${name}` : "✕", small: h ? "trafiona" : "pudło" };
    });
    const choice: VoiceChoice = {
      label: chips.map((c) => c.big).join(" · "),
      chips,
      summary: <>następny cel: <b className="font-mono text-2xl">{target > CLOCK_LAST ? "koniec" : target === CLOCK_LAST ? "Bull" : target}</b></>,
      speak: `${upTo.map((h) => (h ? "trafiona" : "pudło")).join(", ")}.`,
      accept: () => onChange(upTo.reduce<TrainingState>((st, h) => addClock(st, h), s)),
    };
    return { heard, choices: upTo.length ? [choice] : [] };
  }
  const answer = alts.map(parseCheckoutResult).find((a) => a !== null) ?? null;
  const heard = alts.find((a) => parseCheckoutResult(a) !== null) ?? alts[0] ?? "";
  if (answer === null) return { heard, choices: [] };
  return {
    heard,
    choices: [
      {
        label: answer ? "Udało się" : "Nie",
        chips: [{ big: answer ? "✓" : "✗", small: answer ? "udało się" : "nie udało się" }],
        speak: answer ? "Udało się." : "Nie udało się.",
        accept: () => onChange(addCheckout(s, answer)),
      },
    ],
  };
}
