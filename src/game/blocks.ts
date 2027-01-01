import { t, type DictKey, type Lang } from './i18n';
import type { ActionId, BlockKind, BlockNode, CondId, Program, ToolId } from './types';

export const ACTIONS: ActionId[] = ['avanti', 'accendi', 'gira_a_destra', 'gira_a_sinistra'];

export const TOOL_IDS: ToolId[] = [
  'avanti',
  'accendi',
  'gira_a_destra',
  'gira_a_sinistra',
  'repeat',
  'if',
  'while',
  'def',
  'call',
];

export const COND_IDS: CondId[] = ['su_faro', 'davanti_libero', 'not_su_faro', 'not_davanti_libero'];

export const ACTION_CODE: Record<ActionId, string> = {
  avanti: 'avanti()',
  accendi: 'accendi()',
  gira_a_destra: 'gira_a_destra()',
  gira_a_sinistra: 'gira_a_sinistra()',
};

export const COND_CODE: Record<CondId, string> = {
  su_faro: 'su_faro()',
  davanti_libero: 'davanti_libero()',
  not_su_faro: 'not su_faro()',
  not_davanti_libero: 'not davanti_libero()',
};

/** A condition is displayed as two short pieces: what the probe looks at and which result it expects. */
export type CondContext = 'davanti' | 'faro';
export type CondOutcome = 'libero' | 'bloccato' | 'presente' | 'assente';

export const COND_CONTEXTS: CondContext[] = ['davanti', 'faro'];
export const COND_OUTCOMES: CondOutcome[] = ['libero', 'bloccato', 'presente', 'assente'];

export const COND_CONTEXT_LABEL: Record<CondContext, string> = {
  davanti: 'davanti',
  faro: 'il faro',
};

export const COND_OUTCOME_LABEL: Record<CondOutcome, string> = {
  libero: 'libero',
  bloccato: 'bloccato',
  presente: 'c’è',
  assente: 'non c’è',
};

const COND_PARTS: Record<CondId, { context: CondContext; outcome: CondOutcome }> = {
  su_faro: { context: 'faro', outcome: 'presente' },
  davanti_libero: { context: 'davanti', outcome: 'libero' },
  not_su_faro: { context: 'faro', outcome: 'assente' },
  not_davanti_libero: { context: 'davanti', outcome: 'bloccato' },
};

/** Splits a stored condition id into the two short words shown on the block. */
export function condParts(cond: CondId): { context: CondContext; outcome: CondOutcome } {
  return COND_PARTS[cond] ?? COND_PARTS.su_faro;
}

/** Joins the two short words back into the stored condition id (null for an impossible pair). */
export function condIdFor(context: CondContext, outcome: CondOutcome): CondId | null {
  const found = (Object.keys(COND_PARTS) as CondId[]).find(
    (cond) => COND_PARTS[cond].context === context && COND_PARTS[cond].outcome === outcome,
  );
  return found ?? null;
}

function condPool(allowed: readonly CondId[], current?: CondId): CondId[] {
  return current && !allowed.includes(current) ? [...allowed, current] : [...allowed];
}

/** Contexts offered by a level; the current condition stays available even after a level edit. */
export function condContextsFor(allowed: readonly CondId[], current?: CondId): CondContext[] {
  const pool = condPool(allowed, current);
  const contexts = COND_CONTEXTS.filter((context) => pool.some((cond) => condParts(cond).context === context));
  return contexts.length > 0 ? contexts : [condParts(current ?? 'su_faro').context];
}

/** Outcomes offered for a context; never empty, so the capsule always shows a valid word. */
export function condOutcomesFor(allowed: readonly CondId[], context: CondContext, current?: CondId): CondOutcome[] {
  const pool = condPool(allowed, current);
  const outcomes = COND_OUTCOMES.filter((outcome) =>
    pool.some((cond) => {
      const parts = condParts(cond);
      return parts.context === context && parts.outcome === outcome;
    }),
  );
  return outcomes.length > 0 ? outcomes : [condParts(current ?? 'su_faro').outcome];
}

/** Picks the condition for a context, keeping the outcome when the new context supports it. */
export function condForSelection(
  allowed: readonly CondId[],
  context: CondContext,
  preferredOutcome?: CondOutcome,
  current?: CondId,
): CondId | null {
  const outcomes = condOutcomesFor(allowed, context, current);
  const outcome = preferredOutcome && outcomes.includes(preferredOutcome) ? preferredOutcome : outcomes[0];
  return condIdFor(context, outcome);
}

