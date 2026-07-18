import { describe, it, expect } from 'vitest';
import { StepCounter } from './step-counter';

describe('StepCounter', () => {
  it('menghitung satu langkah per puncak separasi di atas ambang', () => {
    const sc = new StepCounter(15);
    const seq = [5, 10, 20, 15, 5, 10, 22, 18, 5];
    let last = 0;
    for (const v of seq) last = sc.update(v);
    expect(last).toBe(2);
  });

  it('tidak menghitung puncak di bawah ambang minimum', () => {
    const sc = new StepCounter(15);
    const seq = [5, 8, 10, 7, 5];
    let last = 0;
    for (const v of seq) last = sc.update(v);
    expect(last).toBe(0);
  });

  it('reset() mengembalikan hitungan ke nol', () => {
    const sc = new StepCounter(15);
    for (const v of [5, 10, 20, 15]) sc.update(v);
    expect(sc.update(15)).toBe(1);
    sc.reset();
    expect(sc.update(5)).toBe(0);
  });
});
