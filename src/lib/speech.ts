"use client";

/**
 * Czyta krótki komunikat po polsku (Web Speech API). Bez wsparcia albo bez
 * polskiego głosu przeglądarka po prostu nic nie powie – gra działa dalej.
 * `onEnd` (opcjonalnie) – po przeczytaniu, np. żeby dopiero wtedy włączyć
 * mikrofon i nie usłyszeć samego siebie. Wywoływane zawsze, także bez głosu.
 */
export function say(text: string, onEnd?: () => void) {
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    onEnd?.();
  };
  try {
    const synth = window.speechSynthesis;
    if (!synth) return end();
    synth.cancel(); // nowa seria przerywa poprzedni komunikat
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "pl-PL";
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("pl"));
    if (voice) u.voice = voice;
    u.rate = 1.05;
    if (onEnd) {
      u.onend = end;
      u.onerror = end;
      // iPhone nie zawsze zgłasza koniec – zapas wg długości tekstu.
      setTimeout(end, 1500 + text.length * 90);
    }
    synth.speak(u);
  } catch {
    end();
  }
}

/** Przerywa czytany komunikat. */
export function stopSaying() {
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}
