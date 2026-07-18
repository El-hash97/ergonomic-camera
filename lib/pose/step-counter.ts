/**
 * Menghitung langkah dari jarak antar-pergelangan kaki (cm) yang berubah
 * antar-frame: satu "langkah" = satu puncak separasi di atas ambang minimum,
 * diikuti penurunan. Pendeteksi puncak sederhana, bukan model gait
 * biomekanik — formula UNVERIFIED (lihat spec desain Rencana 2).
 */
export class StepCounter {
  private steps = 0;
  private lastSeparationCm = 0;
  private rising = true;
  private readonly minPeakCm: number;

  constructor(minPeakCm = 15) {
    this.minPeakCm = minPeakCm;
  }

  update(separationCm: number): number {
    if (
      this.rising &&
      separationCm < this.lastSeparationCm &&
      this.lastSeparationCm >= this.minPeakCm
    ) {
      this.steps += 1;
      this.rising = false;
    } else if (!this.rising && separationCm > this.lastSeparationCm) {
      this.rising = true;
    }
    this.lastSeparationCm = separationCm;
    return this.steps;
  }

  reset(): void {
    this.steps = 0;
    this.lastSeparationCm = 0;
    this.rising = true;
  }
}
