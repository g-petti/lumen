import { afterEach, describe, expect, it } from 'vitest';
import bundledJson from '../../public/levels.json';
import {
  DICTIONARIES,
  LANGS,
  LANG_LABEL,
  detectLanguage,
  en as enDict,
  it as itDict,
  normalizeLang,
  t,
  type DictKey,
} from './i18n';
import {
  actionCode,
  blockDisplayName,
  blockShortLabel,
  condCode,
  condContextLabel,
  condLabel,
  condOutcomeLabel,
  conditionDotLabel,
  procedureName,
  toolLabel,
  toolTitle,
} from './blocks';
import { DIR_INFO, dirLabel, formatFrameKind, simulate } from './engine';
import { diagnoseRun } from './hints';
import {
  BUILTIN_ENGLISH_LEVELS,
  BUILTIN_LEVELS,
  LEVELS,
  STORY,
  WORLDS,
  WORLD_IDS,
  applyEnglishOverlay,
  applyLevelsData,
  getLevel,
  loadEnglishOverlayFromUrl,
  loadLevelsFromUrl,
  localizeLevel,
  localizeStory,
  localizeWorld,
  resetToBuiltinLevels,
  sectorLabel,
  validateEnglishOverlay,
  validateLevelsData,
  bootstrapLevels,
} from './levels';
import { generatePython, tokenizePython } from './python';
import type { Level } from './types';

const PLACEHOLDER = /\{(\w+)\}/g;

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1]).sort();
}

afterEach(() => {
  resetToBuiltinLevels();
  applyEnglishOverlay(BUILTIN_ENGLISH_LEVELS);
});

describe('dizionari italiano/inglese', () => {
  it('hanno esattamente le stesse chiavi e nessun testo vuoto', () => {
    const itKeys = Object.keys(itDict).sort();
    const enKeys = Object.keys(enDict).sort();
    expect(enKeys).toEqual(itKeys);
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(DICTIONARIES[lang])) {
        expect(value.trim(), `${lang}.${key}`).not.toBe('');
      }
    }
  });

  it('usano gli stessi segnaposto in ogni voce', () => {
    for (const key of Object.keys(itDict) as DictKey[]) {
      expect(placeholders(enDict[key]), `placeholders of ${key}`).toEqual(placeholders(itDict[key]));
    }
  });

  it('sostituisce i segnaposto e gestisce lingue sconosciute', () => {
    expect(t('it', 'topbar.worldLabel', { id: 2 })).toBe('Mondo 2');
    expect(t('en', 'topbar.worldLabel', { id: 2 })).toBe('World 2');
    expect(t('en', 'picker.cardAria', { sector: 'Sector 01', name: 'X', diff: 'Base', stars: 2 })).toBe(
      'Sector 01 · X, difficulty Base, 2 stars out of 3',
    );
    expect(normalizeLang('en')).toBe('en');
    expect(normalizeLang('fr')).toBe('it');
    expect(normalizeLang(undefined)).toBe('it');
    expect(LANG_LABEL).toEqual({ it: 'Italiano', en: 'English' });
  });
});

