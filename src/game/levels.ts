import fallbackJson from '../../public/levels.json';
import { COND_IDS, TOOL_IDS, countBlocks, serializeProgram, tree } from './blocks';
import { simulate, starsFor } from './engine';
import type {
  BlockNode,
  CondId,
  Difficulty,
  Dir,
  Level,
  LevelConcept,
  LevelsData,
  StoredBlock,
  StoryInfo,
  ToolId,
  WorldId,
  WorldInfo,
} from './types';

export const WORLD_IDS: WorldId[] = [1, 2, 3, 4, 5];
export const DIFFICULTY_IDS: Difficulty[] = [1, 2, 3, 4];
/** Short labels shown next to the difficulty dots. */
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  1: 'Base',
  2: 'Media',
  3: 'Tosta',
  4: 'Brutale',
};

/** Difficulty used when a level (e.g. an old teacher draft) has no explicit value. */
export function defaultDifficultyFor(world: WorldId): Difficulty {
  if (world === 1) return 1;
  if (world === 2 || world === 3) return 2;
  return 3;
}

const DIRS: Dir[] = ['E', 'S', 'W', 'N'];
const TOOL_SET = new Set<string>(TOOL_IDS);
const COND_SET = new Set<string>(COND_IDS);

/* ----------------------------------------------------------------------------
 * Registry (live exports, updated by applyLevelsData)
 * ------------------------------------------------------------------------- */

const registry: LevelsData = {
  version: 1,
  story: { title: '', epilogue: '' },
  worlds: [],
  levels: [],
};

export const STORY: StoryInfo = registry.story;
export const LEVELS: Level[] = registry.levels;
export const WORLDS: Partial<Record<WorldId, WorldInfo>> = {};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function hydrateChildren(raw: unknown, path: string, errors: string[], out: BlockNode[]): void {
  if (!Array.isArray(raw)) {
    errors.push(`${path}: atteso un elenco di blocchi`);
    return;
  }
  raw.forEach((item, index) => {
    const at = `${path}[${index}]`;
    if (!isRecord(item) || typeof item.kind !== 'string' || !TOOL_SET.has(item.kind)) {
      errors.push(`${at}: blocco sconosciuto`);
      return;
    }
    const kind = item.kind as ToolId;
    const id = `${path}-${index}`;
    if (kind === 'repeat') {
      const times = item.times;
      if (!isInt(times) || times < 1 || times > 10) {
        errors.push(`${at}.times: numero di ripetizioni tra 1 e 10`);
        return;
      }
      const children: BlockNode[] = [];
      hydrateChildren(item.children ?? [], `${at}.children`, errors, children);
      out.push(tree('repeat', { id, times }, children));
    } else if (kind === 'if' || kind === 'while') {
      const cond = item.cond;
      if (typeof cond !== 'string' || !COND_SET.has(cond)) {
        errors.push(`${at}.cond: condizione sconosciuta`);
        return;
      }
      const children: BlockNode[] = [];
      hydrateChildren(item.children ?? [], `${at}.children`, errors, children);
      out.push(tree(kind, { id, cond: cond as CondId }, children));
    } else if (kind === 'def') {
      const children: BlockNode[] = [];
      hydrateChildren(item.children ?? [], `${at}.children`, errors, children);
      out.push(tree('def', { id }, children));
    } else {
      out.push(tree(kind, { id }));
    }
  });
}

function hydrateSolution(raw: unknown, path: string, errors: string[]): BlockNode[] {
  const out: BlockNode[] = [];
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.push(`${path}: la soluzione di riferimento è vuota`);
    return out;
  }
  hydrateChildren(raw, path, errors, out);
  return out;
}

/** Converts hydrated blocks back to the id-less JSON shape. */
export function serializeSolution(program: BlockNode[]): StoredBlock[] {
  return serializeProgram(program);
}

