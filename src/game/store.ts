import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  COND_IDS,
  TOOL_IDS,
  blockShortLabel,
  clampTimes,
  countBlocks,
  createBlock,
  findBlock,
  insertBlock,
  isContainer,
  moveBlock,
  newId,
  removeBlock,
  shiftBlock,
  updateBlock,
} from './blocks';
import { simulate, starsFor, type Frame, type Simulation } from './engine';
import { detectLanguage, normalizeLang, t, type DictKey, type Lang, type TParams } from './i18n';
import { LEVELS, WORLDS, getLevelsData, levelAt, localizeWorld } from './levels';
import type { BlockKind, BlockNode, CondId, Level, Program, ToolId, WorldInfo } from './types';

export const TEXT_SCALES = [0.9, 1, 1.1, 1.2, 1.3] as const;
export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

/** Id of the final sector: its first victory unlocks the epilogue. */
export const FINALE_ID = 's12-anello-finale';

export interface ProgressEntry {
  stars: number;
  bestBlocks: number | null;
  completed: boolean;
}

export interface Settings {
  leftW: number;
  rightW: number;
  pythonHidden: boolean;
  textScale: number;
  speed: Speed;
  /** Interface / blocks / Python language. Older saves without it fall back to Italian. */
  language: Lang;
}

export const DEFAULT_SETTINGS: Settings = {
  leftW: 322,
  rightW: 444,
  /** The Python panel starts closed: the eye button is the only hint. */
  pythonHidden: true,
  textScale: 1,
  speed: 1,
  language: 'it',
};

export type Playback = 'idle' | 'running' | 'paused' | 'done';
export type ModalKind = 'levels' | 'help' | 'editor' | null;

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'ok';
  action?: 'undo';
}

export interface DeletedSnapshot {
  levelId: string;
  program: Program;
  label: string;
  /** True when the snapshot is a whole cleared program (toast wording), false for a single block. */
  wholeProgram?: boolean;
}

export interface GameState {
  levelIndex: number;
  programs: Record<string, Program>;
  progress: Record<string, ProgressEntry>;
  settings: Settings;
  /** Opens the level editor (no longer unlocks anything: every sector is always free). */
  teacherMode: boolean;
  /** Worlds whose intro card has already been shown. */
  seenWorlds: number[];
  /** True once the guided first sector has been completed or skipped. */
  tutorialDone: boolean;
  /** True once the final celebration card of the guided sector has been shown. */
  tutorialCelebrated: boolean;

  // Transient execution state
  frames: Frame[];
  frameIndex: number;
  playback: Playback;
  simulation: Simulation | null;
  selectedBlockId: string | null;
  hoveredBlockId: string | null;
  showCompletion: boolean;
  showEpilogue: boolean;
  lastStars: number;
  worldCard: WorldInfo | null;
  modal: ModalKind;
  toast: ToastMessage | null;
  /** Last deleted content, available for a quick undo. */
  lastDeleted: DeletedSnapshot | null;

  // Navigation & UI
  loadLevel: (index: number) => boolean;
  openModal: (modal: ModalKind) => void;
  closeModal: () => void;
  closeEditor: () => void;
  notify: (text: string, tone?: ToastMessage['tone'], action?: ToastMessage['action']) => void;
  clearToast: (id: number) => void;
  toggleTeacherMode: () => void;
  ensureWorldIntro: () => void;
  dismissWorldCard: () => void;
  finishTutorial: () => void;
  markTutorialCelebrated: () => void;
  restartTutorial: () => void;

  // Settings
  patchSettings: (patch: Partial<Settings>) => void;
  setPanelWidth: (side: 'left' | 'right', width: number) => void;
  togglePython: (hidden?: boolean) => void;
  stepTextScale: (delta: -1 | 1) => void;
  setSpeed: (speed: Speed) => void;
  setLanguage: (lang: Lang) => void;

