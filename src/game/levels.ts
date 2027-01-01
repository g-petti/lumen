import fallbackEnJson from '../../public/levels.en.json';
import fallbackJson from '../../public/levels.json';
import { COND_IDS, TOOL_IDS, countBlocks, serializeProgram, tree } from './blocks';
import { simulate, starsFor } from './engine';
import { t, type DictKey, type Lang, type TParams } from './i18n';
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
export const DIFFICULTY_LABELS: Record<Lang, Record<Difficulty, string>> = {
  it: { 1: 'Base', 2: 'Media', 3: 'Tosta', 4: 'Brutale' },
  en: { 1: 'Base', 2: 'Medium', 3: 'Tough', 4: 'Brutal' },
};
export const DIFFICULTY_LABEL: Record<Difficulty, string> = DIFFICULTY_LABELS.it;

/** Difficulty name in the requested language. */
export function difficultyLabel(difficulty: Difficulty, lang: Lang = 'it'): string {
  return DIFFICULTY_LABELS[lang][difficulty] ?? DIFFICULTY_LABELS.it[difficulty];
}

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

function hydrateChildren(
  raw: unknown,
  path: string,
  errors: string[],
  out: BlockNode[],
  lang: Lang,
  tr: (key: DictKey, params?: TParams) => string,
): void {
  if (!Array.isArray(raw)) {
    errors.push(tr('val.childrenList', { path }));
    return;
  }
  raw.forEach((item, index) => {
    const at = `${path}[${index}]`;
    if (!isRecord(item) || typeof item.kind !== 'string' || !TOOL_SET.has(item.kind)) {
      errors.push(tr('val.blockUnknown', { at }));
      return;
    }
    const kind = item.kind as ToolId;
    const id = `${path}-${index}`;
    if (kind === 'repeat') {
      const times = item.times;
      if (!isInt(times) || times < 1 || times > 10) {
        errors.push(tr('val.timesRange', { at }));
        return;
      }
      const children: BlockNode[] = [];
      hydrateChildren(item.children ?? [], `${at}.children`, errors, children, lang, tr);
      out.push(tree('repeat', { id, times }, children));
    } else if (kind === 'if' || kind === 'while') {
      const cond = item.cond;
      if (typeof cond !== 'string' || !COND_SET.has(cond)) {
        errors.push(tr('val.condUnknownShort', { at }));
        return;
      }
      const children: BlockNode[] = [];
      hydrateChildren(item.children ?? [], `${at}.children`, errors, children, lang, tr);
      out.push(tree(kind, { id, cond: cond as CondId }, children));
    } else if (kind === 'def') {
      const children: BlockNode[] = [];
      hydrateChildren(item.children ?? [], `${at}.children`, errors, children, lang, tr);
      out.push(tree('def', { id }, children));
    } else {
      out.push(tree(kind, { id }));
    }
  });
}

function hydrateSolution(
  raw: unknown,
  path: string,
  errors: string[],
  lang: Lang,
  tr: (key: DictKey, params?: TParams) => string,
): BlockNode[] {
  const out: BlockNode[] = [];
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.push(tr('val.solutionEmpty', { path }));
    return out;
  }
  hydrateChildren(raw, path, errors, out, lang, tr);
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
 * `lang` only affects the language of the messages, never the parsed data.
 */