/** Converts the live data into the exact shape written to levels.json. */
export function serializeLevelsData(data: LevelsData): Record<string, unknown> {
  return {
    version: data.version,
    story: { ...data.story },
    worlds: data.worlds.map((world) => ({
      id: world.id,
      name: world.name,
      short: world.short,
      chapter: world.chapter,
      intro: world.intro,
      accent: world.accent,
      planet: { ...world.planet },
    })),
    levels: data.levels.map((level) => {
      const out: Record<string, unknown> = {
        id: level.id,
        world: level.world,
        name: level.name,
        chapter: level.chapter,
        summary: level.summary,
        log: level.log,
        objective: level.objective,
        concept: {
          title: level.concept.title,
          badge: level.concept.badge,
          body: level.concept.body,
          ...(level.concept.snippet ? { snippet: level.concept.snippet } : {}),
        },
        tools: [...level.tools],
        conditions: [...level.conditions],
        tiles: level.tiles.map(([x, y]) => [x, y]),
        start: { x: level.start.x, y: level.start.y, dir: level.start.dir },
        beacons: level.beacons.map(([x, y]) => [x, y]),
        par: level.par,
        par2: level.par2,
        difficulty: level.difficulty,
      };
      if (level.challenge) out.challenge = true;
      out.solution = serializeSolution(level.solution);
      return out;
    }),
  };
}

export interface LevelsValidation {
  data: LevelsData | null;
  errors: string[];
  /** Non-blocking notes (e.g. the reference solution no longer clears the sector). */
  warnings: string[];
}

/**
 * Validates and normalizes raw levels.json data.
 * Returns a list of human-readable errors (empty when valid).
 */
