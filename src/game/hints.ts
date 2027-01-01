import { blockShortLabel, findBlock, procedureName } from './blocks';
import { DIR_INFO, MAX_ACTIONS, dirLabel, litCount, tileKey, type Frame, type Simulation } from './engine';
import { t, type Lang } from './i18n';
import type { BlockKind, Level, Program } from './types';

/** A short, actionable explanation shown under the scene after a failed run. */
export interface RunDiagnosis {
  /** `error` stops the run on a faulty block; `incomplete` ends without lighting every beacon. Both are real failures. */
  reason: 'error' | 'incomplete';
  /** What happened. */
  summary: string;
  /** What to check or change, derived from the actual trace. */
  hint: string;
}

function hasKind(program: Program, kinds: readonly BlockKind[]): boolean {
  const visit = (list: Program): boolean =>
    list.some((block) => kinds.includes(block.kind) || visit(block.children ?? []));
  return visit(program);
}

/** True when the block sits (at any depth) inside a repeat/while body. */
function isInsideLoop(program: Program, blockId: string | null): boolean {
  if (!blockId) return false;
  let location = findBlock(program, blockId);
  let guard = 0;
  while (location?.parentId && guard < 64) {
    const parent = findBlock(program, location.parentId);
    if (!parent) break;
    if (parent.block.kind === 'repeat' || parent.block.kind === 'while') return true;
    location = parent;
    guard += 1;
  }
  return false;
}

function blockLabelAt(program: Program, blockId: string | null, fallback: string, lang: Lang): string {
  if (!blockId) return fallback;
  const block = findBlock(program, blockId)?.block;
  return block ? blockShortLabel(block, lang) : fallback;
}

function lineSuffix(line: number | null | undefined, lang: Lang): string {
  return line != null ? t(lang, 'hint.line', { line }) : '';
}

function diagnoseError(program: Program, simulation: Simulation, frame: Frame, lang: Lang): RunDiagnosis {
  const probe = frame.probe;
  const line = frame.line;
  const fallbackLabel = blockLabelAt(program, frame.blockId, t(lang, 'hint.reported'), lang);
  const proc = procedureName(lang);

  let hint: string;
  switch (frame.errorCode) {
    case 'off_tile': {
      const label = blockLabelAt(program, frame.blockId, t(lang, 'tool.avanti'), lang);
      const dir = dirLabel(probe.dir, lang).toLowerCase();
      const loopAdvice = t(lang, isInsideLoop(program, frame.blockId) ? 'hint.offTile.loop' : 'hint.offTile.plain');
      hint = t(lang, 'hint.offTile', {
        label,
        line: lineSuffix(line, lang),
        x: probe.x,
        y: probe.y,
        dir,
        advice: loopAdvice,
      });
      break;
    }
    case 'no_beacon': {
      const label = blockLabelAt(program, frame.blockId, t(lang, 'tool.accendi'), lang);
      const dir = dirLabel(probe.dir, lang).toLowerCase();
      const loopAdvice = isInsideLoop(program, frame.blockId) ? t(lang, 'hint.noBeacon.loop') : '';
      hint = t(lang, 'hint.noBeacon', {
        label,
        line: lineSuffix(line, lang),
        x: probe.x,
        y: probe.y,
        dir,
        advice: loopAdvice,
      });
      break;
    }
    case 'steps': {
      hint = t(lang, 'hint.steps', { max: MAX_ACTIONS, label: fallbackLabel, line: lineSuffix(line, lang) });
      break;
    }
    case 'ops': {
      hint = t(lang, 'hint.ops', { label: fallbackLabel, line: lineSuffix(line, lang) });
      break;
    }
    case 'missing_def': {
      hint = t(lang, 'hint.missingDef', { proc, line: lineSuffix(line, lang) });
      break;
    }
    case 'recursion': {
      hint = t(lang, 'hint.recursion', { proc });
      break;
    }
    default: {
      hint = t(lang, 'hint.generic', { label: fallbackLabel, line: lineSuffix(line, lang) });
    }
  }

  return { reason: 'error', summary: simulation.finalMessage, hint };
}