/** Two-word label with a separator, used in the teacher editor checkboxes. */
export function conditionDotLabel(cond: CondId, lang: Lang = 'it'): string {
  const parts = condParts(cond);
  return `${condContextLabel(parts.context, lang)} · ${condOutcomeLabel(parts.outcome, lang)}`;
}

/** Compact label for ARIA labels, drag ghosts, toasts and the teacher editor. */
export const COND_LABEL: Record<CondId, string> = {
  su_faro: `${COND_CONTEXT_LABEL.faro} ${COND_OUTCOME_LABEL.presente}`,
  davanti_libero: `${COND_CONTEXT_LABEL.davanti} ${COND_OUTCOME_LABEL.libero}`,
  not_su_faro: `${COND_CONTEXT_LABEL.faro} ${COND_OUTCOME_LABEL.assente}`,
  not_davanti_libero: `${COND_CONTEXT_LABEL.davanti} ${COND_OUTCOME_LABEL.bloccato}`,
};

/** Short labels for the blocks and the palette (icon + short word). */
export const TOOL_LABEL: Record<ToolId, string> = {
  avanti: 'Avanti',
  accendi: 'Accendi',
  gira_a_destra: 'Gira a destra',
  gira_a_sinistra: 'Gira a sinistra',
  repeat: 'Ripeti',
  if: 'Se',
  while: 'Finché',
  def: 'Procedura',
  call: 'Passo',
};

export const TOOL_TITLE: Record<ToolId, string> = {
  avanti: 'Avanti — un passo in avanti',
  accendi: 'Accendi — accende il faro sotto la sonda',
  gira_a_destra: 'Gira a destra — 90° verso destra',
  gira_a_sinistra: 'Gira a sinistra — 90° verso sinistra',
  repeat: 'Ripeti — ripete i blocchi interni',
  if: 'Se — esegue i blocchi interni solo se la condizione è vera',
  while: 'Finché — ripete i blocchi interni mentre la condizione è vera',
  def: 'Procedura — definisce il gesto «Passo»',
  call: 'Passo — esegue la procedura',
};

export const TOOL_COLOR: Record<ToolId, 'blue' | 'amber' | 'violet' | 'teal'> = {
  avanti: 'blue',
  accendi: 'amber',
  gira_a_destra: 'blue',
  gira_a_sinistra: 'blue',
  repeat: 'violet',
  if: 'teal',
  while: 'teal',
  def: 'violet',
  call: 'violet',
};

let idCounter = 0;

/** Creates a short, collision-safe id (also usable outside React). */
export function newId(prefix = 'b'): string {
  idCounter += 1;
  const salt = Math.floor(Math.random() * 0xffffff).toString(36);
  return `${prefix}_${idCounter.toString(36)}${salt}`;
}

export function isContainer(kind: BlockKind): boolean {
  return kind === 'repeat' || kind === 'if' || kind === 'while' || kind === 'def';
}

export function createBlock(kind: BlockKind): BlockNode {
  const block: BlockNode = { id: newId(), kind };
  if (kind === 'repeat') {
    block.times = 3;
    block.children = [];
  } else if (kind === 'if' || kind === 'while') {
    block.cond = 'su_faro';
    block.children = [];
  } else if (kind === 'def') {
    block.children = [];
  }
  return block;
}

export function cloneBlock(block: BlockNode, freshIds = true): BlockNode {
  const copy: BlockNode = { id: freshIds ? newId() : block.id, kind: block.kind };
  if (block.times !== undefined) copy.times = block.times;
  if (block.cond !== undefined) copy.cond = block.cond;
  if (block.children) copy.children = block.children.map((child) => cloneBlock(child, freshIds));
  return copy;
}

export function cloneProgram(program: Program, freshIds = false): Program {
  return program.map((block) => cloneBlock(block, freshIds));
}

/** Total number of blocks, including containers and nested blocks. */
export function countBlocks(program: Program): number {
  let total = 0;
  const visit = (list: Program) => {
    for (const block of list) {
      total += 1;
      if (block.children) visit(block.children);
    }
  };
  visit(program);
  return total;
}

export interface BlockLocation {
  block: BlockNode;
  /** Parent block id, or null when the block lives at the root of the program. */
  parentId: string | null;
  index: number;
  list: Program;
}