export function validateLevelsData(raw: unknown): LevelsValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isRecord(raw)) {
    return { data: null, errors: ['livelli: il file deve contenere un oggetto JSON'], warnings };
  }
  if (raw.version !== 1) errors.push('version: attesa la versione 1');

  // ---- story ----
  const storyRaw = raw.story;
  const story: StoryInfo = { title: '', epilogue: '' };
  if (!isRecord(storyRaw)) {
    errors.push('story: oggetto mancante');
  } else {
    if (!isText(storyRaw.title)) errors.push('story.title: testo mancante');
    else story.title = storyRaw.title.trim();
    if (!isText(storyRaw.epilogue)) errors.push('story.epilogue: testo mancante');
    else story.epilogue = storyRaw.epilogue;
  }

  // ---- worlds ----
  const worlds: WorldInfo[] = [];
  if (!Array.isArray(raw.worlds)) {
    errors.push('worlds: atteso un elenco di 5 mondi');
  } else {
    if (raw.worlds.length !== 5) errors.push(`worlds: attesi 5 mondi, trovati ${raw.worlds.length}`);
    const seen = new Set<number>();
    raw.worlds.forEach((item, index) => {
      const at = `worlds[${index}]`;
      if (!isRecord(item)) {
        errors.push(`${at}: oggetto non valido`);
        return;
      }
      const id = item.id;
      if (!isInt(id) || id < 1 || id > 5) {
        errors.push(`${at}.id: deve essere un numero da 1 a 5`);
        return;
      }
      if (seen.has(id)) errors.push(`${at}.id: mondo ${id} duplicato`);
      seen.add(id);
      if (id !== index + 1) errors.push(`${at}.id: i mondi devono essere in ordine da 1 a 5`);
      const world: WorldInfo = {
        id: id as WorldId,
        name: isText(item.name) ? item.name.trim() : '',
        short: isText(item.short) ? item.short.trim() : '',
        chapter: isText(item.chapter) ? item.chapter.trim() : '',
        intro: isText(item.intro) ? item.intro.trim() : '',
        accent: isText(item.accent) ? item.accent.trim() : '',
        planet: { hue: '', hue2: '', ring: false },
      };
      if (!world.name) errors.push(`${at}.name: testo mancante`);
      if (!world.short) errors.push(`${at}.short: testo mancante`);
      if (!world.chapter) errors.push(`${at}.chapter: testo mancante`);
      if (!world.intro) errors.push(`${at}.intro: testo mancante`);
      if (!world.accent) errors.push(`${at}.accent: colore mancante`);
      const planet = item.planet;
      if (!isRecord(planet)) {
        errors.push(`${at}.planet: oggetto mancante`);
      } else {
        if (!isText(planet.hue)) errors.push(`${at}.planet.hue: colore mancante`);
        else world.planet.hue = planet.hue.trim();
        if (!isText(planet.hue2)) errors.push(`${at}.planet.hue2: colore mancante`);
        else world.planet.hue2 = planet.hue2.trim();
        if (typeof planet.ring !== 'boolean') errors.push(`${at}.planet.ring: atteso true o false`);
        else world.planet.ring = planet.ring;
      }
      worlds.push(world);
    });
  }

  // ---- levels ----
  const levels: Level[] = [];
  if (!Array.isArray(raw.levels)) {
    errors.push('levels: atteso un elenco di settori');
  } else if (raw.levels.length === 0) {
    errors.push('levels: serve almeno un settore');
  } else {
    if (raw.levels.length !== 20) {
      // Not an error: the editor allows adding/removing sectors. Kept as info for tests.
    }
    const seenIds = new Set<string>();
    const worldIds = new Set(worlds.map((world) => world.id));
    raw.levels.forEach((item, index) => {
      const sector = index + 1;
      const at = `levels[${index}] (settore ${String(sector).padStart(2, '0')})`;
      if (!isRecord(item)) {
        errors.push(`${at}: oggetto non valido`);
        return;
      }
      const id = isText(item.id) ? item.id.trim() : '';
      if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
        errors.push(`${at}.id: usa minuscole, numeri e trattini (es. s13-bussola)`);
      } else if (seenIds.has(id)) {
        errors.push(`${at}.id: identificativo «${id}» duplicato`);
      }
      if (id) seenIds.add(id);

      const worldRaw = item.world;
      if (!isInt(worldRaw) || !WORLD_IDS.includes(worldRaw as WorldId)) {
        errors.push(`${at}.world: deve essere un mondo da 1 a 5`);
      } else if (worldIds.size === 5 && !worldIds.has(worldRaw as WorldId)) {
        errors.push(`${at}.world: mondo ${worldRaw} inesistente`);
      }

      const name = isText(item.name) ? item.name.trim() : '';
      const chapter = isText(item.chapter) ? item.chapter.trim() : '';
      const summary = isText(item.summary) ? item.summary.trim() : '';
      const log = isText(item.log) ? item.log.trim() : '';
      const objective = isText(item.objective) ? item.objective.trim() : '';
      if (!name) errors.push(`${at}.name: testo mancante`);
      if (!chapter) errors.push(`${at}.chapter: testo mancante`);
      if (!summary) errors.push(`${at}.summary: testo mancante`);
      if (!log) errors.push(`${at}.log: riga di diario mancante`);
      if (!objective) errors.push(`${at}.objective: obiettivo mancante`);

      // concept
      const concept: LevelConcept = { title: '', badge: '', body: '' };
      if (!isRecord(item.concept)) {
        errors.push(`${at}.concept: oggetto mancante`);
      } else {
        if (!isText(item.concept.title)) errors.push(`${at}.concept.title: testo mancante`);
        else concept.title = item.concept.title.trim();
        if (!isText(item.concept.badge)) errors.push(`${at}.concept.badge: testo mancante`);
        else concept.badge = item.concept.badge.trim();
        if (!isText(item.concept.body)) errors.push(`${at}.concept.body: testo mancante`);
        else concept.body = item.concept.body.trim();
        if (item.concept.snippet !== undefined) {
          if (typeof item.concept.snippet !== 'string') errors.push(`${at}.concept.snippet: atteso testo`);
          else if (item.concept.snippet.trim()) concept.snippet = item.concept.snippet;
        }
      }

      // tools
      const tools: ToolId[] = [];
      if (!Array.isArray(item.tools)) {
        errors.push(`${at}.tools: atteso un elenco di strumenti`);
      } else {
        item.tools.forEach((tool, toolIndex) => {
          if (typeof tool !== 'string' || !TOOL_SET.has(tool)) {
            errors.push(`${at}.tools[${toolIndex}]: strumento sconosciuto «${String(tool)}»`);
          } else if (tools.includes(tool as ToolId)) {
            errors.push(`${at}.tools[${toolIndex}]: strumento duplicato «${tool}»`);
          } else {
            tools.push(tool as ToolId);
          }
        });
        if (tools.length === 0) errors.push(`${at}.tools: serve almeno uno strumento`);
      }

      // conditions
      const conditions: CondId[] = [];
      if (!Array.isArray(item.conditions)) {
        errors.push(`${at}.conditions: atteso un elenco di condizioni`);
      } else {
        item.conditions.forEach((cond, condIndex) => {
          if (typeof cond !== 'string' || !COND_SET.has(cond)) {
            errors.push(`${at}.conditions[${condIndex}]: condizione sconosciuta «${String(cond)}»`);
          } else if (conditions.includes(cond as CondId)) {
            errors.push(`${at}.conditions[${condIndex}]: condizione duplicata «${cond}»`);
          } else {
            conditions.push(cond as CondId);
          }
        });
        if (conditions.length === 0 && tools.some((tool) => tool === 'if' || tool === 'while')) {
          errors.push(`${at}.conditions: Se/Finché richiedono almeno una condizione`);
        }
      }

      // tiles
      const tiles: [number, number][] = [];
      const tileSet = new Set<string>();
      if (!Array.isArray(item.tiles) || item.tiles.length === 0) {
        errors.push(`${at}.tiles: serve almeno una cella di piattaforma`);
      } else {
        item.tiles.forEach((tile, tileIndex) => {
          if (!Array.isArray(tile) || tile.length !== 2 || !isInt(tile[0]) || !isInt(tile[1])) {
            errors.push(`${at}.tiles[${tileIndex}]: attesa una coppia [x, y] di numeri interi`);
            return;
          }
          const key = `${tile[0]},${tile[1]}`;
          if (tileSet.has(key)) {
            errors.push(`${at}.tiles[${tileIndex}]: cella (${key}) duplicata`);
            return;
          }
          tileSet.add(key);
          tiles.push([tile[0], tile[1]]);
        });
      }

      // start
      const startRaw = item.start;
      let start: Level['start'] = { x: 0, y: 0, dir: 'E' };
      if (!isRecord(startRaw) || !isInt(startRaw.x) || !isInt(startRaw.y)) {
        errors.push(`${at}.start: atteso { x, y, dir }`);
      } else {
        if (!DIRS.includes(startRaw.dir as Dir)) {
          errors.push(`${at}.start.dir: usa E, S, W o N`);
        } else {
          start = { x: startRaw.x, y: startRaw.y, dir: startRaw.dir as Dir };
          if (!tileSet.has(`${start.x},${start.y}`)) {
            errors.push(`${at}.start: la partenza (${start.x},${start.y}) non è una cella della piattaforma`);
          }
        }
      }

      // beacons
      const beacons: [number, number][] = [];
      if (!Array.isArray(item.beacons) || item.beacons.length === 0) {
        errors.push(`${at}.beacons: serve almeno un faro`);
      } else {
        const beaconSet = new Set<string>();
        item.beacons.forEach((beacon, beaconIndex) => {
          if (!Array.isArray(beacon) || beacon.length !== 2 || !isInt(beacon[0]) || !isInt(beacon[1])) {
            errors.push(`${at}.beacons[${beaconIndex}]: attesa una coppia [x, y] di numeri interi`);
            return;
          }
          const key = `${beacon[0]},${beacon[1]}`;
          if (beaconSet.has(key)) {
            errors.push(`${at}.beacons[${beaconIndex}]: faro (${key}) duplicato`);
            return;
          }
          if (!tileSet.has(key)) {
            errors.push(`${at}.beacons[${beaconIndex}]: il faro (${key}) non è su una cella della piattaforma`);
            return;
          }
          beaconSet.add(key);
          beacons.push([beacon[0], beacon[1]]);
        });
      }

      // par / par2
      const par = item.par;
      const par2 = item.par2;
      if (!isInt(par) || par < 1) errors.push(`${at}.par: numero intero maggiore di zero`);
      if (!isInt(par2) || par2 < 1) errors.push(`${at}.par2: numero intero maggiore di zero`);
      if (isInt(par) && isInt(par2) && par2 < par) {
        errors.push(`${at}.par2: non può essere minore di par (${par})`);
      }

      if (item.challenge !== undefined && typeof item.challenge !== 'boolean') {
        errors.push(`${at}.challenge: atteso true o false`);
      }

      // difficulty (optional for backward compatibility: defaults by world)
      const worldForDifficulty = (WORLD_IDS as number[]).includes(worldRaw as number)
        ? (worldRaw as WorldId)
        : 1;
      let difficulty: Difficulty = defaultDifficultyFor(worldForDifficulty);
      if (item.difficulty !== undefined) {
        if (!isInt(item.difficulty) || item.difficulty < 1 || item.difficulty > 4) {
          errors.push(`${at}.difficulty: usa un numero da 1 (Base) a 4 (Brutale)`);
        } else {
          difficulty = item.difficulty as Difficulty;
        }
      }

      // solution
      const solution = hydrateSolution(item.solution, `${at}.solution`, errors);
      if (solution.length > 0) {
        const walk = (blocks: BlockNode[]) => {
          for (const block of blocks) {
            if (!tools.includes(block.kind)) {
              errors.push(`${at}.solution: usa «${block.kind}» che non è tra gli strumenti del settore`);
            }
            if ((block.kind === 'if' || block.kind === 'while') && block.cond && !conditions.includes(block.cond)) {
              errors.push(`${at}.solution: usa la condizione «${block.cond}» non offerta dal settore`);
            }
            if (block.children) walk(block.children);
          }
        };
        walk(solution);
      }

      const level: Level = {
        id,
        sector,
        world: (WORLD_IDS as number[]).includes(worldRaw as number) ? (worldRaw as WorldId) : 1,
        name,
        chapter,
        summary,
        log,
        objective,
        concept,
        tools,
        conditions,
        tiles,
        start,
        beacons,
        par: isInt(par) ? par : 1,
        par2: isInt(par2) ? par2 : 1,
        difficulty,
        ...(item.challenge === true ? { challenge: true } : {}),
        solution,
      };
      levels.push(level);
    });

    // Reference solution sanity (only when the structural data is usable).
    const structurallyOk =
      worlds.length === 5 &&
      levels.every(
        (level) =>
          level.tools.length > 0 &&
          level.tiles.length > 0 &&
          level.beacons.length > 0 &&
          level.start.dir &&
          level.solution.length > 0,
      );
    if (structurallyOk) {
      levels.forEach((level, index) => {
        const at = `levels[${index}].solution`;
        const blocks = countBlocks(level.solution);
        const sim = simulate(level, level.solution);
        if (!sim.success) {
          warnings.push(`${at}: la soluzione di riferimento non completa il settore (${sim.finalMessage})`);
        } else if (blocks > level.par || starsFor(level, level.solution) !== 3) {
          warnings.push(`${at}: la soluzione di riferimento usa ${blocks} blocchi e non vale 3 stelle (par ${level.par})`);
        }
      });
    }
  }

  if (errors.length > 0) return { data: null, errors, warnings };
  return {
    data: { version: 1, story, worlds, levels },
    errors: [],
    warnings,
  };
}

