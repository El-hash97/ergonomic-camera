export interface RunningStats {
  count: number;
  min: number;
  max: number;
  mean: number;
  p95: number;
}

/** Interpolasi linear; `sorted` wajib urut menaik. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const rank = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return sorted[lo];
  const frac = rank - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

/**
 * Agregator nilai satu parameter sepanjang sesi. Menyimpan reservoir
 * berukuran tetap (bukan tiap frame) sehingga memori terbatas — menutup
 * kebocoran memori temuan #6. min/max/mean akurat penuh; p95 dihitung dari
 * reservoir.
 */
export class ValueAggregator {
  readonly capacity: number;
  private buf: number[] = [];
  private n = 0;
  private sum = 0;
  private lo = Infinity;
  private hi = -Infinity;

  constructor(capacity = 2048) {
    this.capacity = capacity;
  }

  push(value: number): void {
    this.n += 1;
    this.sum += value;
    if (value < this.lo) this.lo = value;
    if (value > this.hi) this.hi = value;
    if (this.buf.length < this.capacity) {
      this.buf.push(value);
    } else {
      // Reservoir sampling deterministik: ganti berdasarkan indeks bergilir,
      // tanpa Math.random() (dilarang oleh Global Constraints).
      this.buf[this.n % this.capacity] = value;
    }
  }

  stats(): RunningStats {
    if (this.n === 0) {
      return { count: 0, min: 0, max: 0, mean: 0, p95: 0 };
    }
    const sorted = [...this.buf].sort((a, b) => a - b);
    return {
      count: this.n,
      min: this.lo,
      max: this.hi,
      mean: this.sum / this.n,
      p95: percentile(sorted, 95),
    };
  }
}