describe('lingua al primo avvio', () => {
  it('sceglie italiano solo per un browser italiano', () => {
    expect(detectLanguage(['it-IT', 'en-US'])).toBe('it');
    expect(detectLanguage(['it'])).toBe('it');
    expect(detectLanguage(['IT-it'])).toBe('it');
    expect(detectLanguage(['en-US', 'it-IT'])).toBe('en');
    expect(detectLanguage(['fr-FR'])).toBe('en');
    expect(detectLanguage(['de'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
    expect(detectLanguage(null)).toBe('en');
  });

  it('per un browser italiano mostra italiano, per qualsiasi altro inglese', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const setNavigator = (value: { languages?: string[]; language?: string }) => {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value });
    };
    try {
      setNavigator({ languages: ['it-IT'], language: 'it-IT' });
      expect(detectLanguage()).toBe('it');
      setNavigator({ languages: ['en-GB', 'it'], language: 'en-GB' });
      expect(detectLanguage()).toBe('en');
      setNavigator({ languages: [], language: 'de-DE' });
      expect(detectLanguage()).toBe('en');
    } finally {
      if (original) Object.defineProperty(globalThis, 'navigator', original);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
  });
});

describe('blocchi, condizioni e Python in inglese', () => {
  it('traduce i nomi dei blocchi mantenendo quelli interni', () => {
    expect(toolLabel('avanti', 'it')).toBe('Avanti');
    expect(toolLabel('avanti', 'en')).toBe('Forward');
    expect(toolLabel('accendi', 'en')).toBe('Light');
    expect(toolLabel('gira_a_destra', 'en')).toBe('Turn right');
    expect(toolLabel('gira_a_sinistra', 'en')).toBe('Turn left');
    expect(toolLabel('repeat', 'en')).toBe('Repeat');
    expect(toolLabel('if', 'en')).toBe('If');
    expect(toolLabel('while', 'en')).toBe('While');
    expect(toolLabel('def', 'en')).toBe('Procedure');
    expect(toolLabel('call', 'en')).toBe('Call');
    expect(toolTitle('avanti', 'en')).not.toBe(toolTitle('avanti', 'it'));
    expect(blockDisplayName({ id: 'b1', kind: 'avanti' }, 'en')).toBe('forward()');
    expect(blockDisplayName({ id: 'b1', kind: 'avanti' }, 'it')).toBe('avanti()');
    expect(blockShortLabel({ id: 'b2', kind: 'repeat', times: 3 }, 'en')).toBe('Repeat 3');
    expect(blockShortLabel({ id: 'b3', kind: 'avanti' }, 'it')).toBe('Avanti');
  });

  it('traduce condizioni e codice Python', () => {
    expect(condLabel('davanti_libero', 'en')).toBe('ahead clear');
    expect(condLabel('su_faro', 'en')).toBe('beacon on');
    expect(condContextLabel('davanti', 'en')).toBe('ahead');
    expect(condOutcomeLabel('libero', 'en')).toBe('clear');
    expect(conditionDotLabel('davanti_libero', 'en')).toBe('ahead · clear');
    expect(conditionDotLabel('su_faro', 'it')).toBe('il faro · c’è');
    expect(conditionDotLabel('su_faro', 'en')).toBe('beacon · on');
    expect(actionCode('avanti', 'en')).toBe('forward()');
    expect(actionCode('accendi', 'en')).toBe('light()');
    expect(actionCode('gira_a_destra', 'en')).toBe('turn_right()');
    expect(actionCode('gira_a_sinistra', 'en')).toBe('turn_left()');
    expect(condCode('su_faro', 'en')).toBe('on_beacon()');
    expect(condCode('davanti_libero', 'en')).toBe('ahead_clear()');
    expect(procedureName('en')).toBe('step');
    expect(procedureName('it')).toBe('passo');
  });

  it('genera Python inglese e lo tokenizza riconoscendo entrambe le lingue', () => {
    const program = [
      { id: 'a', kind: 'avanti' as const },
      { id: 'b', kind: 'accendi' as const },
      { id: 'c', kind: 'gira_a_destra' as const },
      { id: 'd', kind: 'if' as const, cond: 'su_faro' as const, children: [{ id: 'e', kind: 'avanti' as const }] },
      { id: 'f', kind: 'def' as const, children: [{ id: 'g', kind: 'gira_a_sinistra' as const }] },
      { id: 'h', kind: 'call' as const },
    ];
    const pyEn = generatePython(program, 'en');
    const textEn = pyEn.lines.map((line) => line.text).join('\n');
    expect(textEn).toContain('forward()');
    expect(textEn).toContain('light()');
    expect(textEn).toContain('turn_right()');
    expect(textEn).toContain('if on_beacon():');
    expect(textEn).toContain('def step():');
    expect(textEn).toContain('turn_left()');
    expect(textEn).toContain('step()');
    expect(textEn).not.toContain('passo');

    const pyIt = generatePython(program, 'it');
    const textIt = pyIt.lines.map((line) => line.text).join('\n');
    expect(textIt).toContain('avanti()');
    expect(textIt).toContain('if su_faro():');
    expect(textIt).toContain('def passo():');
    expect(textIt).toContain('passo()');

    const tokens = tokenizePython('if on_beacon():\n    light()', 'en');
    expect(tokens.map((token) => token.text)).toContain('on_beacon');
    expect(tokenizePython('avanti()').map((token) => token.text)).toContain('avanti');
  });
});

describe('motore e suggerimenti in inglese', () => {
  it('traduce direzioni e messaggi di esecuzione', () => {
    expect(dirLabel('N', 'en')).toBe('North');
    expect(dirLabel('N', 'it')).toBe(DIR_INFO.N.label);
    expect(formatFrameKind('success', 'en')).not.toBe(formatFrameKind('success', 'it'));

    const level = getLevel(0);
    const program = structuredClone(level.solution);
    const simIt = simulate(level, program, 'it');
    const simEn = simulate(level, program, 'en');
    expect(simEn.success).toBe(simIt.success);
    expect(simEn.totalSteps).toBe(simIt.totalSteps);
    expect(simEn.finalMessage).not.toBe(simIt.finalMessage);
    expect(simEn.finalMessage).not.toMatch(/Completat|fari|settore/i);
    expect(simEn.frames.some((frame) => /Forward|Light|beacon/i.test(frame.message))).toBe(true);

    // Same internal program, same result: only the displayed language changes.
    const errorProgram = [{ id: 'x', kind: 'accendi' as const }];
    const empty: Level = { ...level, start: { x: 0, y: 0, dir: 'N' }, tiles: [[0, 0]], beacons: [] };
    const simErrIt = simulate(empty, errorProgram, 'it');
    const simErrEn = simulate(empty, errorProgram, 'en');
    expect(simErrEn.finalMessage).not.toBe(simErrIt.finalMessage);
    expect(simErrEn.finalMessage).toMatch(/beacon/i);
  });

  it('fornisce suggerimenti in inglese', () => {
    const level = getLevel(0);
    const empty: typeof level.solution = [];
    const sim = simulate(level, empty, 'en');
    const diagnosis = diagnoseRun(level, empty, sim, 'en');
    expect(diagnosis).not.toBeNull();
    expect(diagnosis!.hint.length).toBeGreaterThan(0);
    expect(diagnosis!.hint).not.toMatch(/[àèéìòù]/);

    const ok = structuredClone(level.solution);
    const simOk = simulate(level, ok, 'en');
    const extra = [...ok, ...structuredClone(ok)];
    const simExtra = simulate(level, extra, 'en');
    expect(simOk.success).toBe(true);
    const diagEn = diagnoseRun(level, extra, simExtra, 'en');
    if (diagEn) expect(diagEn.hint).not.toMatch(/blocchi|passi|fari/i);
  });
});

describe('contenuti inglesi dei settori (public/levels.en.json)', () => {
  it('copre tutti i 33 settori, i 5 mondi e la storia', () => {
    const overlay = BUILTIN_ENGLISH_LEVELS;
    expect(LEVELS).toHaveLength(33);
    expect(overlay.levels).toHaveLength(33);
    expect(overlay.worlds).toHaveLength(5);
    expect(overlay.levels.map((level) => level.id)).toEqual(LEVELS.map((level) => level.id));
    expect(overlay.worlds.map((world) => world.id)).toEqual(WORLD_IDS);
    expect(overlay.story.title?.trim()).toBeTruthy();
    expect(overlay.story.epilogue?.trim()).toBeTruthy();

    for (const level of LEVELS) {
      const english = overlay.levels.find((item) => item.id === level.id)!;
      for (const field of ['name', 'chapter', 'summary', 'log', 'objective'] as const) {
        expect(english[field]?.trim(), `${level.id}.${field}`).toBeTruthy();
      }
      for (const field of ['title', 'badge', 'body'] as const) {
        expect(english.concept?.[field]?.trim(), `${level.id}.concept.${field}`).toBeTruthy();
      }
      expect(english.concept?.snippet?.trim(), `${level.id}.concept.snippet`).toBeTruthy();
    }
    for (const world of overlay.worlds) {
      expect(world.name.trim()).toBeTruthy();
      expect(world.short.trim()).toBeTruthy();
      expect(world.chapter.trim()).toBeTruthy();
      expect(world.intro.trim()).toBeTruthy();
    }
  });

  it('mostra tutti i testi inglesi quando i livelli ufficiali non sono modificati', () => {
    expect(localizeLevel(getLevel(0), 'it').name).toBe(LEVELS[0].name);
    for (const level of LEVELS) {
      const english = localizeLevel(level, 'en');
      const overlay = BUILTIN_ENGLISH_LEVELS.levels.find((item) => item.id === level.id)!;
      expect(english.name).toBe(overlay.name);
      expect(english.summary).toBe(overlay.summary);
      expect(english.log).toBe(overlay.log);
      expect(english.objective).toBe(overlay.objective);
      expect(english.chapter).toBe(overlay.chapter);
      expect(english.concept.title).toBe(overlay.concept!.title);
      expect(english.concept.badge).toBe(overlay.concept!.badge);
      expect(english.concept.body).toBe(overlay.concept!.body);
      expect(english.concept.snippet).toBe(overlay.concept!.snippet);
      // Internal structure and ids are untouched.
      expect(english.id).toBe(level.id);
      expect(english.sector).toBe(level.sector);
      expect(english.solution).toEqual(level.solution);
    }
    for (const id of WORLD_IDS) {
      const english = localizeWorld(WORLDS[id]!, 'en');
      const overlay = BUILTIN_ENGLISH_LEVELS.worlds.find((item) => item.id === id)!;
      expect(english.name).toBe(overlay.name);
      expect(english.short).toBe(overlay.short);
      expect(english.chapter).toBe(overlay.chapter);
      expect(english.intro).toBe(overlay.intro);
    }
    expect(localizeStory('en')).toEqual(BUILTIN_ENGLISH_LEVELS.story);
    expect(localizeStory('it').title).toBe(STORY.title);
    expect(sectorLabel(getLevel(0), 'en')).toBe('Sector 01');
    expect(sectorLabel(getLevel(0), 'it')).toBe('Settore 01');
  });

  it('non usa l’inglese per i testi modificati da un docente né per settori personalizzati', () => {
    const data = structuredClone(BUILTIN_LEVELS);
    const edited = data.levels[0];
    const editedEnglish = BUILTIN_ENGLISH_LEVELS.levels.find((item) => item.id === edited.id)!;
    edited.name = 'Nome modificato in italiano';
    edited.concept.body = 'Testo didattico modificato.';
    delete edited.concept.snippet;
    const base = data.levels[1];
    data.levels.push({
      ...structuredClone(base),
      id: 's99-settore-personalizzato',
      name: 'Custom sector',
      summary: 'Written in English by a teacher.',
      objective: 'Light two beacons.',
      concept: { title: 'Custom concept', badge: '99 · New', body: 'Custom body.' },
      solution: structuredClone(base.solution),
    });
    data.levels = data.levels.filter((level) => level.id !== data.levels[2].id);
    const dataResult = validateLevelsData(data);
    expect(dataResult.errors).toEqual([]);
    expect(dataResult.data).toBeTruthy();
    applyLevelsData(dataResult.data!);

    const editedEn = localizeLevel(getLevel(0), 'en');
    expect(editedEn.name).toBe('Nome modificato in italiano');
    expect(editedEn.concept.body).toBe('Testo didattico modificato.');
    expect(editedEn.concept.snippet).toBeUndefined();
    // Unedited fields keep the English overlay.
    expect(editedEn.summary).toBe(editedEnglish.summary);
    expect(editedEn.log).toBe(editedEnglish.log);

    const customIndex = LEVELS.findIndex((level) => level.id === 's99-settore-personalizzato');
    const customEn = localizeLevel(getLevel(customIndex), 'en');
    expect(customEn.name).toBe('Custom sector');
    expect(customEn.summary).toBe('Written in English by a teacher.');
    expect(customEn.concept.body).toBe('Custom body.');

    const out = localizeLevel(getLevel(1), 'en');
    expect(out.name).toBe(
      BUILTIN_ENGLISH_LEVELS.levels.find((item) => item.id === base.id)!.name,
    );
  });

  it('valida in modo permissivo la sovrapposizione inglese', () => {
    expect(validateEnglishOverlay(null)).toBeNull();
    expect(validateEnglishOverlay({})).toBeNull();
    expect(validateEnglishOverlay({ story: {}, worlds: [], levels: [] })).toBeNull();
    const parsed = validateEnglishOverlay({
      version: 1,
      story: { title: 'Title' },
      worlds: [{ id: 1, name: 'W', short: 'W', chapter: 'C', intro: 'I' }, { id: 9, name: 'bad' }],
      levels: [{ id: 'x', name: '  Level  ', bogus: 1 }, { id: 'y', summary: '' }, { name: 'no id' }, 'bad'],
      extra: true,
    });
    expect(parsed).toEqual({
      version: 1,
      story: { title: 'Title' },
      worlds: [{ id: 1, name: 'W', short: 'W', chapter: 'C', intro: 'I' }],
      levels: [{ id: 'x', name: 'Level' }, { id: 'y' }],
    });
  });
});

describe('caricamento runtime dei file', () => {
  it('usa la sovrapposizione inglese remota e segnala i fallimenti', async () => {
    const overlay = {
      version: 1,
      story: {},
      worlds: [],
      levels: [{ id: LEVELS[0].id, name: 'Overlay English name' }],
    };
    let calls: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('levels.en.json')) {
        return new Response(JSON.stringify(overlay), { status: 200 });
      }
      return new Response(JSON.stringify(bundledJson), { status: 200 });
    }) as typeof fetch;

    const error = await loadEnglishOverlayFromUrl('https://example.test/levels.en.json', fetcher);
    expect(error).toBeNull();
    expect(calls).toEqual(['https://example.test/levels.en.json']);
    expect(localizeLevel(getLevel(0), 'en').name).toBe('Overlay English name');
    // Levels missing from a partial overlay fall back to their authored text.
    expect(localizeLevel(getLevel(1), 'en').name).toBe(LEVELS[1].name);

    const missing = (async () => new Response('', { status: 404 })) as typeof fetch;
    const missingError = await loadEnglishOverlayFromUrl('https://example.test/levels.en.json', missing);
    expect(missingError).toBe('HTTP 404');

    const invalid = (async () => new Response(JSON.stringify({ nope: true }), { status: 200 })) as typeof fetch;
    expect(await loadEnglishOverlayFromUrl('https://example.test/levels.en.json', invalid)).toBe(
      'invalid content',
    );
  });

  it('localizza gli errori di caricamento in base alla lingua', async () => {
    const fail = (async () => new Response('', { status: 503 })) as typeof fetch;
    const itResult = await loadLevelsFromUrl('https://example.test/levels.json', fail, 'it');
    const enResult = await loadLevelsFromUrl('https://example.test/levels.json', fail, 'en');
    expect(itResult.source).toBe('fallback');
    expect(enResult.source).toBe('fallback');
    expect(itResult.errors[0]).toContain('503');
    expect(enResult.errors[0]).toContain('503');
    expect(enResult.errors[0]).not.toBe(itResult.errors[0]);
  });

  it('bootstrapLevels carica livelli e overlay e ripiega sui testi inglesi inclusi', async () => {
    const originalFetch = globalThis.fetch;
    try {
      const goodOverlay = {
        version: 1,
        story: {},
        worlds: [],
        levels: [{ id: LEVELS[0].id, name: 'Remote overlay' }],
      };
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('levels.en.json')) {
          return new Response(JSON.stringify(goodOverlay), { status: 200 });
        }
        return new Response(JSON.stringify(bundledJson), { status: 200 });
      }) as typeof fetch;
      const ok = await bootstrapLevels('https://example.test/levels.json', 'en');
      expect(ok.source).toBe('runtime');
      expect(ok.errors).toEqual([]);
      expect(ok.warnings).toEqual([]);
      expect(localizeLevel(getLevel(0), 'en').name).toBe('Remote overlay');

      applyEnglishOverlay(BUILTIN_ENGLISH_LEVELS);
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('levels.en.json')) return new Response('', { status: 404 });
        return new Response(JSON.stringify(bundledJson), { status: 200 });
      }) as typeof fetch;
      const fallback = await bootstrapLevels('https://example.test/levels.json', 'en');
      expect(fallback.source).toBe('runtime');
      expect(fallback.warnings).toHaveLength(1);
      expect(fallback.warnings[0]).toContain('levels.en.json');
      expect(localizeLevel(getLevel(0), 'en').name).toBe(
        BUILTIN_ENGLISH_LEVELS.levels.find((item) => item.id === getLevel(0).id)!.name,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
