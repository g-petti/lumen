import { COND_CODE, countBlocks } from './blocks';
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
  py: ReturnType<typeof generatePython>;
  frames: Frame[];
  state: SimState;
  actions: number;
  ops: number;
  halted: boolean;
  errorMessage: string;
  defs: Record<string, BlockNode>;
  callDepth: number;
}

/**
 * Runs the block program on the level and returns the complete trace.
 * The trace is pure data: stepping, pausing, highlighting and replays all
 * read from it, so no side effects can leak between runs.
 */
export function simulate(level: Level, program: Program): Simulation {
  const py = generatePython(program);
  const ctx: Ctx = {
    level,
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
    message: 'Sonda pronta. Avvia il programma.',
    tone: 'system',
    countsAsStep: false,
  });

  const lineOf = (blockId: string) => py.lineOfBlock[blockId] ?? null;

  const fail = (blockId: string, message: string) => {
    if (ctx.halted) return;
    ctx.halted = true;
    ctx.errorMessage = message;
    pushFrame(ctx, {
      kind: 'error',
      blockId,
      line: lineOf(blockId),
      message: `Errore: ${message}`,
      tone: 'error',
      countsAsStep: false,
    });
  };

  const tick = (blockId: string): boolean => {
    if (ctx.halted) return false;
    ctx.ops += 1;
    if (ctx.ops > MAX_OPS) {
      fail(blockId, 'troppi passi: il programma non termina o è troppo lungo.');
      return false;
    }
    return true;
  };

  const beginAction = (blockId: string): boolean => {
    if (ctx.halted) return false;
    if (ctx.actions >= MAX_ACTIONS) {
      fail(blockId, `troppi passi (massimo ${MAX_ACTIONS}): controlla i cicli.`);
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
      message: `${COND_CODE[cond]} → ${value ? 'vero' : 'falso'}`,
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
          fail(block.id, 'la sonda è arrivata sul bordo della piattaforma. Controlla la rotta.');
          return;
        }
        if (!beginAction(block.id)) return;
        ctx.state.probe = { ...ctx.state.probe, x: nx, y: ny };
        pushFrame(ctx, {
          kind: 'move',
          blockId: block.id,
          line: blockLine,
          message: `avanti() → (${nx}, ${ny})`,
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
          message: `gira_a_destra() → ora guarda ${DIR_INFO[next].label}`,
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
          message: `gira_a_sinistra() → ora guarda ${DIR_INFO[next].label}`,
          tone: 'info',
          countsAsStep: true,
        });
        return;
      }
      case 'accendi': {
        if (!tick(block.id) || !beginAction(block.id)) return;
        const index = beaconAt(ctx.level, ctx.state.probe.x, ctx.state.probe.y);
        if (index < 0) {
          pushFrame(ctx, {
            kind: 'light',
            blockId: block.id,
            line: blockLine,
            message: 'accendi() → nessun faro sotto la sonda',
            tone: 'warn',
            countsAsStep: true,
          });
        } else if (ctx.state.lit[index]) {
          pushFrame(ctx, {
            kind: 'light',
            blockId: block.id,
            line: blockLine,
            message: `accendi() → il faro ${index + 1} è già acceso`,
            tone: 'info',
            countsAsStep: true,
          });
        } else {
          ctx.state.lit = ctx.state.lit.map((value, i) => (i === index ? true : value));
          pushFrame(ctx, {
            kind: 'light',
            blockId: block.id,
            line: blockLine,
            message: `accendi() → faro ${index + 1} acceso (${litCount(ctx.state.lit)}/${ctx.level.beacons.length})`,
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
          message: 'def passo(): procedura registrata',
          tone: 'system',
          countsAsStep: false,
        });
        return;
      }
      case 'call': {
        if (!tick(block.id)) return;
        const definition = ctx.defs.passo;
        if (!definition) {
          fail(block.id, 'passo() non è ancora definita. Metti il blocco «Procedura» prima della chiamata.');
          return;
        }
        if (ctx.callDepth >= 40) {
          fail(block.id, 'troppi richiami annidati di passo(). Controlla la ricorsione.');
          return;
        }
        pushFrame(ctx, {
          kind: 'call',
          blockId: block.id,
          line: blockLine,
          message: 'passo() → eseguo la procedura',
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
        message: 'Tutti i fari sono accesi. Missione compiuta!',
        tone: 'ok',
        countsAsStep: false,
      });
    } else {
      const missing = ctx.level.beacons.length - litCount(ctx.state.lit);
      pushFrame(ctx, {
        kind: 'incomplete',
        blockId: null,
        message: `Missione incompleta: mancano ${missing} ${missing === 1 ? 'faro' : 'fari'}.`,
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
  data: Pick<Frame, 'kind' | 'blockId' | 'message' | 'tone' | 'countsAsStep'> & { line?: number | null },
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
  });
}

/** 3★ within par, 2★ within par2, 1★ for any working solution. */
export function starsFor(level: Level, program: Program): 1 | 2 | 3 {
  const blocks = countBlocks(program);
  if (blocks <= level.par) return 3;
  if (blocks <= level.par2) return 2;
  return 1;
}

export function formatFrameKind(kind: FrameKind): string {
  switch (kind) {
    case 'start':
      return 'Pronta';
    case 'check':
      return 'Verifica';
    case 'def':
      return 'Procedura';
    case 'call':
      return 'Chiamata';
    case 'success':
      return 'Completata';
    case 'incomplete':
      return 'Incompleta';
    case 'error':
      return 'Errore';
    default:
      return 'Azione';
  }
}
