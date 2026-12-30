import { afterEach, describe, expect, it } from 'vitest';
import bundledJson from '../../public/levels.json';
import { countBlocks, findBlock, isContainer, tree } from './blocks';
import { hasTile, simulate, starsFor } from './engine';
import {
  BUILTIN_LEVELS,
  LEVELS,
  STORY,
  TOTAL_STARS,
  WORLDS,
  WORLD_IDS,
  applyLevelsData,
  getLevel,
  getLevelsData,
  indexOfLevel,
  levelsByWorld,
  loadLevelsFromUrl,
  resetToBuiltinLevels,
  serializeLevelsData,
  validateLevelsData,
} from './levels';

afterEach(() => {
  resetToBuiltinLevels();
});

describe('livelli predefiniti (public/levels.json)', () => {
  it('contiene 33 settori in 5 mondi con identificativi unici', () => {
    expect(LEVELS).toHaveLength(33);
    expect(new Set(LEVELS.map((level) => level.id)).size).toBe(33);
    expect(LEVELS.map((level) => level.sector)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
    expect(TOTAL_STARS()).toBe(99);
  });

  it('gli id dei 12 settori originali sono invariati e i nuovi 21 sono presenti', () => {
    const ids = LEVELS.map((level) => level.id);
    const original = [
      's01-primo-contatto',
      's02-curva-di-rotta',
      's03-pioggia-di-meteore',
      's04-anello-di-luce',
      's05-fari-a-sorpresa',
      's06-bordo-instabile',
      's07-fermati-al-faro',
      's08-modulo-orbitale',
      's09-rastrello-orbitale',
      's10-giostra-di-luce',
      's11-spirale',
      's12-anello-finale',
    ];
    for (const id of original) expect(ids).toContain(id);
    const added = [
      's13-bussola',
      's14-scala-di-luce',
      's15-vento-solare',
      's16-doppia-orbita',
      's17-faro-cieco',
      's18-chiamata-di-ritorno',
      's19-soglia',
      's20-alba-su-marte',
      's21-doppia-scalinata',
      's22-spirale-di-ettore',
      's23-serpentone',
      's24-circuito-cieco',
      's25-scarabeo-di-luce',
      's26-rosa-dei-quattro-venti',
      's27-ingranaggio-a-due-tempi',
      's28-faro-memoria',
      's29-pettine-del-dragone',
      's30-eco-della-procedura',
      's31-greca-di-ettore',
      's32-orologio-a-tre-anelli',
      's33-ricamo-di-l07',
    ];
    for (const id of added) expect(ids).toContain(id);
    // The bundled fallback is the same JSON served from public/.
    expect(BUILTIN_LEVELS.levels.map((level) => level.id)).toEqual((bundledJson as { levels: { id: string }[] }).levels.map((level) => level.id));
  });

  it('ordina i settori nei 5 mondi concordati (6 per i primi quattro, 9 nell’ultimo)', () => {
    expect(LEVELS.map((level) => level.id)).toEqual([
      's01-primo-contatto',
      's02-curva-di-rotta',
      's13-bussola',
      's14-scala-di-luce',
      's24-circuito-cieco',
      's25-scarabeo-di-luce',
      's03-pioggia-di-meteore',
      's15-vento-solare',
      's04-anello-di-luce',
      's16-doppia-orbita',
      's26-rosa-dei-quattro-venti',
      's27-ingranaggio-a-due-tempi',
      's05-fari-a-sorpresa',
      's06-bordo-instabile',
      's07-fermati-al-faro',
      's17-faro-cieco',
      's28-faro-memoria',
      's29-pettine-del-dragone',
      's08-modulo-orbitale',
      's09-rastrello-orbitale',
      's10-giostra-di-luce',
      's18-chiamata-di-ritorno',
      's30-eco-della-procedura',
      's31-greca-di-ettore',
      's11-spirale',
      's19-soglia',
      's20-alba-su-marte',
      's21-doppia-scalinata',
      's22-spirale-di-ettore',
      's23-serpentone',
      's32-orologio-a-tre-anelli',
      's33-ricamo-di-l07',
      's12-anello-finale',
    ]);
    expect(LEVELS[LEVELS.length - 1].id).toBe('s12-anello-finale');
    for (const world of WORLD_IDS) {
      const expected = world === 5 ? 9 : 6;
      expect(LEVELS.filter((level) => level.world === world)).toHaveLength(expected);
      expect(WORLDS[world]?.intro.length).toBeGreaterThan(0);
    }
    const grouped = levelsByWorld();
    expect(grouped).toHaveLength(5);
    expect(grouped.flatMap((entry) => entry.items.map((item) => item.level.id))).toEqual(LEVELS.map((level) => level.id));
  });

  it('la storia cita il Prof. Ettore Netto e la firma «G.»', () => {
    expect(STORY.title).toMatch(/Prof\. Netto/);
    expect(STORY.title).toMatch(/Missione Alba/);
    expect(STORY.epilogue).toMatch(/Missione Alba compiuta/);
    expect(STORY.epilogue.trim().endsWith('— G.')).toBe(true);
    for (const level of LEVELS) {
      expect(level.log.length).toBeGreaterThan(0);
    }
  });

  it('il JSON predefinito supera il validatore senza errori né avvisi', () => {
    const result = validateLevelsData(bundledJson);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.data).not.toBeNull();
    expect(result.data?.levels).toHaveLength(33);
  });

  it('ogni mondo offre almeno due settori Brutale e il finale resta l’ultimo settore', () => {
    for (const level of LEVELS) {
      expect([1, 2, 3, 4]).toContain(level.difficulty);
    }
    for (const world of WORLD_IDS) {
      const brutal = LEVELS.filter((level) => level.world === world && level.difficulty === 4);
      expect(brutal.length).toBeGreaterThanOrEqual(2);
      expect(brutal.every((level) => level.challenge === true)).toBe(true);
    }
    const hard = LEVELS.filter((level) => ['s21-doppia-scalinata', 's22-spirale-di-ettore', 's23-serpentone'].includes(level.id));
    expect(hard.map((level) => level.id)).toEqual(['s21-doppia-scalinata', 's22-spirale-di-ettore', 's23-serpentone']);
    expect(hard.map((level) => level.difficulty)).toEqual([3, 4, 4]);
    expect(hard.every((level) => level.challenge === true)).toBe(true);
    expect(hard.every((level) => level.world === 5)).toBe(true);
    const world5Brutal = LEVELS.filter((level) => level.world === 5 && level.difficulty === 4).map((level) => level.id);
    expect(world5Brutal).toEqual([
      's22-spirale-di-ettore',
      's23-serpentone',
      's32-orologio-a-tre-anelli',
      's33-ricamo-di-l07',
    ]);
    // Le sfide toste precedono il finale, che resta l'ultimo settore.
    expect(LEVELS[LEVELS.length - 1].id).toBe('s12-anello-finale');
  });

  it.each(LEVELS.map((level, index) => [level.sector, level, index] as const))(
    'settore %i: dati coerenti, soluzione di riferimento da 3 stelle',
    (_sector, level) => {
      expect(level.par).toBeLessThanOrEqual(level.par2);
      // Start and beacons sit on existing tiles; tiles are unique.
      expect(hasTile(level, level.start.x, level.start.y)).toBe(true);
      expect(new Set(level.tiles.map(([x, y]) => `${x},${y}`)).size).toBe(level.tiles.length);
      for (const [x, y] of level.beacons) expect(hasTile(level, x, y)).toBe(true);
      // Every tool used by the reference solution is offered by the level.
      const refBlocks = countBlocks(level.solution);
      expect(refBlocks).toBeLessThanOrEqual(level.par);
      const checkTools = (blocks: typeof level.solution) => {
        for (const block of blocks) {
          expect(level.tools).toContain(block.kind);
          if ((block.kind === 'if' || block.kind === 'while') && block.cond) {
            expect(level.conditions).toContain(block.cond);
          }
          if (block.children) checkTools(block.children);
        }
      };
      checkTools(level.solution);

      const sim = simulate(level, level.solution);
      expect(sim.finalMessage).not.toMatch(/Errore/);
      expect(sim.outcome).toBe('success');
      expect(sim.success).toBe(true);
      expect(starsFor(level, level.solution)).toBe(3);
    },
  );

  it('le soluzioni di riferimento usano solo blocchi disponibili nel settore', () => {
    // Sanity check that conditions exist for each conditional container in solutions.
    for (const level of LEVELS) {
      const walk = (blocks: typeof level.solution) => {
        for (const block of blocks) {
          if (isContainer(block.kind) && block.kind !== 'repeat' && block.kind !== 'def') {
            expect(block.cond).toBeTruthy();
          }
          if (block.children) walk(block.children);
        }
      };
      walk(level.solution);
    }
    const probe = tree('avanti', { id: 'probe' });
    expect(findBlock([probe], 'probe')?.index).toBe(0);
  });

  it('getLevel/indexOfLevel funzionano con i nuovi indici', () => {
    expect(indexOfLevel('s12-anello-finale')).toBe(32);
    expect(indexOfLevel('s21-doppia-scalinata')).toBe(27);
    expect(indexOfLevel('s23-serpentone')).toBe(29);
    expect(indexOfLevel('s24-circuito-cieco')).toBe(4);
    expect(indexOfLevel('s32-orologio-a-tre-anelli')).toBe(30);
    expect(indexOfLevel('s33-ricamo-di-l07')).toBe(31);
    expect(getLevel(999).id).toBe('s12-anello-finale');
    expect(getLevel(-3).id).toBe('s01-primo-contatto');
  });
});