export function findBlock(program: Program, id: string): BlockLocation | null {
  const visit = (list: Program, parentId: string | null): BlockLocation | null => {
    for (let i = 0; i < list.length; i += 1) {
      const block = list[i];
      if (block.id === id) return { block, parentId, index: i, list };
      if (block.children) {
        const found = visit(block.children, block.id);
        if (found) return found;
      }
    }
    return null;
  };
  return visit(program, null);
}

/** True when `ancestor` is `id` itself or contains it (at any depth). */
export function containsBlock(ancestor: BlockNode, id: string): boolean {
  if (ancestor.id === id) return true;
  return (ancestor.children ?? []).some((child) => containsBlock(child, id));
}

/** True when `parentId` is inside the subtree rooted at `blockId` (or equals it). */
export function isTargetInside(program: Program, blockId: string, parentId: string | null): boolean {
  if (parentId === null) return false;
  if (parentId === blockId) return true;
  const source = findBlock(program, blockId);
  if (!source) return false;
  let cursor: BlockLocation | null = findBlock(program, parentId);
  while (cursor) {
    if (cursor.block.id === blockId) return true;
    cursor = cursor.parentId ? findBlock(program, cursor.parentId) : null;
  }
  return false;
}

export function removeBlock(program: Program, id: string): { program: Program; removed: BlockNode | null } {
  const copy = cloneProgram(program);
  const removeFrom = (list: Program): BlockNode | null => {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].id === id) {
        const [removed] = list.splice(i, 1);
        return removed;
      }
      const children = list[i].children;
      if (children) {
        const removed = removeFrom(children);
        if (removed) return removed;
      }
    }
    return null;
  };
  const removed = removeFrom(copy);
  return { program: copy, removed };
}

/**
 * Inserts `block` into the program at the given slot.
 * `parentId === null` targets the root list; otherwise the children of that container.
 */
export function insertBlock(program: Program, block: BlockNode, parentId: string | null, index: number): Program {
  const copy = cloneProgram(program);
  if (parentId === null) {
    const at = clampIndex(index, copy.length);
    copy.splice(at, 0, cloneBlock(block, false));
    return copy;
  }
  const parent = findBlock(copy, parentId);
  if (!parent || !isContainer(parent.block.kind)) return copy;
  if (!parent.block.children) parent.block.children = [];
  const at = clampIndex(index, parent.block.children.length);
  parent.block.children.splice(at, 0, cloneBlock(block, false));
  return copy;
}

function clampIndex(index: number, length: number): number {
  if (!Number.isFinite(index)) return length;
  return Math.max(0, Math.min(length, Math.round(index)));
}

/**
 * Moves a block to a new slot. Returns `null` when the move is invalid
 * (unknown block, dropping a container inside itself, procedure nested in a container).
 * The target index refers to the list *before* the block is removed.
 */
export function moveBlock(program: Program, blockId: string, parentId: string | null, index: number): Program | null {
  const source = findBlock(program, blockId);
  if (!source) return null;
  if (parentId !== null) {
    const targetParent = findBlock(program, parentId);
    if (!targetParent || !isContainer(targetParent.block.kind)) return null;
    if (source.block.kind === 'def') return null;
  }
  if (isTargetInside(program, blockId, parentId)) return null;
  let nextIndex = clampIndex(index, parentId === null ? countTopLevel(program) : (findBlock(program, parentId)?.block.children?.length ?? 0));
  if (source.parentId === parentId && source.index < nextIndex) nextIndex -= 1;
  const { program: without, removed } = removeBlock(program, blockId);
  if (!removed) return null;
  return insertBlock(without, removed, parentId, nextIndex);
}

function countTopLevel(program: Program): number {
  return program.length;
}

/** Returns true when both slots describe the same position (i.e. the move is a no-op). */
export function isSameSlot(program: Program, blockId: string, parentId: string | null, index: number): boolean {
  const source = findBlock(program, blockId);
  if (!source) return false;
  if (source.parentId !== parentId) return false;
  return index === source.index || index === source.index + 1;
}

/** Immutably patches a block by id. */
export function updateBlock(program: Program, id: string, patch: Partial<Pick<BlockNode, 'times' | 'cond'>>): Program {
  const copy = cloneProgram(program);
  const target = findBlock(copy, id);
  if (!target) return copy;
  if (patch.times !== undefined) target.block.times = clampTimes(patch.times);
  if (patch.cond !== undefined) target.block.cond = patch.cond;
  return copy;
}

