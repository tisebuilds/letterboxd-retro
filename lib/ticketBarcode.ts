/** Deterministic decorative barcode bars seeded from a film id. */
export function barcodeBars(seed: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const bars: number[] = [2, 1, 1];
  for (let i = 0; i < 28; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    bars.push(1 + (Math.abs(hash) % 4));
  }
  bars.push(1, 1, 2);
  return bars;
}

export function formatTicketDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return iso;
  return `${month}-${day}-${year}`;
}
