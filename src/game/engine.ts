import { actionCode, condCode, countBlocks, procedureName } from './blocks';
import { t, type DictKey, type Lang } from './i18n';
import { generatePython } from './python';
import type { BlockNode, CondId, Dir, Level, Program } from './types';

export const MAX_ACTIONS = 400;
export const MAX_OPS = 4000;

export const DIR_INFO: Record<Dir, { dx: number; dy: number; right: Dir; left: Dir; label: string; short: string }> = {
  E: { dx: 1, dy: 0, right: 'S', left: 'N', label: 'Est', short: 'E' },
  S: { dx: 0, dy: 1, right: 'W', left: 'E', label: 'Sud', short: 'S' },
  W: { dx: -1, dy: 0, right: 'N', left: 'S', label: 'Ovest', short: 'O' },
  N: { dx: 0, dy: -1, right: 'E', left: 'W', label: 'Nord', short: 'N' },
};

/** Compass label in the requested language (Est/Sud/Ovest/Nord · East/South/West/North). */
export function dirLabel(dir: Dir, lang: Lang = 'it'): string {
  return t(lang, `dir.${dir}` as DictKey);
}

export interface ProbeState {
  x: number;
  y: number;
  dir: Dir;
}

export interface SimState {
  probe: ProbeState;
  lit: boolean[];
}

export type FrameKind =
  | 'start'
  | 'move'
  | 'turn'
  | 'light'
  | 'check'
  | 'def'
  | 'call'
  | 'error'
  | 'success'
  | 'incomplete';

export type Tone = 'info' | 'ok' | 'warn' | 'error' | 'system';

/** Structured cause of a runtime error, used to build targeted hints. */
export type ErrorCode = 'off_tile' | 'no_beacon' | 'steps' | 'ops' | 'missing_def' | 'recursion';

export interface Frame extends SimState {
  /** Index in the full trace (0 = initial state). */
  index: number;
  /** Block that generated this frame (for cross-highlighting), if any. */
  blockId: string | null;
  /** Python line mapped to the block, if any. */
  line: number | null;
  kind: FrameKind;
  message: string;
  /** Number of executed actions so far (checks, defs and calls don't count). */
  step: number;
  tone: Tone;
  countsAsStep: boolean;
  /** Only on error frames: which kind of failure stopped the run. */
  errorCode?: ErrorCode;
}

export type SimulationOutcome = 'success' | 'incomplete' | 'error';

export interface Simulation {
  frames: Frame[];
  totalSteps: number;
  outcome: SimulationOutcome;
  finalMessage: string;
  success: boolean;
}

export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function hasTile(level: Level, x: number, y: number): boolean {
  return level.tiles.some(([tx, ty]) => tx === x && ty === y);
}

export function beaconAt(level: Level, x: number, y: number): number {
  return level.beacons.findIndex(([bx, by]) => bx === x && by === y);
}

export function initialState(level: Level): SimState {
  return {
    probe: { ...level.start },
    lit: level.beacons.map(() => false),
  };
}

export function litCount(lit: boolean[]): number {
  return lit.reduce((total, value) => total + (value ? 1 : 0), 0);
}

export function allLit(lit: boolean[]): boolean {
  return lit.length > 0 && lit.every(Boolean);
}

/** Sensor readings at a given state. `su_faro()` is true only for an unlit beacon under the probe. */
export function evaluateCondition(cond: CondId, level: Level, state: SimState): boolean {
  const { probe, lit } = state;
  const ahead = DIR_INFO[probe.dir];
  const free = hasTile(level, probe.x + ahead.dx, probe.y + ahead.dy);
  const beacon = beaconAt(level, probe.x, probe.y);
  const onUnlit = beacon >= 0 && !lit[beacon];
  switch (cond) {
    case 'su_faro':
      return onUnlit;
    case 'davanti_libero':
      return free;
    case 'not_su_faro':
      return !onUnlit;
    case 'not_davanti_libero':
      return !free;
    default:
      return false;
  }
}

interface Ctx {
  level: Level;
  lang: Lang;
  py: ReturnType<typeof generatePython>;
  frames: Frame[];
  state: SimState;
  actions: number;
  ops: number;
  halted: boolean;
  errorMessage: string;
  errorCode?: ErrorCode;
  defs: Record<string, BlockNode>;
  callDepth: number;
}

/**
 * Runs the block program on the level and returns the complete trace.
 * The trace is pure data: stepping, pausing, highlighting and replays all
 * read from it, so no side effects can leak between runs.
 */