export function validateLevelsData(raw: unknown, lang: Lang = 'it'): LevelsValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const tr = (key: DictKey, params?: TParams) => t(lang, key, params);
  if (!isRecord(raw)) {
    return { data: null, errors: [tr('val.rootNotObject')], warnings };
  }
  if (raw.version !== 1) errors.push(tr('val.version'));

  // ---- story ----
  const storyRaw = raw.story;
  const story: StoryInfo = { title: '', epilogue: '' };
  if (!isRecord(storyRaw)) {
    errors.push(tr('val.storyMissing'));
  } else {
    if (!isText(storyRaw.title)) errors.push(tr('val.storyTitle'));
    else story.title = storyRaw.title.trim();
    if (!isText(storyRaw.epilogue)) errors.push(tr('val.storyEpilogue'));
    else story.epilogue = storyRaw.epilogue;
  }

  // ---- worlds ----
  const worlds: WorldInfo[] = [];
  if (!Array.isArray(raw.worlds)) {
    errors.push(tr('val.worldsList'));
  } else {
    if (raw.worlds.length !== 5) errors.push(tr('val.worldsCount', { n: raw.worlds.length }));
    const seen = new Set<number>();
    raw.worlds.forEach((item, index) => {
      const at = `worlds[${index}]`;
      if (!isRecord(item)) {
        errors.push(tr('val.objInvalid', { at }));
        return;
      }
      const id = item.id;
      if (!isInt(id) || id < 1 || id > 5) {
        errors.push(tr('val.worldIdRange', { at }));
        return;
      }
      if (seen.has(id)) errors.push(tr('val.worldIdDup', { at, id }));
      seen.add(id);
      if (id !== index + 1) errors.push(tr('val.worldIdOrder', { at }));
      const world: WorldInfo = {
        id: id as WorldId,
        name: isText(item.name) ? item.name.trim() : '',
        short: isText(item.short) ? item.short.trim() : '',
        chapter: isText(item.chapter) ? item.chapter.trim() : '',
        intro: isText(item.intro) ? item.intro.trim() : '',
        accent: isText(item.accent) ? item.accent.trim() : '',
        planet: { hue: '', hue2: '', ring: false },
      };
      if (!world.name) errors.push(tr('val.nameMissing', { at }));
      if (!world.short) errors.push(tr('val.shortMissing', { at }));
      if (!world.chapter) errors.push(tr('val.chapterMissing', { at }));
      if (!world.intro) errors.push(tr('val.introMissing', { at }));
      if (!world.accent) errors.push(tr('val.accentMissing', { at }));
      const planet = item.planet;
      if (!isRecord(planet)) {
        errors.push(tr('val.planetMissing', { at }));
      } else {
        if (!isText(planet.hue)) errors.push(tr('val.planetHue', { at }));
        else world.planet.hue = planet.hue.trim();
        if (!isText(planet.hue2)) errors.push(tr('val.planetHue2', { at }));
        else world.planet.hue2 = planet.hue2.trim();
        if (typeof planet.ring !== 'boolean') errors.push(tr('val.planetRing', { at }));
        else world.planet.ring = planet.ring;
      }
      worlds.push(world);
    });
  }

  // ---- levels ----
  const levels: Level[] = [];
  if (!Array.isArray(raw.levels)) {
    errors.push(tr('val.levelsList'));
  } else if (raw.levels.length === 0) {
    errors.push(tr('val.levelsEmpty'));
  } else {
    const seenIds = new Set<string>();
    const worldIds = new Set(worlds.map((world) => world.id));
    raw.levels.forEach((item, index) => {
      const sector = index + 1;
      const at = tr('val.atSector', { i: index, n: String(sector).padStart(2, '0') });
      if (!isRecord(item)) {
        errors.push(tr('val.objInvalid', { at }));
        return;
      }
      const id = isText(item.id) ? item.id.trim() : '';
      if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
        errors.push(tr('val.idFormat', { at }));
      } else if (seenIds.has(id)) {
        errors.push(tr('val.idDup', { at, id }));
      }
      if (id) seenIds.add(id);

      const worldRaw = item.world;
      if (!isInt(worldRaw) || !WORLD_IDS.includes(worldRaw as WorldId)) {
        errors.push(tr('val.worldRange', { at }));
      } else if (worldIds.size === 5 && !worldIds.has(worldRaw as WorldId)) {
        errors.push(tr('val.worldMissing', { at, world: worldRaw }));
      }

      const name = isText(item.name) ? item.name.trim() : '';
      const chapter = isText(item.chapter) ? item.chapter.trim() : '';
      const summary = isText(item.summary) ? item.summary.trim() : '';
      const log = isText(item.log) ? item.log.trim() : '';
      const objective = isText(item.objective) ? item.objective.trim() : '';
      if (!name) errors.push(tr('val.nameMissing', { at }));
      if (!chapter) errors.push(tr('val.chapterMissing', { at }));
      if (!summary) errors.push(tr('val.summaryMissing', { at }));
      if (!log) errors.push(tr('val.logMissing', { at }));
      if (!objective) errors.push(tr('val.objectiveMissing', { at }));

      // concept
      const concept: LevelConcept = { title: '', badge: '', body: '' };
      if (!isRecord(item.concept)) {
        errors.push(tr('val.conceptMissing', { at }));
      } else {
        if (!isText(item.concept.title)) errors.push(tr('val.conceptTitle', { at }));
        else concept.title = item.concept.title.trim();
        if (!isText(item.concept.badge)) errors.push(tr('val.conceptBadge', { at }));
        else concept.badge = item.concept.badge.trim();
        if (!isText(item.concept.body)) errors.push(tr('val.conceptBody', { at }));
        else concept.body = item.concept.body.trim();
        if (item.concept.snippet !== undefined) {
          if (typeof item.concept.snippet !== 'string') errors.push(tr('val.conceptSnippet', { at }));
          else if (item.concept.snippet.trim()) concept.snippet = item.concept.snippet;
        }
      }

      // tools
      const tools: ToolId[] = [];
      if (!Array.isArray(item.tools)) {
        errors.push(tr('val.toolsList', { at }));
      } else {
        item.tools.forEach((tool, toolIndex) => {
          if (typeof tool !== 'string' || !TOOL_SET.has(tool)) {
            errors.push(tr('val.toolUnknown', { at, i: toolIndex, tool: String(tool) }));
          } else if (tools.includes(tool as ToolId)) {
            errors.push(tr('val.toolDup', { at, i: toolIndex, tool }));
          } else {
            tools.push(tool as ToolId);
          }
        });
        if (tools.length === 0) errors.push(tr('val.toolsEmpty', { at }));
      }

      // conditions
      const conditions: CondId[] = [];
      if (!Array.isArray(item.conditions)) {
        errors.push(tr('val.condsList', { at }));
      } else {
        item.conditions.forEach((cond, condIndex) => {
          if (typeof cond !== 'string' || !COND_SET.has(cond)) {
            errors.push(tr('val.condUnknown', { at, i: condIndex, cond: String(cond) }));
          } else if (conditions.includes(cond as CondId)) {
            errors.push(tr('val.condDup', { at, i: condIndex, cond }));
          } else {
            conditions.push(cond as CondId);
          }
        });
        if (conditions.length === 0 && tools.some((tool) => tool === 'if' || tool === 'while')) {
          errors.push(tr('val.condsNeeded', { at }));
        }
      }

      // tiles
      const tiles: [number, number][] = [];
      const tileSet = new Set<string>();
      if (!Array.isArray(item.tiles) || item.tiles.length === 0) {
        errors.push(tr('val.tilesNeeded', { at }));
      } else {
        item.tiles.forEach((tile, tileIndex) => {
          if (!Array.isArray(tile) || tile.length !== 2 || !isInt(tile[0]) || !isInt(tile[1])) {
            errors.push(tr('val.pairNeeded', { at, list: 'tiles', i: tileIndex }));
            return;
          }
          const key = `${tile[0]},${tile[1]}`;
          if (tileSet.has(key)) {
            errors.push(tr('val.tileDup', { at, i: tileIndex, key }));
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
        errors.push(tr('val.startShape', { at }));
      } else {
        if (!DIRS.includes(startRaw.dir as Dir)) {
          errors.push(tr('val.startDir', { at }));
        } else {
          start = { x: startRaw.x, y: startRaw.y, dir: startRaw.dir as Dir };
          if (!tileSet.has(`${start.x},${start.y}`)) {
            errors.push(tr('val.startOffTile', { at, x: start.x, y: start.y }));
          }
        }
      }

      // beacons
      const beacons: [number, number][] = [];
      if (!Array.isArray(item.beacons) || item.beacons.length === 0) {
        errors.push(tr('val.beaconsNeeded', { at }));
      } else {
        const beaconSet = new Set<string>();
        item.beacons.forEach((beacon, beaconIndex) => {
          if (!Array.isArray(beacon) || beacon.length !== 2 || !isInt(beacon[0]) || !isInt(beacon[1])) {
            errors.push(tr('val.pairNeeded', { at, list: 'beacons', i: beaconIndex }));
            return;
          }
          const key = `${beacon[0]},${beacon[1]}`;
          if (beaconSet.has(key)) {
            errors.push(tr('val.beaconDup', { at, i: beaconIndex, key }));
            return;
          }
          if (!tileSet.has(key)) {
            errors.push(tr('val.beaconOffTile', { at, i: beaconIndex, key }));
            return;
          }
          beaconSet.add(key);
          beacons.push([beacon[0], beacon[1]]);
        });
      }

      // par / par2
      const par = item.par;
      const par2 = item.par2;
      if (!isInt(par) || par < 1) errors.push(tr('val.par', { at }));
      if (!isInt(par2) || par2 < 1) errors.push(tr('val.par2', { at }));
      if (isInt(par) && isInt(par2) && par2 < par) {
        errors.push(tr('val.par2Min', { at, par }));
      }

      if (item.challenge !== undefined && typeof item.challenge !== 'boolean') {
        errors.push(tr('val.challengeBool', { at }));
      }

      // difficulty (optional for backward compatibility: defaults by world)
      const worldForDifficulty = (WORLD_IDS as number[]).includes(worldRaw as number)
        ? (worldRaw as WorldId)
        : 1;
      let difficulty: Difficulty = defaultDifficultyFor(worldForDifficulty);
      if (item.difficulty !== undefined) {
        if (!isInt(item.difficulty) || item.difficulty < 1 || item.difficulty > 4) {
          errors.push(tr('val.difficultyRange', { at }));
        } else {
          difficulty = item.difficulty as Difficulty;
        }
      }

      // solution
      const solution = hydrateSolution(item.solution, `${at}.solution`, errors, lang, tr);
      if (solution.length > 0) {
        const walk = (blocks: BlockNode[]) => {
          for (const block of blocks) {
            if (!tools.includes(block.kind)) {
              errors.push(tr('val.solutionTool', { at, kind: block.kind }));
            }
            if ((block.kind === 'if' || block.kind === 'while') && block.cond && !conditions.includes(block.cond)) {
              errors.push(tr('val.solutionCond', { at, cond: block.cond }));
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
        const sim = simulate(level, level.solution, lang);
        if (!sim.success) {
          warnings.push(tr('val.warnSolutionFails', { at, message: sim.finalMessage }));
        } else if (blocks > level.par || starsFor(level, level.solution) !== 3) {
          warnings.push(tr('val.warnSolutionStars', { at, blocks, par: level.par }));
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
 * together with a list of errors to report. `lang` localizes those messages only.
 */
export async function loadLevelsFromUrl(
  url = `${import.meta.env.BASE_URL ?? './'}levels.json`,
  fetcher: typeof fetch = fetch,
  lang: Lang = 'it',
): Promise<LevelsLoadResult> {
  const fallback = () => cloneData(BUILTIN_LEVELS);
  let raw: unknown;
  try {
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response.ok) {
      lastLoad = {
        data: fallback(),
        source: 'fallback',
        errors: [t(lang, 'val.readHttp', { url, status: response.status })],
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
      errors: [t(lang, 'val.readError', { url, detail })],
      warnings: [],
    };
    return lastLoad;
  }

  const parsed = validateLevelsData(raw, lang);
  if (!parsed.data) {
    lastLoad = {
      data: fallback(),
      source: 'fallback',
      errors: [
        t(lang, 'val.invalidUrl', { url }),
        ...parsed.errors.slice(0, 12),
        ...(parsed.errors.length > 12 ? [t(lang, 'val.moreErrors', { n: parsed.errors.length - 12 })] : []),
      ],
      warnings: parsed.warnings,
    };
    return lastLoad;
  }

  lastLoad = { data: parsed.data, source: 'runtime', errors: [], warnings: parsed.warnings };
  return lastLoad;
}

/* ----------------------------------------------------------------------------
 * English content overlay (public/levels.en.json)
 * The Italian files stay the source of truth; the overlay only supplies English
 * text for official content that a teacher has not edited.
 * ------------------------------------------------------------------------- */

export interface EnglishWorld {
  id: number;
  name: string;
  short: string;
  chapter: string;
  intro: string;
}

export interface EnglishConcept {
  title?: string;
  badge?: string;
  body?: string;
  snippet?: string;
}

export interface EnglishLevel {
  id: string;
  name?: string;
  chapter?: string;
  summary?: string;
  log?: string;
  objective?: string;
  concept?: EnglishConcept;
}

export interface EnglishLevels {
  version: number;
  story: { title?: string; epilogue?: string };
  worlds: EnglishWorld[];
  levels: EnglishLevel[];
}

function englishText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/** Validates the loose English overlay shape: every field is optional and unknown fields are ignored. */
export function validateEnglishOverlay(raw: unknown): EnglishLevels | null {
  if (!isRecord(raw)) return null;
  const storyRaw = isRecord(raw.story) ? raw.story : {};
  const story: EnglishLevels['story'] = {};
  const storyTitle = englishText(storyRaw.title);
  if (storyTitle) story.title = storyTitle;
  if (typeof storyRaw.epilogue === 'string' && storyRaw.epilogue.trim()) story.epilogue = storyRaw.epilogue;

  const worlds: EnglishWorld[] = [];
  if (Array.isArray(raw.worlds)) {
    for (const item of raw.worlds) {
      if (!isRecord(item) || !isInt(item.id) || item.id < 1 || item.id > 5) continue;
      const name = englishText(item.name);
      const short = englishText(item.short);
      const chapter = englishText(item.chapter);
      const intro = englishText(item.intro);
      if (!name || !short || !chapter || !intro) continue;
      worlds.push({ id: item.id, name, short, chapter, intro });
    }
  }

  const levels: EnglishLevel[] = [];
  if (Array.isArray(raw.levels)) {
    for (const item of raw.levels) {
      if (!isRecord(item) || !isText(item.id)) continue;
      const level: EnglishLevel = { id: item.id.trim() };
      for (const field of ['name', 'chapter', 'summary', 'log', 'objective'] as const) {
        const value = englishText(item[field]);
        if (value) level[field] = value;
      }
      if (isRecord(item.concept)) {
        const concept: EnglishConcept = {};
        for (const field of ['title', 'badge', 'body'] as const) {
          const value = englishText(item.concept[field]);
          if (value) concept[field] = value;
        }
        if (typeof item.concept.snippet === 'string' && item.concept.snippet.trim()) {
          concept.snippet = item.concept.snippet;
        }
        level.concept = concept;
      }
      levels.push(level);
    }
  }

  if (!story.title && !story.epilogue && worlds.length === 0 && levels.length === 0) return null;
  return { version: 1, story, worlds, levels };
}

function cloneEnglish(data: EnglishLevels): EnglishLevels {
  return JSON.parse(JSON.stringify(data)) as EnglishLevels;
}

export const BUILTIN_ENGLISH_LEVELS: EnglishLevels = (() => {
  const parsed = validateEnglishOverlay(fallbackEnJson);
  if (!parsed) throw new Error('Traduzioni inglesi predefinite non valide (public/levels.en.json)');
  return parsed;
})();

let englishOverlay: EnglishLevels = cloneEnglish(BUILTIN_ENGLISH_LEVELS);
let englishLevelById = new Map<string, EnglishLevel>();
let englishWorldById = new Map<number, EnglishWorld>();

function rebuildEnglishIndex(): void {
  englishLevelById = new Map(englishOverlay.levels.map((level) => [level.id, level]));
  englishWorldById = new Map(englishOverlay.worlds.map((world) => [world.id, world]));
}
rebuildEnglishIndex();

/** Replaces the active English overlay (runtime fetch, or bundled fallback on failure). */
export function applyEnglishOverlay(data: EnglishLevels): void {
  englishOverlay = cloneEnglish(data);
  rebuildEnglishIndex();
}

/**
 * Fetches levels.en.json and applies it. Returns an error description, or null on success.
 * The bundled overlay stays active when the request fails, so English never breaks the game.
 */
export async function loadEnglishOverlayFromUrl(
  url = `${import.meta.env.BASE_URL ?? './'}levels.en.json`,
  fetcher: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response.ok) return `HTTP ${response.status}`;
    const parsed = validateEnglishOverlay(await response.json());
    if (!parsed) return 'invalid content';
    applyEnglishOverlay(parsed);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Fetches the runtime files, validates them and applies the result (runtime or fallback). */
export async function bootstrapLevels(url?: string, lang: Lang = 'it'): Promise<LevelsLoadResult> {
  const result = await loadLevelsFromUrl(url, fetch, lang);
  applyLevelsData(result.data);
  const overlayUrl =
    url && /levels\.json(\?.*)?$/.test(url) ? url.replace(/levels\.json(\?.*)?$/, 'levels.en.json$1') : undefined;
  const overlayError = await loadEnglishOverlayFromUrl(overlayUrl);
  if (overlayError) {
    result.warnings = [...result.warnings, `levels.en.json: ${overlayError}. Using bundled English texts.`];
  }
  return result;
}

/* ----------------------------------------------------------------------------
 * Content localization (display-time only; the registry keeps authored texts)
 * ------------------------------------------------------------------------- */

const OFFICIAL_LEVELS = new Map(BUILTIN_LEVELS.levels.map((level) => [level.id, level]));
const OFFICIAL_WORLDS = new Map(BUILTIN_LEVELS.worlds.map((world) => [world.id, world]));

/** Official English text is used only while the Italian field is still the official, unedited one. */
function localizedField<T>(current: T, official: T | undefined, english: T | undefined): T {
  if (official !== undefined && current === official && english !== undefined && english !== '') return english;
  return current;
}

/** Returns the sector with its official texts translated when `lang` is English. Teacher edits win. */
export function localizeLevel(level: Level, lang: Lang): Level {
  if (lang === 'it') return level;
  const english = englishLevelById.get(level.id);
  const official = OFFICIAL_LEVELS.get(level.id);
  if (!english || !official) return level;
  const concept = level.concept;
  const officialConcept = official.concept;
  const englishConcept = english.concept;
  const nextConcept: LevelConcept = {
    title: localizedField(concept.title, officialConcept.title, englishConcept?.title),
    badge: localizedField(concept.badge, officialConcept.badge, englishConcept?.badge),
    body: localizedField(concept.body, officialConcept.body, englishConcept?.body),
  };
  // A removed snippet stays removed; an official snippet is translated when an English one exists.
  const snippet =
    concept.snippet === officialConcept.snippet
      ? (englishConcept?.snippet ?? concept.snippet)
      : concept.snippet;
  if (snippet !== undefined) nextConcept.snippet = snippet;
  return {
    ...level,
    name: localizedField(level.name, official.name, english.name),
    chapter: localizedField(level.chapter, official.chapter, english.chapter),
    summary: localizedField(level.summary, official.summary, english.summary),
    log: localizedField(level.log, official.log, english.log),
    objective: localizedField(level.objective, official.objective, english.objective),
    concept: nextConcept,
  };
}

/** Returns the world with its official texts translated when `lang` is English. */
export function localizeWorld(world: WorldInfo, lang: Lang): WorldInfo {
  if (lang === 'it') return world;
  const english = englishWorldById.get(world.id);
  const official = OFFICIAL_WORLDS.get(world.id);
  if (!english || !official) return world;
  return {
    ...world,
    name: localizedField(world.name, official.name, english.name),
    short: localizedField(world.short, official.short, english.short),
    chapter: localizedField(world.chapter, official.chapter, english.chapter),
    intro: localizedField(world.intro, official.intro, english.intro),
  };
}

/** Story title/epilogue in the requested language (official texts only; teacher edits win). */
export function localizeStory(lang: Lang): StoryInfo {
  const current = registry.story;
  if (lang === 'it') return { ...current };
  return {
    title: localizedField(current.title, BUILTIN_LEVELS.story.title, englishOverlay.story.title),
    epilogue: localizedField(current.epilogue, BUILTIN_LEVELS.story.epilogue, englishOverlay.story.epilogue),
  };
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

export function sectorLabel(level: Pick<Level, 'sector'>, lang: Lang = 'it'): string {
  const number = String(level.sector).padStart(2, '0');
  return lang === 'en' ? `Sector ${number}` : `Settore ${number}`;
}

/** Levels grouped by world, preserving original indexes; texts follow `lang`. */
export function levelsByWorld(
  lang: Lang = 'it',
): { world: WorldInfo; items: { level: Level; index: number }[] }[] {
  const worldList = WORLD_IDS.map((id) => WORLDS[id]).filter((world): world is WorldInfo => Boolean(world));
  return worldList.map((world) => ({
    world: localizeWorld(world, lang),
    items: LEVELS.map((level, index) => ({ level: localizeLevel(level, lang), index })).filter(
      ({ level }) => level.world === world.id,
    ),
  }));
}

/** Conditions worth showing in the sensor HUD for a level. */
export function sensorsForLevel(level: Level): { suFaro: boolean; davantiLibero: boolean } {
  const hasFaro = level.conditions.some((cond) => cond === 'su_faro' || cond === 'not_su_faro');
  const hasLibero = level.conditions.some((cond) => cond === 'davanti_libero' || cond === 'not_davanti_libero');
  return { suFaro: hasFaro, davantiLibero: hasLibero };
}