function cloneData(data: LevelsData): LevelsData {
  return {
    version: data.version,
    story: { ...data.story },
    worlds: data.worlds.map((world) => ({ ...world, planet: { ...world.planet } })),
    levels: data.levels.map((level) => ({
      ...level,
      concept: { ...level.concept },
      tools: [...level.tools],
      conditions: [...level.conditions],
      tiles: level.tiles.map(([x, y]) => [x, y] as [number, number]),
      beacons: level.beacons.map(([x, y]) => [x, y] as [number, number]),
      start: { ...level.start },
      solution: structuredClone(level.solution),
    })),
  };
}

/** Replaces the live levels registry (arrays/objects are mutated in place so importers stay in sync). */
export function applyLevelsData(data: LevelsData): void {
  const copy = cloneData(data);
  registry.version = copy.version;
  registry.story = copy.story;
  registry.worlds = copy.worlds;
  registry.levels = copy.levels;
  STORY.title = copy.story.title;
  STORY.epilogue = copy.story.epilogue;
  for (const key of Object.keys(WORLDS)) delete WORLDS[Number(key) as WorldId];
  for (const world of copy.worlds) WORLDS[world.id] = world;
  LEVELS.splice(0, LEVELS.length, ...copy.levels);
}

/** Deep copy of the data currently applied to the game. */
export function getLevelsData(): LevelsData {
  return cloneData(registry);
}

