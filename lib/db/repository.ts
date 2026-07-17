import Dexie, { type Table } from 'dexie';
import type { StoredAssessment } from './schema';

export type { StoredAssessment } from './schema';

export class ErgoDB extends Dexie {
  assessments!: Table<StoredAssessment, number>;

  constructor() {
    super('ergonomi_assessment_db');
    // Mulai dari version 2: nama database sama dengan app vanilla-JS lama
    // (yang pakai IndexedDB mentah di versi 1 dengan skema berbeda), agar
    // Dexie tidak mencoba merekonsiliasi skema lama yang tidak kompatibel.
    this.version(2).stores({
      assessments: '++id, operatorId, timestamp, riskLevel',
    });
  }
}

export const db = new ErgoDB();

export async function saveAssessment(a: StoredAssessment): Promise<number> {
  return db.assessments.add(a);
}

export async function getAllAssessments(): Promise<StoredAssessment[]> {
  const all = await db.assessments.orderBy('timestamp').toArray();
  return all.reverse();
}

export async function getAssessment(id: number): Promise<StoredAssessment | undefined> {
  return db.assessments.get(id);
}

export async function clearAssessments(): Promise<void> {
  await db.assessments.clear();
}

export async function countAssessments(): Promise<number> {
  return db.assessments.count();
}
