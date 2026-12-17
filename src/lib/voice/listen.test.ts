import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Udawany rozpoznawacz mowy: test sam decyduje, kiedy przychodzą zdarzenia. */
class Fake {
  static made = 0;
  static last: Fake;
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  running = false;
  starts = 0;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onstart: (() => void) | null = null;
  onaudiostart: (() => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onspeechend: (() => void) | null = null;
  constructor() {
    Fake.made++;
    Fake.last = this;
  }
  start() {
    if (this.running) throw new Error("InvalidStateError: already started");
    this.running = true;
    this.starts++;
  }
  stops = 0;
  aborts = 0;
  stop() {
    this.stops++;
  }
  abort() {
    this.aborts++;
  }
  // pomocnicze
  began() {
    this.onstart?.();
  }
  say(text: string) {
    const res = Object.assign([{ transcript: text }], { isFinal: true });
    this.onresult?.({ resultIndex: 0, results: [res] });
  }
  end() {
    this.running = false;
    this.onend?.();
  }
}

async function load(ua: string) {
  vi.resetModules();
  Fake.made = 0;
  vi.stubGlobal("window", { webkitSpeechRecognition: Fake });
  vi.stubGlobal("navigator", { userAgent: ua, platform: "iPhone", maxTouchPoints: 5 });
  return import("./listen");
}
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("listen", () => {
  it("używa jednego rozpoznawacza przy kolejnych próbach (Safari nie pyta za każdym razem)", async () => {
    const { listen } = await load(IPHONE);
    for (const word of ["osiem", "dwa", "bull"]) {
      const done = vi.fn();
      const h = listen({ continuous: true, onDone: done, onError: vi.fn() });
      Fake.last.began();
      Fake.last.say(word);
      h.stop();
      Fake.last.end();
      expect(done).toHaveBeenCalledWith([word]);
    }
    expect(Fake.made).toBe(1);
  });

  it("iPhone: nigdy nie przerywa rozpoznawania – wynik po ciszy (błąd iOS 321436)", async () => {
    const { listen } = await load(IPHONE);
    const done = vi.fn();
    const h = listen({ continuous: true, onDone: done, onError: vi.fn() });
    const r = Fake.last;
    expect(r.continuous).toBe(false);
    r.began();
    r.say("dwa tripple osiem double dziewiętnaście");
    h.stop();
    expect(r.stops).toBe(0);
    r.end(); // Safari kończy samo po ciszy
    expect(done).toHaveBeenCalledWith(["dwa tripple osiem double dziewiętnaście"]);
    // przerwanie tylko odłącza wynik, a nowe słuchanie przejmuje trwające
    const first = vi.fn();
    const h2 = listen({ continuous: false, onDone: first, onError: vi.fn() });
    r.began();
    h2.abort();
    const second = vi.fn();
    listen({ continuous: false, onDone: second, onError: vi.fn() });
    expect(r.aborts).toBe(0);
    expect(r.starts).toBe(2); // przejmuje trwające, nie startuje od nowa
    r.say("bull");
    r.end();
    expect(second).toHaveBeenCalledWith(["bull"]);
    expect(first).not.toHaveBeenCalled();
  });

  it("iPhone: zapowiedź przed słuchaniem, start chwilę po niej", async () => {
    const { listen } = await load(IPHONE);
    listen({ continuous: true, prime: "Słucham.", onDone: vi.fn(), onError: vi.fn() });
    expect(Fake.made).toBe(1);
    expect(Fake.last.starts).toBe(0);
    vi.advanceTimersByTime(450);
    expect(Fake.last.starts).toBe(1);
  });

  it("Android: tryb ciągły bez odcinków", async () => {
    const { listen } = await load(ANDROID);
    const h = listen({ continuous: true, onDone: vi.fn(), onError: vi.fn() });
    expect(Fake.last.continuous).toBe(true);
    h.abort();
  });

  it("puszczenie przed startem mikrofonu (np. okienko zgody) to nie „nic nie usłyszano”", async () => {
    const { listen } = await load(ANDROID);
    const done = vi.fn();
    const error = vi.fn();
    const h = listen({ continuous: true, onDone: done, onError: error });
    h.stop();
    expect(error).toHaveBeenCalledWith("early");
    expect(done).not.toHaveBeenCalled();
  });

  it("nowe słuchanie w trakcie starego czeka na koniec i nie dostaje jego wyniku", async () => {
    const { listen } = await load(ANDROID);
    const first = vi.fn();
    listen({ continuous: true, onDone: first, onError: vi.fn() });
    Fake.last.began();
    const second = vi.fn();
    const h = listen({ continuous: false, onDone: second, onError: vi.fn() });
    expect(Fake.last.starts).toBe(1);
    Fake.last.end(); // koniec przerwanego słuchania
    expect(second).not.toHaveBeenCalled();
    expect(Fake.last.starts).toBe(2);
    Fake.last.began();
    Fake.last.say("tak");
    Fake.last.end();
    expect(second).toHaveBeenCalledWith(["tak"]);
    expect(first).not.toHaveBeenCalled();
    h.abort();
  });

  it("brak zgody zgłasza „denied”", async () => {
    const { listen } = await load(IPHONE);
    const error = vi.fn();
    listen({ continuous: true, onDone: vi.fn(), onError: error });
    Fake.last.onerror?.({ error: "not-allowed" });
    expect(error).toHaveBeenCalledWith("denied", "not-allowed");
  });

  it("warmUpMic prosi o mikrofon i od razu przestaje słuchać", async () => {
    const { warmUpMic, listen } = await load(IPHONE);
    const p = warmUpMic();
    Fake.last.began();
    await expect(p).resolves.toBe("ok");
    Fake.last.end();
    // potem zwykłe słuchanie działa na tym samym rozpoznawaczu
    const done = vi.fn();
    const h = listen({ continuous: true, onDone: done, onError: vi.fn() });
    Fake.last.began();
    Fake.last.say("bull");
    h.stop();
    Fake.last.end();
    expect(done).toHaveBeenCalledWith(["bull"]);
    expect(Fake.made).toBe(1);
  });

  it("iPhone: nowe słuchanie przejmuje trwające (wypowiedź nie trafia do starego)", async () => {
    const { listen } = await load(IPHONE);
    const old = vi.fn();
    const h = listen({ continuous: false, onDone: old, onError: vi.fn() });
    const r = Fake.last;
    r.began();
    h.abort(); // np. „Mikrofon gotowy” w Opcjach – odłączone, ale Safari wciąż słucha
    const ready = vi.fn();
    const done = vi.fn();
    listen({ continuous: false, prime: "Słucham.", onReady: ready, onDone: done, onError: vi.fn() });
    expect(ready).toHaveBeenCalled(); // bez czekania i bez zapowiedzi
    expect(r.starts).toBe(1);
    r.say("osiemnaście");
    r.end();
    expect(done).toHaveBeenCalledWith(["osiemnaście"]);
    expect(old).not.toHaveBeenCalled();
    expect(r.aborts).toBe(0);
  });

  it("iPhone: wyciszony mikrofon (audio-capture) to błąd „deaf” z radą", async () => {
    const { listen } = await load(IPHONE);
    const error = vi.fn();
    listen({ continuous: false, onDone: vi.fn(), onError: error });
    Fake.last.onerror?.({ error: "audio-capture" });
    expect(error).toHaveBeenCalledWith("deaf", "audio-capture");
  });
});