export function simulate(level: Level, program: Program, lang: Lang = 'it'): Simulation {
  const py = generatePython(program, lang);
  const proc = procedureName(lang);
  const ctx: Ctx = {
    level,
    lang,
    py,
    frames: [],
    state: initialState(level),
    actions: 0,
    ops: 0,
    halted: false,
    errorMessage: '',
    defs: {},
    callDepth: 0,
  };

  pushFrame(ctx, {
    kind: 'start',
    blockId: null,
    message: t(lang, 'engine.start'),
    tone: 'system',
    countsAsStep: false,
  });

  const lineOf = (blockId: string) => py.lineOfBlock[blockId] ?? null;

  const fail = (blockId: string, message: string, errorCode: ErrorCode) => {
    if (ctx.halted) return;
    ctx.halted = true;
    ctx.errorMessage = message;
    ctx.errorCode = errorCode;
    pushFrame(ctx, {
      kind: 'error',
      blockId,
      line: lineOf(blockId),
      message: t(lang, 'engine.errorPrefix', { message }),
      tone: 'error',
      countsAsStep: false,
      errorCode,
    });
  };

  const tick = (blockId: string): boolean => {
    if (ctx.halted) return false;
    ctx.ops += 1;
    if (ctx.ops > MAX_OPS) {
      fail(blockId, t(lang, 'engine.tooManyOps'), 'ops');
      return false;
    }
    return true;
  };

  const beginAction = (blockId: string): boolean => {
    if (ctx.halted) return false;
    if (ctx.actions >= MAX_ACTIONS) {
      fail(blockId, t(lang, 'engine.tooManySteps', { max: MAX_ACTIONS }), 'steps');
      return false;
    }
    ctx.actions += 1;
    return true;
  };

  const evalCond = (blockId: string, cond: CondId, indentLine: number | null): boolean => {
    if (!tick(blockId)) return false;
    const value = evaluateCondition(cond, ctx.level, ctx.state);
    pushFrame(ctx, {
      kind: 'check',
      blockId,
      line: indentLine,
      message: t(lang, 'engine.check', {
        code: condCode(cond, lang),
        value: t(lang, value ? 'engine.true' : 'engine.false'),
      }),
      tone: value ? 'ok' : 'info',
      countsAsStep: false,
    });
    return value && !ctx.halted;
  };

  const execList = (list: Program) => {
    for (const block of list) {
      if (ctx.halted) return;
      runBlock(block);
    }
  };

  const runBlock = (block: BlockNode) => {
    if (ctx.halted) return;
    const blockLine = lineOf(block.id);
    switch (block.kind) {
      case 'avanti': {
        if (!tick(block.id)) return;
        const info = DIR_INFO[ctx.state.probe.dir];
        const nx = ctx.state.probe.x + info.dx;
        const ny = ctx.state.probe.y + info.dy;
        if (!hasTile(ctx.level, nx, ny)) {
          fail(block.id, t(lang, 'engine.offTile'), 'off_tile');
          return;
        }
        if (!beginAction(block.id)) return;
        ctx.state.probe = { ...ctx.state.probe, x: nx, y: ny };
        pushFrame(ctx, {
          kind: 'move',
          blockId: block.id,
          line: blockLine,
          message: t(lang, 'engine.move', { code: actionCode('avanti', lang), x: nx, y: ny }),
          tone: 'info',
          countsAsStep: true,
        });
        return;
      }
      case 'gira_a_destra': {
        if (!tick(block.id) || !beginAction(block.id)) return;
        const next = DIR_INFO[ctx.state.probe.dir].right;
        ctx.state.probe = { ...ctx.state.probe, dir: next };
        pushFrame(ctx, {
          kind: 'turn',
          blockId: block.id,
          line: blockLine,
          message: t(lang, 'engine.turn', { code: actionCode('gira_a_destra', lang), dir: dirLabel(next, lang) }),
          tone: 'info',
          countsAsStep: true,
        });
        return;
      }
      case 'gira_a_sinistra': {
        if (!tick(block.id) || !beginAction(block.id)) return;
        const next = DIR_INFO[ctx.state.probe.dir].left;
        ctx.state.probe = { ...ctx.state.probe, dir: next };
        pushFrame(ctx, {
          kind: 'turn',
          blockId: block.id,
          line: blockLine,
          message: t(lang, 'engine.turn', { code: actionCode('gira_a_sinistra', lang), dir: dirLabel(next, lang) }),
          tone: 'info',
          countsAsStep: true,
        });
        return;
      }
      case 'accendi': {
        if (!tick(block.id)) return;
        const index = beaconAt(ctx.level, ctx.state.probe.x, ctx.state.probe.y);
        if (index < 0) {
          fail(block.id, t(lang, 'engine.noBeacon'), 'no_beacon');
          return;
        }
        if (!beginAction(block.id)) return;
        if (ctx.state.lit[index]) {
          pushFrame(ctx, {
            kind: 'light',
            blockId: block.id,
            line: blockLine,
            message: t(lang, 'engine.alreadyLit', { code: actionCode('accendi', lang), n: index + 1 }),
            tone: 'info',
            countsAsStep: true,
          });
        } else {
          ctx.state.lit = ctx.state.lit.map((value, i) => (i === index ? true : value));
          pushFrame(ctx, {
            kind: 'light',
            blockId: block.id,
            line: blockLine,
            message: t(lang, 'engine.lit', {
              code: actionCode('accendi', lang),
              n: index + 1,
              lit: litCount(ctx.state.lit),
              total: ctx.level.beacons.length,
            }),
            tone: 'ok',
            countsAsStep: true,
          });
        }
        return;
      }
      case 'repeat': {
        if (!tick(block.id)) return;
        const times = Math.max(1, Math.min(10, Math.round(block.times ?? 1)));
        for (let i = 0; i < times; i += 1) {
          execList(block.children ?? []);
          if (ctx.halted) return;
        }
        return;
      }
      case 'if': {
        const cond = block.cond ?? 'su_faro';
        if (evalCond(block.id, cond, blockLine)) {
          execList(block.children ?? []);
        }
        return;
      }
      case 'while': {
        const cond = block.cond ?? 'su_faro';
        // Every iteration performs at least one tick (the condition check),
        // so infinite loops are stopped by MAX_OPS even with an empty body.
        while (evalCond(block.id, cond, blockLine)) {
          execList(block.children ?? []);
          if (ctx.halted) return;
        }
        return;
      }
      case 'def': {
        if (!tick(block.id)) return;
        ctx.defs.passo = block;
        pushFrame(ctx, {
          kind: 'def',
          blockId: block.id,
          line: blockLine,
          message: t(lang, 'engine.def', { procDef: t(lang, 'proc.def') }),
          tone: 'system',
          countsAsStep: false,
        });
        return;
      }
      case 'call': {
        if (!tick(block.id)) return;
        const definition = ctx.defs.passo;
        if (!definition) {
          fail(block.id, t(lang, 'engine.missingDef', { proc }), 'missing_def');
          return;
        }
        if (ctx.callDepth >= 40) {
          fail(block.id, t(lang, 'engine.recursion', { proc }), 'recursion');
          return;
        }
        pushFrame(ctx, {
          kind: 'call',
          blockId: block.id,
          line: blockLine,
          message: t(lang, 'engine.call', { proc }),
          tone: 'system',
          countsAsStep: false,
        });
        ctx.callDepth += 1;
        execList(definition.children ?? []);
        ctx.callDepth -= 1;
        return;
      }
      default:
        return;
    }
  };

  if (program.length > 0) {
    execList(program);
  }

  if (!ctx.halted) {
    if (allLit(ctx.state.lit)) {
      pushFrame(ctx, {
        kind: 'success',
        blockId: null,
        message: t(lang, 'engine.success'),
        tone: 'ok',
        countsAsStep: false,
      });
    } else {
      const missing = ctx.level.beacons.length - litCount(ctx.state.lit);
      pushFrame(ctx, {
        kind: 'incomplete',
        blockId: null,
        message: t(lang, missing === 1 ? 'engine.incomplete.one' : 'engine.incomplete.many', {
          n: missing,
          unit: t(lang, missing === 1 ? 'engine.unit.one' : 'engine.unit.many'),
        }),
        tone: 'warn',
        countsAsStep: false,
      });
    }
  }

  const last = ctx.frames[ctx.frames.length - 1];
  const outcome: SimulationOutcome =
    last.kind === 'success' ? 'success' : last.kind === 'error' ? 'error' : 'incomplete';

  return {
    frames: ctx.frames,
    totalSteps: ctx.actions,
    outcome,
    finalMessage: last.message,
    success: outcome === 'success',
  };
}

