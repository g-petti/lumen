export type Dir = 'E' | 'S' | 'W' | 'N';

export type WorldId = 1 | 2 | 3 | 4 | 5;

/** Sector difficulty shown as filled dots on the map (1 Base · 2 Media · 3 Tosta · 4 Brutale). */
export type Difficulty = 1 | 2 | 3 | 4;

export type ActionId = 'avanti' | 'gira_a_destra' | 'gira_a_sinistra' | 'accendi';

export type CondId = 'su_faro' | 'davanti_libero' | 'not_su_faro' | 'not_davanti_libero';

export type ToolId = ActionId | 'repeat' | 'if' | 'while' | 'def' | 'call';

export type BlockKind = ToolId;

export interface BlockNode {
  id: string;
  kind: BlockKind;
  /** Only for `repeat` (1–10). */
  times?: number;
  /** Only for `if` / `while`. */
  cond?: CondId;
  /** Only for containers (`repeat`, `if`, `while`, `def`). */
  children?: BlockNode[];
}

export type Program = BlockNode[];

export interface LevelConcept {
  title: string;
  badge: string;
  body: string;
  snippet?: string;
}

export interface Level {
  id: string;
  /** 1-based sector number shown in the UI (derived from the order in levels.json). */
  sector: number;
  world: WorldId;
  name: string;
  chapter: string;
  summary: string;
  /** One diary line from the Prof. Netto shown in the map. */
  log: string;
  objective: string;
  concept: LevelConcept;
  tools: ToolId[];
  /** Conditions offered by `if` / `while` in this sector. */
  conditions: CondId[];
  tiles: [number, number][];
  start: { x: number; y: number; dir: Dir };
  beacons: [number, number][];
  /** 3 stars when the program uses at most `par` blocks. */
  par: number;
  /** 2 stars when the program uses at most `par2` blocks. */
  par2: number;
  /** 1 Base · 2 Media · 3 Tosta · 4 Brutale (dots on the map, chip in the objective). */
  difficulty: Difficulty;
  challenge?: boolean;
  /** Reference solution — used by tests, the "Prova soluzione" editor aid and validation. */
  solution: Program;
}

export interface WorldInfo {
  id: WorldId;
  name: string;
  short: string;
  chapter: string;
  /** Two-line intro card shown once when a world is visited for the first time. */
  intro: string;
  accent: string;
  /** Decorative orbit parameters in the SVG scene. */
  planet: { hue: string; hue2: string; ring: boolean };
}

export interface StoryInfo {
  title: string;
  epilogue: string;
}

export interface LevelsData {
  version: number;
  story: StoryInfo;
  worlds: WorldInfo[];
  levels: Level[];
}

/** Serializable block (no runtime ids), used by levels.json export. */
export interface StoredBlock {
  kind: BlockKind;
  times?: number;
  cond?: CondId;
  children?: StoredBlock[];
}