  // Program editing
  selectBlock: (id: string | null) => void;
  hoverBlock: (id: string | null) => void;
  addBlock: (kind: ToolId) => void;
  insertBlockAt: (kind: ToolId, parentId: string | null, index: number) => void;
  deleteBlock: (id: string) => void;
  undoDelete: () => void;
  moveBlockTo: (blockId: string, parentId: string | null, index: number) => void;
  shiftBlockBy: (id: string, delta: -1 | 1) => void;
  patchBlock: (id: string, patch: Partial<Pick<BlockNode, 'times' | 'cond'>>) => void;
  clearProgram: () => void;

  // Execution
  startRun: () => void;
  toggleRun: () => void;
  pauseRun: () => void;
  advanceFrame: () => boolean;
  stepForward: () => void;
  resetRun: () => void;
  closeCompletion: () => void;
  nextLevel: () => void;
}

let toastSeq = 0;

export const EMPTY_PROGRAM: Program = [];

export function programOf(state: Pick<GameState, 'programs' | 'levelIndex'>): Program {
  const level = levelAt(state.levelIndex);
  return state.programs[level.id] ?? EMPTY_PROGRAM;
}

export function currentLevel(state: Pick<GameState, 'levelIndex'>): Level {
  return levelAt(state.levelIndex);
}

export function totalStars(progress: Record<string, ProgressEntry>): number {
  return Object.values(progress).reduce((sum, entry) => sum + (entry.stars ?? 0), 0);
}

/** Keeps `<html lang>`, the tab title and the meta description in sync with the active language. */
export function applyDocumentLanguage(lang: Lang): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = t(lang, 'meta.titleSuffix');
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', t(lang, 'meta.description'));
}

function normalizeSettings(input: Partial<Settings> | undefined): Settings {
  const source = input ?? {};
  const merged = { ...DEFAULT_SETTINGS, ...source };
  merged.leftW = clamp(Number(merged.leftW) || DEFAULT_SETTINGS.leftW, 260, 520);
  merged.rightW = clamp(Number(merged.rightW) || DEFAULT_SETTINGS.rightW, 350, 620);
  const rawHidden = source.pythonHidden;
  merged.pythonHidden =
    typeof rawHidden === 'boolean'
      ? rawHidden
      : rawHidden === undefined || rawHidden === null
        ? DEFAULT_SETTINGS.pythonHidden
        : Boolean(rawHidden);
  const wantedScale = Number(merged.textScale);
  merged.textScale =
    TEXT_SCALES.find((value) => Math.abs(value - wantedScale) < 0.001) ?? DEFAULT_SETTINGS.textScale;
  merged.speed = (SPEEDS as readonly number[]).includes(Number(merged.speed))
    ? (Number(merged.speed) as Speed)
    : DEFAULT_SETTINGS.speed;
  merged.language = source.language === undefined ? DEFAULT_SETTINGS.language : normalizeLang(source.language);
  return merged;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const VALID_BLOCK_KINDS = new Set<string>(TOOL_IDS);

/**
 * Rebuilds a saved program from untrusted localStorage data.
 * Anything malformed is dropped instead of crashing the game on start.
 */
function sanitizeProgram(raw: unknown, seenIds = new Set<string>()): Program {
  if (!Array.isArray(raw)) return [];
  const out: Program = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (typeof record.kind !== 'string' || !VALID_BLOCK_KINDS.has(record.kind)) continue;
    const kind = record.kind as BlockKind;
    let id = typeof record.id === 'string' && record.id ? record.id : newId();
    if (seenIds.has(id)) id = newId();
    seenIds.add(id);
    const block: BlockNode = { id, kind };
    if (kind === 'repeat') block.times = clampTimes(Number(record.times) || 3);
    if (kind === 'if' || kind === 'while') {
      block.cond = COND_IDS.includes(record.cond as CondId) ? (record.cond as CondId) : 'su_faro';
    }
    if (isContainer(kind)) block.children = sanitizeProgram(record.children, seenIds);
    out.push(block);
  }
  return out;
}