describe('validatore, serializzazione e fallback', () => {
  it('serializza e re-idrata senza perdere dati', () => {
    const data = getLevelsData();
    const json = serializeLevelsData(data);
    const parsed = JSON.parse(JSON.stringify(json));
    const result = validateLevelsData(parsed);
    expect(result.errors).toEqual([]);
    expect(result.data?.levels).toHaveLength(33);
    expect(result.data?.levels[3].id).toBe('s14-scala-di-luce');
    expect(result.data?.levels[4].id).toBe('s24-circuito-cieco');
    expect(result.data?.levels[19].concept).toEqual(data.levels[19].concept);
    expect(result.data?.levels[19].solution.map((block) => block.kind)).toEqual(
      data.levels[19].solution.map((block) => block.kind),
    );
  });

  it('segnala errori strutturali in italiano', () => {
    const broken = structuredClone(bundledJson) as Record<string, unknown>;
    delete broken.story;
    (broken as { levels: { tiles: unknown }[] }).levels[0].tiles = [];
    const result = validateLevelsData(broken);
    expect(result.data).toBeNull();
    expect(result.errors.some((error) => error.includes('story'))).toBe(true);
    expect(result.errors.some((error) => error.includes('tiles'))).toBe(true);
  });

  it('rifiuta JSON non oggetto, versioni errate, id duplicati e strumenti sconosciuti', () => {
    expect(validateLevelsData(null).errors[0]).toMatch(/oggetto JSON/);
    const cloned = structuredClone(bundledJson) as {
      version: number;
      levels: { id: string; tools: string[] }[];
    };
    cloned.version = 2;
    cloned.levels[1].id = cloned.levels[0].id;
    cloned.levels[2].tools.push('teletrasporto');
    const result = validateLevelsData(cloned);
    expect(result.data).toBeNull();
    expect(result.errors.some((error) => error.includes('versione 1'))).toBe(true);
    expect(result.errors.some((error) => error.includes('duplicato'))).toBe(true);
    expect(result.errors.some((error) => error.includes('sconosciuto'))).toBe(true);
  });

  it('accetta un numero di settori diverso da 20 (editor) e segnala avvisi se la soluzione non basta', () => {
    const cloned = structuredClone(bundledJson) as {
      levels: { par: number; solution: unknown[] }[];
    };
    cloned.levels = cloned.levels.slice(0, 3);
    cloned.levels[0].par = 1;
    const result = validateLevelsData(cloned);
    expect(result.errors).toEqual([]);
    expect(result.data?.levels).toHaveLength(3);
    expect(result.warnings.some((warning) => warning.includes('livelli') || warning.includes('levels[0]'))).toBe(true);
  });

  it('rifiuta difficoltà fuori misura e recupera il default quando manca', () => {
    const cloned = structuredClone(bundledJson) as { levels: { difficulty: number }[] };
    cloned.levels[0].difficulty = 7;
    const bad = validateLevelsData(cloned);
    expect(bad.errors.some((error) => error.includes('difficulty'))).toBe(true);

    const missing = structuredClone(bundledJson) as { levels: Record<string, unknown>[] };
    for (const level of missing.levels) delete level.difficulty;
    const result = validateLevelsData(missing);
    expect(result.errors).toEqual([]);
    expect(result.data?.levels[0].difficulty).toBe(1); // world 1 -> Base
    const w5 = result.data!.levels.find((level) => level.world === 5)!;
    expect(w5.difficulty).toBe(3); // world 5 -> Tosta
    expect(result.data?.levels[0].difficulty).not.toBe(w5.difficulty);
  });

  it('la serializzazione mantiene la difficoltà', () => {
    const json = serializeLevelsData(getLevelsData());
    const levels = json.levels as { id: string; difficulty: number }[];
    expect(levels.every((level) => [1, 2, 3, 4].includes(level.difficulty))).toBe(true);
    expect(levels.find((level) => level.id === 's22-spirale-di-ettore')?.difficulty).toBe(4);
    expect(levels.find((level) => level.id === 's12-anello-finale')?.difficulty).toBe(3);
  });

  it('un oggetto parziale non rompe il validatore', () => {
    const result = validateLevelsData({ version: 1 });
    expect(result.data).toBeNull();
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('loadLevelsFromUrl applica il file runtime quando è valido', async () => {
    const custom = structuredClone(bundledJson) as { levels: { name: string }[]; story: { title: string } };
    custom.levels[0].name = 'Primo contatto (runtime)';
    custom.story.title = 'Storia dal file';
    const fetcher = (async () => new Response(JSON.stringify(custom), { status: 200 })) as unknown as typeof fetch;
    const result = await loadLevelsFromUrl('https://example.test/levels.json', fetcher);
    expect(result.source).toBe('runtime');
    expect(result.errors).toEqual([]);
    expect(result.data.levels[0].name).toBe('Primo contatto (runtime)');
  });

  it('loadLevelsFromUrl usa il fallback su errore HTTP, JSON rotto o dati non validi', async () => {
    const httpError = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch;
    const r1 = await loadLevelsFromUrl('https://example.test/levels.json', httpError);
    expect(r1.source).toBe('fallback');
    expect(r1.data.levels).toHaveLength(33);
    expect(r1.errors[0]).toMatch(/500/);

    const badJson = (async () => new Response('{ rotto', { status: 200 })) as unknown as typeof fetch;
    const r2 = await loadLevelsFromUrl('https://example.test/levels.json', badJson);
    expect(r2.source).toBe('fallback');
    expect(r2.errors[0]).toMatch(/Impossibile leggere/);

    const invalid = (async () => new Response(JSON.stringify({ version: 2, levels: [] }), { status: 200 })) as unknown as typeof fetch;
    const r3 = await loadLevelsFromUrl('https://example.test/levels.json', invalid);
    expect(r3.source).toBe('fallback');
    expect(r3.errors[0]).toMatch(/non è valido/);
    expect(r3.data.levels[0].id).toBe('s01-primo-contatto');
  });

  it('applyLevelsData aggiorna in-place gli export live e resetToBuiltinLevels ripristina', () => {
    const refLevels = LEVELS;
    const refStory = STORY;
    const custom = structuredClone(bundledJson) as { levels: { name: string }[] };
    custom.levels[0].name = 'Modificato';
    const validated = validateLevelsData(custom);
    expect(validated.data).not.toBeNull();
    applyLevelsData(validated.data!);
    expect(LEVELS).toBe(refLevels);
    expect(LEVELS[0].name).toBe('Modificato');
    expect(getLevelsData().levels[0].name).toBe('Modificato');

    resetToBuiltinLevels();
    expect(LEVELS).toBe(refLevels);
    expect(STORY).toBe(refStory);
    expect(LEVELS[0].name).toBe('Primo contatto');
    expect(WORLDS[5]?.name).toBe('Orizzonte di luce');
  });
});