export const BUILTIN_LEVELS: LevelsData = (() => {
  const parsed = validateLevelsData(fallbackJson);
  if (!parsed.data) {
    throw new Error(`Livelli predefiniti non validi:\n${parsed.errors.join('\n')}`);
  }
  return parsed.data;
})();

/** Replaces the registry with the bundled default copy (used by "Ripristina predefiniti"). */
export function resetToBuiltinLevels(): LevelsData {
  const copy = cloneData(BUILTIN_LEVELS);
  applyLevelsData(copy);
  return copy;
}

// Apply the bundled fallback immediately so synchronous imports always see 20 sectors.
applyLevelsData(BUILTIN_LEVELS);

export interface LevelsLoadResult {
  data: LevelsData;
  source: 'runtime' | 'fallback';
  errors: string[];
  warnings: string[];
}

let lastLoad: LevelsLoadResult = { data: BUILTIN_LEVELS, source: 'fallback', errors: [], warnings: [] };

export function getLevelsLoadStatus(): LevelsLoadResult {
  return lastLoad;
}

/**
 * Fetches levels.json at runtime and validates it.
 * On any failure (network, JSON syntax, validation) returns the bundled fallback copy
 * together with a list of errors to report.
 */
export async function loadLevelsFromUrl(
  url = `${import.meta.env.BASE_URL ?? './'}levels.json`,
  fetcher: typeof fetch = fetch,
): Promise<LevelsLoadResult> {
  const fallback = () => cloneData(BUILTIN_LEVELS);
  let raw: unknown;
  try {
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response.ok) {
      lastLoad = {
        data: fallback(),
        source: 'fallback',
        errors: [`Impossibile leggere ${url}: risposta HTTP ${response.status}. Uso la copia predefinita.`],
        warnings: [],
      };
      return lastLoad;
    }
    raw = await response.json();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    lastLoad = {
      data: fallback(),
      source: 'fallback',
      errors: [`Impossibile leggere ${url}: ${detail}. Uso la copia predefinita.`],
      warnings: [],
    };
    return lastLoad;
  }

  const parsed = validateLevelsData(raw);
  if (!parsed.data) {
    lastLoad = {
      data: fallback(),
      source: 'fallback',
      errors: [
        `${url} non è valido: uso la copia predefinita.`,
        ...parsed.errors.slice(0, 12),
        ...(parsed.errors.length > 12 ? [`…e altri ${parsed.errors.length - 12} errori.`] : []),
      ],
      warnings: parsed.warnings,
    };
    return lastLoad;
  }

  lastLoad = { data: parsed.data, source: 'runtime', errors: [], warnings: parsed.warnings };
  return lastLoad;
}

