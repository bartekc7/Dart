/** Losowe liczby 0–1 z ziarnem: to samo ziarno daje zawsze te same, w przeglądarce i na serwerze (FNV-1a + mulberry32). */
export function seededRandom(key: string): () => number {
  let seed = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 0x01000193);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Tasowanie z ziarnem (zob. seededRandom). Nie zmienia podanej listy. */
export function seededShuffle<T>(list: readonly T[], key: string): T[] {
  const random = seededRandom(key);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
