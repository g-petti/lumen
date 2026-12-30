import {
  applyLevelsData,
  getLevelsData,
  serializeLevelsData,
  validateLevelsData,
  type LevelsValidation,
} from './levels';
import type { LevelsData } from './types';

/** Local draft of the level editor, kept apart from game progress. */
export const DRAFT_KEY = 'lumen-levels-draft-v1';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Serializes the live data in the exact levels.json format. */
export function exportLevelsJson(data: LevelsData = getLevelsData()): string {
  return JSON.stringify(serializeLevelsData(data), null, 2) + '\n';
}

export interface DraftLoad {
  data: LevelsData | null;
  errors: string[];
  warnings: string[];
}

/** Reads and validates the local draft, if any. */
export function loadDraft(): DraftLoad | null {
  const store = storage();
  if (!store) return null;
  let raw: string | null;
  try {
    raw = store.getItem(DRAFT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { data: null, errors: [`Bozza locale dei livelli illeggibile: ${detail}`], warnings: [] };
  }
  const result: LevelsValidation = validateLevelsData(parsed);
  if (!result.data) {
    return {
      data: null,
      errors: ['Bozza locale dei livelli non valida: uso i livelli predefiniti.', ...result.errors.slice(0, 8)],
      warnings: [],
    };
  }
  return { data: result.data, errors: [], warnings: result.warnings };
}

export function saveDraft(data: LevelsData): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(DRAFT_KEY, JSON.stringify(serializeLevelsData(data)));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    storage()?.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function draftExists(): boolean {
  try {
    return Boolean(storage()?.getItem(DRAFT_KEY));
  } catch {
    return false;
  }
}

/** Makes a validated draft the live level set. */
export function applyDraft(data: LevelsData): void {
  applyLevelsData(data);
}