export function clampTimes(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(10, Math.round(value)));
}

/** Moves a block up or down inside its current list. Returns null when it cannot move. */
export function shiftBlock(program: Program, id: string, delta: -1 | 1): Program | null {
  const loc = findBlock(program, id);
  if (!loc) return null;
  const nextIndex = loc.index + delta;
  if (nextIndex < 0 || nextIndex >= loc.list.length) return null;
  // The target slot is expressed in the list *before* removal: moving down = index + 2.
  const slot = delta === -1 ? loc.index - 1 : loc.index + 2;
  return moveBlock(program, id, loc.parentId, slot);
}

/** Friendly label shown on block surfaces, drag ghosts and ARIA labels. */
export function blockShortLabel(block: BlockNode, lang: Lang = 'it'): string {
  switch (block.kind) {
    case 'repeat':
      return `${toolLabel('repeat', lang)} ${block.times ?? 1}`;
    case 'if':
      return `${toolLabel('if', lang)} ${condLabel(block.cond ?? 'su_faro', lang)}`;
    case 'while':
      return `${toolLabel('while', lang)} ${condLabel(block.cond ?? 'su_faro', lang)}`;
    default:
      return toolLabel(block.kind, lang);
  }
}

export type { DictKey };

/** Short label of a tool block in the given language. */
export function toolLabel(tool: ToolId, lang: Lang = 'it'): string {
  return t(lang, `tool.${tool}` as DictKey);
}

/** Tooltip describing a tool block. */
export function toolTitle(tool: ToolId, lang: Lang = 'it'): string {
  return t(lang, `toolTitle.${tool}` as DictKey);
}

export function condContextLabel(context: CondContext, lang: Lang = 'it'): string {
  return t(lang, `condCtx.${context}` as DictKey);
}

export function condOutcomeLabel(outcome: CondOutcome, lang: Lang = 'it'): string {
  return t(lang, `condOut.${outcome}` as DictKey);
}

/** Full condition label ("il faro c’è" / "beacon on"). */
export function condLabel(cond: CondId, lang: Lang = 'it'): string {
  return t(lang, `cond.${cond}` as DictKey);
}

/** Python action statement for a block kind, e.g. `forward()` in English. */
export function actionCode(action: ActionId, lang: Lang = 'it'): string {
  return t(lang, `code.${action}` as DictKey);
}

/** Python condition expression for a condition id. */
export function condCode(cond: CondId, lang: Lang = 'it'): string {
  return t(lang, `codeCond.${cond}` as DictKey);
}

/** Name of the procedure in the given language (`passo` / `step`); internal ids stay unchanged. */
export function procedureName(lang: Lang = 'it'): string {
  return t(lang, 'proc.name');
}

/** Python-ish label used in the Python panel map card and accessible names. */
export function blockDisplayName(block: BlockNode, lang: Lang = 'it'): string {
  switch (block.kind) {
    case 'avanti':
    case 'accendi':
    case 'gira_a_destra':
    case 'gira_a_sinistra':
      return actionCode(block.kind, lang);
    case 'call':
      return `${procedureName(lang)}()`;
    case 'repeat':
      return `for _ in range(${block.times ?? 1})`;
    case 'if':
      return `if ${condCode(block.cond ?? 'su_faro', lang)}`;
    case 'while':
      return `while ${condCode(block.cond ?? 'su_faro', lang)}`;
    case 'def':
      return t(lang, 'proc.def');
    default:
      return block.kind;
  }
}

/** Strips runtime ids from a program for JSON export. */
export function serializeProgram(program: Program): import('./types').StoredBlock[] {
  return program.map((block) => {
    const out: import('./types').StoredBlock = { kind: block.kind };
    if (block.times !== undefined) out.times = block.times;
    if (block.cond !== undefined) out.cond = block.cond;
    if (block.children) out.children = serializeProgram(block.children);
    return out;
  });
}

/** For tests: build a tree from a tiny DSL. */
export function tree(kind: BlockKind, extra: Partial<BlockNode> = {}, children: BlockNode[] = []): BlockNode {
  const block: BlockNode = { id: extra.id ?? newId(), kind };
  if (kind === 'repeat') block.times = extra.times ?? 2;
  if (kind === 'if' || kind === 'while') block.cond = extra.cond ?? 'su_faro';
  if (isContainer(kind)) block.children = children;
  if (extra.id) block.id = extra.id;
  return block;
}
