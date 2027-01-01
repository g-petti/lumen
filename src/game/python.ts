import { actionCode, condCode, procedureName } from './blocks';
import { t, type Lang } from './i18n';
import type { BlockNode, Program } from './types';

export interface PyLine {
  /** 1-based line number. */
  n: number;
  indent: number;
  /** Code without indentation. Empty for blank lines. */
  text: string;
  blockId: string | null;
  /** `pass` inserted automatically for an empty container. */
  synthetic: boolean;
  blank: boolean;
}

export interface PyProgram {
  lines: PyLine[];
  /** First line (header/action line) of every block. */
  lineOfBlock: Record<string, number>;
  blockSpan: Record<string, { start: number; end: number }>;
  source: string;
}

/**
 * Generates the read-only Python translation of a block program.
 * One block always maps to a deterministic line, which powers the live
 * block ↔ Python cross-highlighting.
 */
export function generatePython(program: Program, lang: Lang = 'it'): PyProgram {
  const lines: Omit<PyLine, 'n'>[] = [];
  const lineOfBlock: Record<string, number> = {};
  const blockSpan: Record<string, { start: number; end: number }> = {};

  const push = (indent: number, text: string, blockId: string | null, opts: { synthetic?: boolean; blank?: boolean } = {}) => {
    lines.push({
      indent,
      text,
      blockId,
      synthetic: opts.synthetic ?? false,
      blank: opts.blank ?? false,
    });
    return lines.length; // 1-based once built
  };

  const emitList = (blocks: Program, indent: number) => {
    for (const block of blocks) {
      emitBlock(block, indent);
    }
  };

  const emitBody = (block: BlockNode, indent: number) => {
    const children = block.children ?? [];
    if (children.length === 0) {
      push(indent + 1, 'pass', block.id, { synthetic: true });
    } else {
      emitList(children, indent + 1);
    }
    blockSpan[block.id].end = Math.max(blockSpan[block.id].end, lines.length);
  };

  const emitBlock = (block: BlockNode, indent: number) => {
    const startLine = push(indent, headerFor(block, lang), block.id);
    lineOfBlock[block.id] = startLine;
    blockSpan[block.id] = { start: startLine, end: startLine };

    if (block.kind === 'repeat' || block.kind === 'if' || block.kind === 'while' || block.kind === 'def') {
      emitBody(block, indent);
      // Blank line after a top-level procedure body when more code follows.
      if (block.kind === 'def' && indent === 0 && program.indexOf(block) < program.length - 1) {
        push(0, '', null, { blank: true });
      }
    }
  };

  emitList(program, 0);

  const finalLines: PyLine[] = lines.map((line, index) => ({ ...line, n: index + 1 }));
  const source = finalLines
    .map((line) => (line.blank ? '' : `${'    '.repeat(line.indent)}${line.text}`))
    .join('\n');

  return { lines: finalLines, lineOfBlock, blockSpan, source };
}

function headerFor(block: BlockNode, lang: Lang): string {
  const proc = procedureName(lang);
  switch (block.kind) {
    case 'avanti':
    case 'accendi':
    case 'gira_a_destra':
    case 'gira_a_sinistra':
      return actionCode(block.kind, lang);
    case 'call':
      return `${proc}()`;
    case 'def':
      return `${t(lang, 'proc.def')}:`;
    case 'repeat':
      return `for _ in range(${block.times ?? 1}):`;
    case 'if':
      return `if ${condCode(block.cond ?? 'su_faro', lang)}:`;
    case 'while':
      return `while ${condCode(block.cond ?? 'su_faro', lang)}:`;
    default:
      return '';
  }
}

export type TokenClass = 'kw' | 'bi' | 'fn' | 'act' | 'proc' | 'num' | 'pun' | 'var' | 'plain' | 'ws';

export interface PyToken {
  text: string;
  cls: TokenClass;
}

const KEYWORDS = new Set(['for', 'in', 'if', 'while', 'def', 'not', 'pass', 'and', 'or', 'else', 'elif', 'return']);
/** Both Italian and English generated identifiers are highlighted, whatever the active language is. */
const SENSORS = new Set(['su_faro', 'davanti_libero', 'on_beacon', 'ahead_clear']);
const ACTIONS = new Set([
  'avanti',
  'accendi',
  'gira_a_destra',
  'gira_a_sinistra',
  'forward',
  'light',
  'turn_right',
  'turn_left',
]);
const PROCEDURES = new Set(['passo', 'step']);

/** Tiny Python tokenizer used only for syntax colouring in the read-only panel. */
export function tokenizePython(text: string, _lang: Lang = 'it'): PyToken[] {
  const tokens: PyToken[] = [];
  const re = /(\s+)|(\d+)|([A-Za-z_]\w*)|([():\.,])|(.)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const [raw, ws, num, word, pun] = match;
    if (ws !== undefined) {
      tokens.push({ text: raw, cls: 'ws' });
      continue;
    }
    const rest = text.slice(re.lastIndex);
    const nextChar = rest.match(/^\s*(.)/)?.[1] ?? '';
    if (num !== undefined) {
      tokens.push({ text: raw, cls: 'num' });
    } else if (word !== undefined) {
      let cls: TokenClass = 'plain';
      if (KEYWORDS.has(word)) cls = 'kw';
      else if (word === 'range') cls = 'bi';
      else if (SENSORS.has(word)) cls = 'fn';
      else if (ACTIONS.has(word)) cls = 'act';
      else if (word === '_') cls = 'var';
      else if (PROCEDURES.has(word)) cls = 'proc';
      else if (nextChar === '(') cls = 'proc';
      tokens.push({ text: raw, cls });
    } else if (pun !== undefined) {
      tokens.push({ text: raw, cls: 'pun' });
    } else {
      tokens.push({ text: raw, cls: 'plain' });
    }
  }
  return tokens;
}