/** Fetches the runtime file, validates it and applies the result (runtime or fallback). */
export async function bootstrapLevels(url?: string): Promise<LevelsLoadResult> {
  const result = await loadLevelsFromUrl(url);
  applyLevelsData(result.data);
  return result;
}

/* ----------------------------------------------------------------------------
 * Derived helpers (always read the live registry)
 * ------------------------------------------------------------------------- */

export const TOTAL_STARS = () => LEVELS.length * 3;

export function getLevel(index: number): Level {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}

export const levelAt = getLevel;

export function indexOfLevel(id: string): number {
  return LEVELS.findIndex((level) => level.id === id);
}

export function sectorLabel(level: Pick<Level, 'sector'>): string {
  return `Settore ${String(level.sector).padStart(2, '0')}`;
}

/** Levels grouped by world, preserving original indexes. */
export function levelsByWorld(): { world: WorldInfo; items: { level: Level; index: number }[] }[] {
  const worldList = WORLD_IDS.map((id) => WORLDS[id]).filter((world): world is WorldInfo => Boolean(world));
  return worldList.map((world) => ({
    world,
    items: LEVELS.map((level, index) => ({ level, index })).filter(({ level }) => level.world === world.id),
  }));
}

/** Conditions worth showing in the sensor HUD for a level. */
export function sensorsForLevel(level: Level): { suFaro: boolean; davantiLibero: boolean } {
  const hasFaro = level.conditions.some((cond) => cond === 'su_faro' || cond === 'not_su_faro');
  const hasLibero = level.conditions.some((cond) => cond === 'davanti_libero' || cond === 'not_davanti_libero');
  return { suFaro: hasFaro, davantiLibero: hasLibero };
}
