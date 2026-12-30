import { beforeEach, describe, expect, it } from 'vitest';

const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, String(value));
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
    clear: () => {
      memory.clear();
    },
  },
});

const {
  DRAFT_KEY,
  applyDraft,
  clearDraft,
  draftExists,
  exportLevelsJson,
  loadDraft,
  saveDraft,
} = await import('./draft');
const { LEVELS, getLevelsData, resetToBuiltinLevels, validateLevelsData } = await import('./levels');

beforeEach(() => {
  memory.clear();
  resetToBuiltinLevels();
});

describe('bozza locale dei livelli', () => {
  it('salva e ricarica una bozza valida', () => {
    const data = getLevelsData();
    data.levels[0].name = 'Primo contatto (bozza)';
    expect(saveDraft(data)).toBe(true);
    expect(draftExists()).toBe(true);
    expect(DRAFT_KEY).toBe('lumen-levels-draft-v1');

    const loaded = loadDraft();
    expect(loaded?.errors).toEqual([]);
    expect(loaded?.data?.levels[0].name).toBe('Primo contatto (bozza)');
    expect(loaded?.data?.levels).toHaveLength(33);
  });

  it('applyDraft rende la bozza i livelli attivi', () => {
    const data = getLevelsData();
    data.levels[0].name = 'Attivo';
    applyDraft(data);
    expect(LEVELS[0].name).toBe('Attivo');
  });

  it('clearDraft rimuove la bozza', () => {
    saveDraft(getLevelsData());
    expect(draftExists()).toBe(true);
    clearDraft();
    expect(draftExists()).toBe(false);
    expect(loadDraft()).toBeNull();
  });

  it('segnala una bozza JSON illeggibile senza lanciare errori', () => {
    memory.set(DRAFT_KEY, '{ non-json');
    const loaded = loadDraft();
    expect(loaded?.data).toBeNull();
    expect(loaded?.errors[0]).toMatch(/illeggibile/);
  });

  it('rifiuta una bozza non valida e spiega perché', () => {
    const data = getLevelsData();
    data.levels[0].par = 0;
    memory.set(DRAFT_KEY, JSON.stringify({ version: 1, story: data.story, worlds: data.worlds, levels: data.levels }));
    const loaded = loadDraft();
    expect(loaded?.data).toBeNull();
    expect(loaded?.errors[0]).toMatch(/non valida/);
    expect(loaded?.errors.some((error) => error.includes('par'))).toBe(true);
  });

  it('exportLevelsJson produce JSON valido e re-importabile', () => {
    const text = exportLevelsJson();
    const parsed = JSON.parse(text);
    const result = validateLevelsData(parsed);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.data?.levels).toHaveLength(33);
    expect(text.endsWith('\n')).toBe(true);
  });
});