function sanitizePrograms(raw: unknown): Record<string, Program> {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const out: Record<string, Program> = {};
  const seenIds = new Set<string>();
  for (const level of LEVELS) {
    if (!(level.id in source)) continue;
    const program = sanitizeProgram(source[level.id], seenIds);
    if (program.length > 0) out[level.id] = program;
  }
  return out;
}

function sanitizeProgress(raw: unknown): Record<string, ProgressEntry> {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const out: Record<string, ProgressEntry> = {};
  for (const level of LEVELS) {
    const entry = source[level.id];
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const stars = clamp(Math.round(Number(record.stars) || 0), 0, 3);
    const completed = Boolean(record.completed) || stars > 0;
    const bestRaw = Number(record.bestBlocks);
    const bestBlocks = record.bestBlocks != null && Number.isFinite(bestRaw) ? Math.max(0, Math.round(bestRaw)) : null;
    if (completed || bestBlocks != null) out[level.id] = { stars, bestBlocks, completed };
  }
  return out;
}

function freshRuntime() {
  return {
    frames: [] as Frame[],
    frameIndex: 0,
    playback: 'idle' as Playback,
    simulation: null as Simulation | null,
    showCompletion: false,
    showEpilogue: false,
    lastStars: 0,
    worldCard: null as WorldInfo | null,
    lastDeleted: null as DeletedSnapshot | null,
  };
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => {
      /** Replaces the program of the current level and invalidates any running trace. */
      const commitProgram = (program: Program, extra: Partial<GameState> = {}) => {
        const state = get();
        const level = currentLevel(state);
        set({
          programs: { ...state.programs, [level.id]: program },
          ...freshRuntime(),
          ...extra,
        });
      };

      const finishAt = (index: number, frames: Frame[]) => {
        const state = get();
        const frame = frames[index];
        const success = frame?.kind === 'success';
        const level = currentLevel(state);
        const program = programOf(state);
        let lastStars = 0;
        let showEpilogue = false;
        if (success) {
          lastStars = starsFor(level, program);
          const blocks = countBlocks(program);
          const previous = state.progress[level.id];
          showEpilogue = level.id === FINALE_ID && !previous?.completed;
          set({
            progress: {
              ...state.progress,
              [level.id]: {
                completed: true,
                stars: Math.max(previous?.stars ?? 0, lastStars),
                bestBlocks: previous?.bestBlocks == null ? blocks : Math.min(previous.bestBlocks, blocks),
              },
            },
          });
        }
        set({
          frameIndex: index,
          playback: 'done',
          showCompletion: success,
          showEpilogue,
          lastStars,
        });
      };

      /** Inserts a brand-new tool block at a specific slot (end of list by default). */
      const insertToolAt = (kind: ToolId, parentId: string | null, index: number) => {
        const state = get();
        const level = currentLevel(state);
        if (!level.tools.includes(kind)) return;
        const program = programOf(state);
        if (kind === 'def' && program.some((block) => block.kind === 'def')) {
          get().notify(t(state.settings.language, 'toast.duplicateProcedure'), 'warn');
          return;
        }
        if (parentId !== null) {
          const parent = findBlock(program, parentId);
          if (!parent || !isContainer(parent.block.kind) || kind === 'def') return;
        }
        const block = createBlock(kind);
        if ((kind === 'if' || kind === 'while') && level.conditions.length > 0) {
          block.cond = level.conditions[0];
        }
        const next = insertBlock(program, block, parentId, index);
        commitProgram(next, {
          selectedBlockId: block.id,
          hoveredBlockId: null,
        });
      };

      return {
        levelIndex: 0,
        programs: {},
        progress: {},
        settings: { ...DEFAULT_SETTINGS, language: detectLanguage() },
        teacherMode: false,
        seenWorlds: [],
        tutorialDone: false,
        tutorialCelebrated: false,
        ...freshRuntime(),
        selectedBlockId: null,
        hoveredBlockId: null,
        modal: null,
        toast: null,

        loadLevel: (index) => {
          if (index < 0 || index >= LEVELS.length) return false;
          set({
            levelIndex: index,
            ...freshRuntime(),
            selectedBlockId: null,
            hoveredBlockId: null,
            modal: null,
          });
          get().ensureWorldIntro();
          return true;
        },

        openModal: (modal) => set({ modal }),
        closeModal: () => set({ modal: null }),
        closeEditor: () => {
          set({
            levelIndex: clamp(get().levelIndex, 0, Math.max(0, LEVELS.length - 1)),
            ...freshRuntime(),
            selectedBlockId: null,
            hoveredBlockId: null,
            modal: null,
          });
          get().ensureWorldIntro();
        },

        notify: (text, tone = 'info', action) => {
          toastSeq += 1;
          set({ toast: { id: toastSeq, text, tone, action } });
        },
        clearToast: (id) => {
          if (get().toast?.id === id) set({ toast: null });
        },
        finishTutorial: () => set({ tutorialDone: true }),
        markTutorialCelebrated: () => set({ tutorialCelebrated: true }),
        restartTutorial: () => {
          const state = get();
          const first = LEVELS[0];
          set({
            tutorialDone: false,
            tutorialCelebrated: false,
            showCompletion: false,
            showEpilogue: false,
            modal: null,
            programs: first ? { ...state.programs, [first.id]: [] } : state.programs,
          });
          get().loadLevel(0);
          set({ worldCard: null });
        },
        toggleTeacherMode: () => {
          const next = !get().teacherMode;
          set({ teacherMode: next });
          get().notify(
            t(get().settings.language, next ? 'toast.teacherOn' : 'toast.teacherOff'),
            'info',
          );
        },

        ensureWorldIntro: () => {
          const state = get();
          if (state.worldCard) return;
          const level = currentLevel(state);
          if (state.seenWorlds.includes(level.world)) return;
          const world = WORLDS[level.world] ?? null;
          if (!world) return;
          set({
            worldCard: localizeWorld(world, state.settings.language),
            seenWorlds: [...state.seenWorlds, level.world],
          });
        },
        dismissWorldCard: () => set({ worldCard: null }),

        patchSettings: (patch) => {
          set({ settings: normalizeSettings({ ...get().settings, ...patch }) });
        },
        setPanelWidth: (side, width) => {
          const settings = get().settings;
          if (side === 'left') {
            set({ settings: { ...settings, leftW: clamp(Math.round(width), 260, 520) } });
          } else {
            set({ settings: { ...settings, rightW: clamp(Math.round(width), 350, 620) } });
          }
        },
        togglePython: (hidden) => {
          const current = get().settings.pythonHidden;
          const next = hidden ?? !current;
          if (next === current) return;
          set({ settings: { ...get().settings, pythonHidden: next } });
        },
        stepTextScale: (delta) => {
          const state = get();
          const index = TEXT_SCALES.findIndex((value) => Math.abs(value - state.settings.textScale) < 0.001);
          const safeIndex = index < 0 ? 1 : index;
          const next = clamp(safeIndex + delta, 0, TEXT_SCALES.length - 1);
          if (next === safeIndex) return;
          set({ settings: { ...state.settings, textScale: TEXT_SCALES[next] } });
        },
        setSpeed: (speed) => {
          if (!(SPEEDS as readonly number[]).includes(speed)) return;
          set({ settings: { ...get().settings, speed } });
        },
        setLanguage: (lang) => {
          const wanted = normalizeLang(lang);
          const state = get();
          if (state.settings.language === wanted) return;
          // Programs, stars and progress stay; only the last run/trace and its messages are cleared.
          set({
            settings: { ...state.settings, language: wanted },
            ...freshRuntime(),
            selectedBlockId: null,
            hoveredBlockId: null,
          });
          applyDocumentLanguage(wanted);
        },

        selectBlock: (id) => set({ selectedBlockId: id }),
        hoverBlock: (id) => set({ hoveredBlockId: id }),

        addBlock: (kind: ToolId) => {
          const program = programOf(get());
          insertToolAt(kind, null, program.length);
        },
        insertBlockAt: (kind, parentId, index) => insertToolAt(kind, parentId, index),
        deleteBlock: (id) => {
          const state = get();
          const level = currentLevel(state);
          const program = programOf(state);
          const loc = findBlock(program, id);
          if (!loc) return;
          const label = blockShortLabel(loc.block, state.settings.language);
          const { program: next, removed } = removeBlock(program, id);
          if (!removed) return;
          const selected = state.selectedBlockId;
          const keepSelection = selected !== null && selected !== id && Boolean(findBlock(next, selected));
          commitProgram(next, {
            selectedBlockId: keepSelection ? selected : null,
            hoveredBlockId: null,
            lastDeleted: { levelId: level.id, program, label, wholeProgram: false },
          });
          get().notify(t(state.settings.language, 'toast.blockDeleted', { label }), 'info', 'undo');
        },
        undoDelete: () => {
          const state = get();
          const snapshot = state.lastDeleted;
          if (!snapshot) return;
          const level = currentLevel(state);
          if (level.id !== snapshot.levelId) return;
          set({
            programs: { ...state.programs, [snapshot.levelId]: snapshot.program },
            ...freshRuntime(),
            selectedBlockId: null,
            hoveredBlockId: null,
          });
          get().notify(
            t(state.settings.language, snapshot.wholeProgram ? 'toast.programRestored' : 'toast.blockRestored'),
            'ok',
          );
        },
        moveBlockTo: (blockId, parentId, index) => {
          const state = get();
          const program = programOf(state);
          const next = moveBlock(program, blockId, parentId, index);
          if (!next) return;
          commitProgram(next, { selectedBlockId: blockId, hoveredBlockId: null });
        },
        shiftBlockBy: (id, delta) => {
          const state = get();
          const program = programOf(state);
          const next = shiftBlock(program, id, delta);
          if (!next) return;
          commitProgram(next, { selectedBlockId: id, hoveredBlockId: null });
        },
        patchBlock: (id, patch) => {
          const state = get();
          const program = programOf(state);
          const next = updateBlock(program, id, patch);
          commitProgram(next, { hoveredBlockId: null });
        },
        clearProgram: () => {
          const state = get();
          const level = currentLevel(state);
          const program = programOf(state);
          if (program.length === 0) return;
          commitProgram([], {
            selectedBlockId: null,
            hoveredBlockId: null,
            lastDeleted: { levelId: level.id, program, label: 'programma', wholeProgram: true },
          });
          get().notify(t(state.settings.language, 'toast.programCleared'), 'info', 'undo');
        },

        startRun: () => {
          const state = get();
          const program = programOf(state);
          if (program.length === 0) {
            get().notify(t(state.settings.language, 'toast.addBlockFirst'), 'warn');
            return;
          }
          const level = currentLevel(state);
          const simulation = simulate(level, program, state.settings.language);
          set({
            simulation,
            frames: simulation.frames,
            frameIndex: 0,
            playback: 'running',
            showCompletion: false,
            showEpilogue: false,
            hoveredBlockId: null,
          });
        },
        toggleRun: () => {
          const state = get();
          if (state.playback === 'running') {
            set({ playback: 'paused' });
          } else if (state.playback === 'paused') {
            set({ playback: 'running' });
          } else {
            get().startRun();
          }
        },
        pauseRun: () => {
          if (get().playback === 'running') set({ playback: 'paused' });
        },
        advanceFrame: () => {
          const state = get();
          if (state.playback !== 'running' && state.playback !== 'paused') return false;
          const frames = state.frames;
          const next = state.frameIndex + 1;
          if (frames.length === 0 || next >= frames.length) {
            if (frames.length > 0) finishAt(frames.length - 1, frames);
            return false;
          }
          if (next === frames.length - 1) {
            finishAt(next, frames);
            return false;
          }
          set({ frameIndex: next });
          return true;
        },
        stepForward: () => {
          const state = get();
          if (state.playback === 'done') return;
          if (state.playback === 'idle' || !state.simulation) {
            const program = programOf(state);
            if (program.length === 0) {
              get().notify(t(state.settings.language, 'toast.addBlockFirst'), 'warn');
              return;
            }
            const level = currentLevel(state);
            const simulation = simulate(level, program, state.settings.language);
            set({
              simulation,
              frames: simulation.frames,
              frameIndex: 0,
              playback: 'paused',
              showCompletion: false,
              showEpilogue: false,
              hoveredBlockId: null,
            });
          } else if (state.playback === 'running') {
            set({ playback: 'paused' });
          }
          get().advanceFrame();
        },
        resetRun: () => {
          set({ ...freshRuntime() });
        },
        closeCompletion: () => set({ showCompletion: false, showEpilogue: false }),
        nextLevel: () => {
          const state = get();
          const next = state.levelIndex + 1;
          set({ showCompletion: false, showEpilogue: false });
          if (next >= LEVELS.length) {
            set({ modal: 'levels' });
            return;
          }
          get().loadLevel(next);
        },
      };
    },
    {
      name: 'lumen-save-v1',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        levelIndex: state.levelIndex,
        programs: state.programs,
        progress: state.progress,
        settings: state.settings,
        teacherMode: state.teacherMode,
        seenWorlds: state.seenWorlds,
        tutorialDone: state.tutorialDone,
        tutorialCelebrated: state.tutorialCelebrated,
      }),
      migrate: (persisted, version) => {
        const incoming = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) {
          const migrated = { ...incoming };
          migrated.teacherMode = Boolean(incoming.unlockAll ?? incoming.teacherMode);
          delete migrated.unlockAll;
          return migrated;
        }
        return incoming;
      },
      merge: (persisted, current) => {
        const incoming = (persisted ?? {}) as Partial<GameState> & { unlockAll?: boolean };
        const levelIndex =
          typeof incoming.levelIndex === 'number'
            ? clamp(Math.round(incoming.levelIndex), 0, Math.max(0, LEVELS.length - 1))
            : current.levelIndex;
        const seenWorlds = Array.isArray(incoming.seenWorlds)
          ? Array.from(
              new Set(
                incoming.seenWorlds.filter(
                  (value): value is number => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5,
                ),
              ),
            )
          : [];
        return {
          ...current,
          ...incoming,
          levelIndex,
          programs: sanitizePrograms(incoming.programs),
          progress: sanitizeProgress(incoming.progress),
          // A brand-new player has no saved settings: keep the browser-detected language.
          settings:
            incoming.settings === undefined ? current.settings : normalizeSettings(incoming.settings),
          teacherMode: Boolean(incoming.teacherMode ?? incoming.unlockAll),
          seenWorlds,
          tutorialDone: Boolean(incoming.tutorialDone),
          tutorialCelebrated: Boolean(incoming.tutorialCelebrated),
          // transient fields always start clean
          ...freshRuntime(),
          selectedBlockId: null,
          hoveredBlockId: null,
          modal: null,
          toast: null,
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) applyDocumentLanguage(state.settings.language);
      },
    },
  ),
);

/** Convenience hook for components that need the active language and its translator. */
export function useI18n(): { lang: Lang; t: (key: DictKey, params?: TParams) => string } {
  const lang = useGame((state) => state.settings.language);
  // Keep the translator stable per language: effects and memos can safely depend on it.
  const translate = useCallback((key: DictKey, params?: TParams) => t(lang, key, params), [lang]);
  return { lang, t: translate };
}

/** Convenience hook for components that need the current level and its program. */
export function useCurrentLevel(): { level: Level; program: Program } {
  const levelIndex = useGame((state) => state.levelIndex);
  const programs = useGame((state) => state.programs);
  const level = levelAt(levelIndex);
  return { level, program: programs[level.id] ?? EMPTY_PROGRAM };
}

/** Editor helper: current data snapshot for export/editing. */
export function levelsSnapshot() {
  return getLevelsData();
}

export type { BlockKind };