function pushFrame(
  ctx: Ctx,
  data: Pick<Frame, 'kind' | 'blockId' | 'message' | 'tone' | 'countsAsStep'> & {
    line?: number | null;
    errorCode?: ErrorCode;
  },
) {
  ctx.frames.push({
    index: ctx.frames.length,
    probe: { ...ctx.state.probe },
    lit: [...ctx.state.lit],
    blockId: data.blockId,
    line: data.line ?? null,
    kind: data.kind,
    message: data.message,
    step: ctx.actions,
    tone: data.tone,
    countsAsStep: data.countsAsStep,
    ...(data.errorCode ? { errorCode: data.errorCode } : {}),
  });
}

/** 3★ within par, 2★ within par2, 1★ for any working solution. */
export function starsFor(level: Level, program: Program): 1 | 2 | 3 {
  const blocks = countBlocks(program);
  if (blocks <= level.par) return 3;
  if (blocks <= level.par2) return 2;
  return 1;
}

export function formatFrameKind(kind: FrameKind, lang: Lang = 'it'): string {
  switch (kind) {
    case 'start':
    case 'check':
    case 'def':
    case 'call':
    case 'success':
    case 'incomplete':
    case 'error':
      return t(lang, `frameKind.${kind}` as DictKey);
    default:
      return t(lang, 'frameKind.action');
  }
}