function nearestBeaconDistance(
  level: Level,
  from: { x: number; y: number },
  targets: { x: number; y: number }[],
): number | null {
  if (targets.length === 0) return null;
  const tiles = new Set(level.tiles.map(([x, y]) => tileKey(x, y)));
  const goals = new Set(targets.map((target) => tileKey(target.x, target.y)));
  const startKey = tileKey(from.x, from.y);
  if (goals.has(startKey)) return 0;

  const queue: { x: number; y: number; distance: number }[] = [{ x: from.x, y: from.y, distance: 0 }];
  const seen = new Set<string>([startKey]);
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    for (const info of Object.values(DIR_INFO)) {
      const nx = current.x + info.dx;
      const ny = current.y + info.dy;
      const key = tileKey(nx, ny);
      if (!tiles.has(key) || seen.has(key)) continue;
      if (goals.has(key)) return current.distance + 1;
      seen.add(key);
      queue.push({ x: nx, y: ny, distance: current.distance + 1 });
    }
  }
  return null;
}

function diagnoseIncomplete(
  level: Level,
  program: Program,
  simulation: Simulation,
  frame: Frame,
  lang: Lang,
): RunDiagnosis | null {
  const lit = frame.lit;
  const missing = level.beacons
    .map(([x, y], index) => ({ index, x, y }))
    .filter(({ index }) => !lit[index]);
  if (missing.length === 0) return null;

  const probe = frame.probe;
  const count = missing.length;
  const one = count === 1;
  const missingLabel = t(lang, one ? 'hint.missing.one' : 'hint.missing.many', { n: count });
  const verb = t(lang, one ? 'hint.verb.one' : 'hint.verb.many');
  const verbLower = t(lang, one ? 'hint.verbLower.one' : 'hint.verbLower.many');
  const summary = t(lang, 'hint.summary', {
    verb: verbLower,
    missing: missingLabel,
    lit: litCount(lit),
    total: level.beacons.length,
  });
  const missingByKey = new Map(missing.map((beacon) => [tileKey(beacon.x, beacon.y), beacon]));

  const make = (hint: string): RunDiagnosis => ({ reason: 'incomplete', summary, hint });

  if (!hasKind(program, ['accendi'])) {
    return make(t(lang, 'hint.noLightBlock'));
  }

  const finalOn = missingByKey.get(tileKey(probe.x, probe.y));
  if (finalOn) {
    return make(t(lang, 'hint.endsOnBeacon', { x: finalOn.x, y: finalOn.y }));
  }

  // Did the probe cross an unlit beacon earlier without switching it on?
  let lastVisited: { x: number; y: number } | null = null;
  for (const entry of simulation.frames) {
    const beacon = missingByKey.get(tileKey(entry.probe.x, entry.probe.y));
    if (beacon) lastVisited = beacon;
  }
  if (lastVisited) {
    return make(t(lang, 'hint.passesBeacon', { x: lastVisited.x, y: lastVisited.y }));
  }

  const ahead = DIR_INFO[probe.dir];
  const aheadBeacon = missingByKey.get(tileKey(probe.x + ahead.dx, probe.y + ahead.dy));
  if (aheadBeacon) {
    return make(t(lang, 'hint.aheadBeacon'));
  }

  if (litCount(lit) === 0) {
    return make(t(lang, 'hint.zeroLit'));
  }

  const distance = nearestBeaconDistance(level, probe, missing);
  const direction = dirLabel(probe.dir, lang).toLowerCase();
  const usesLoop = hasKind(program, ['repeat', 'while']);
  if (distance === 1) {
    return make(t(lang, 'hint.dist1', { verb, missing: missingLabel, dir: direction }));
  }
  if (distance != null && distance > 1) {
    const advice = t(lang, usesLoop ? 'hint.distN.loop' : 'hint.distN.plain');
    return make(
      t(lang, 'hint.distN', {
        verb,
        missing: missingLabel,
        n: distance,
        x: probe.x,
        y: probe.y,
        dir: direction,
        advice,
      }),
    );
  }
  return make(
    t(lang, 'hint.final', { verb, missing: missingLabel, x: probe.x, y: probe.y, dir: direction }),
  );
}

/**
 * Builds a short explanation + hint for a finished run. Returns null on success.
 * The hint is derived from the level layout and the real trace, so it also works
 * for sectors created or edited by teachers.
 */
export function diagnoseRun(
  level: Level,
  program: Program,
  simulation: Simulation,
  lang: Lang = 'it',
): RunDiagnosis | null {
  if (simulation.success || simulation.frames.length === 0) return null;
  const last = simulation.frames[simulation.frames.length - 1];
  if (simulation.outcome === 'error') return diagnoseError(program, simulation, last, lang);
  if (simulation.outcome === 'incomplete') return diagnoseIncomplete(level, program, simulation, last, lang);
  return null;
}
