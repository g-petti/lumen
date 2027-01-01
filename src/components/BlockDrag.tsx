import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { Lang } from '../game/i18n';
import {
  TOOL_COLOR,
  findBlock,
  isContainer,
  isSameSlot,
  isTargetInside,
  toolLabel,
} from '../game/blocks';
import { edgeScrollVelocity } from '../game/scroll';
import { programOf, useGame } from '../game/store';
import type { BlockKind, Program, ToolId } from '../game/types';
import { ToolGlyph } from './Icons';

export interface DropTarget {
  parentId: string | null;
  index: number;
}

export type BlockDragSource =
  | { type: 'block'; blockId: string; kind: BlockKind; label: string; childCount: number }
  | { type: 'palette'; tool: ToolId; label: string; childCount: number };

export interface DragSession {
  source: BlockDragSource;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  target: DropTarget | null;
  /** True while a block dragged from the program hovers over the single trash target. */
  overTrash: boolean;
  width: number;
  grabDX: number;
  grabDY: number;
}

interface BlockDragApi {
  drag: DragSession | null;
  startDrag: (event: PointerEvent, source: BlockDragSource) => void;
  /** True right after an actual drag finished, so the trailing click is ignored. */
  consumeClick: () => boolean;
}

const BlockDragContext = createContext<BlockDragApi | null>(null);

export function useBlockDrag(): BlockDragApi {
  const api = useContext(BlockDragContext);
  if (!api) throw new Error('useBlockDrag deve essere usato dentro BlockDragProvider');
  return api;
}

const DRAG_THRESHOLD = 6;
const INTERACTIVE_SELECTOR = 'select, button, input, textarea, a, option, label';

function kindOf(source: BlockDragSource): BlockKind {
  return source.type === 'block' ? source.kind : source.tool;
}

function toneOf(kind: BlockKind): 'blue' | 'amber' | 'violet' | 'teal' {
  return TOOL_COLOR[kind] ?? 'blue';
}

const TRASH_MIN_HIT = 72;

function scrollableAlongY(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  const overflowY = window.getComputedStyle(el).overflowY;
  return overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
}

function nudgeScroll(el: HTMLElement, delta: number): boolean {
  const before = el.scrollTop;
  const max = Math.max(0, el.scrollHeight - el.clientHeight);
  const next = Math.min(max, Math.max(0, before + delta));
  if (next === before) return false;
  el.scrollTop = next;
  return true;
}

/**
 * Continuous auto-scroll while dragging: scrolls the program list on mobile, the blocks
 * panel on desktop, or the whole page when the pointer nears a viewport edge.
 * Returns true when something actually scrolled, so the drop target can be recomputed.
 */
export function autoScrollAt(root: HTMLElement, x: number, y: number): boolean {
  const nearX = (rect: DOMRect) => x >= rect.left - 32 && x <= rect.right + 32;

  const inner = root.querySelector<HTMLElement>('[data-program-scroll]');
  if (scrollableAlongY(inner)) {
    const rect = inner.getBoundingClientRect();
    if (nearX(rect) && y >= rect.top && y <= rect.bottom) {
      const edge = Math.min(56, Math.max(22, rect.height * 0.24));
      const velocity = edgeScrollVelocity(y, rect.top, rect.bottom, { edge, max: 14 });
      if (velocity !== 0 && nudgeScroll(inner, velocity)) return true;
    }
  }

  const panel = root.closest<HTMLElement>('.blocks-panel');
  if (scrollableAlongY(panel)) {
    const rect = panel.getBoundingClientRect();
    if (nearX(rect) && y >= rect.top && y <= rect.bottom) {
      const velocity = edgeScrollVelocity(y, rect.top, rect.bottom, { edge: 64, max: 14 });
      if (velocity !== 0 && nudgeScroll(panel, velocity)) return true;
    }
  }

  const page = document.scrollingElement;
  if (scrollableAlongY(page)) {
    const height = window.innerHeight;
    if (y >= 0 && y <= height) {
      const edge = Math.min(72, Math.max(36, height * 0.12));
      const velocity = edgeScrollVelocity(y, 0, height, { edge, max: 16 });
      if (velocity !== 0 && nudgeScroll(page, velocity)) return true;
    }
  }
  return false;
}

/**
 * True when (px, py) is over the single trash button in the Blocks header.
 * The hit area is at least 72×72 px (finger friendly) and follows CSS scaling.
 */
export function isOverTrash(px: number, py: number, scope?: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return false;
  const host: ParentNode = scope?.closest('.blocks-panel') ?? document;
  const trash = host.querySelector<HTMLElement>('[data-block-trash]');
  if (!trash) return false;
  const rect = trash.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const halfW = Math.max(rect.width, TRASH_MIN_HIT) / 2;
  const halfH = Math.max(rect.height, TRASH_MIN_HIT) / 2;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return Math.abs(px - cx) <= halfW && Math.abs(py - cy) <= halfH;
}

/**
 * Finds the nearest insertion slot in the program tree for the pointer position.
 * Works for blocks dropped from the palette and for blocks moved inside the program.
 */
export function computeDropTarget(
  root: HTMLElement,
  program: Program,
  px: number,
  py: number,
  source: BlockDragSource,
): DropTarget | null {
  // Releasing over the trash never inserts or moves a block into the program.
  if (isOverTrash(px, py, root)) return null;

  const lists = root.querySelectorAll<HTMLElement>('[data-list-parent]');
  const rootRect = root.getBoundingClientRect();
  const draggedKind = kindOf(source);
  let best: DropTarget | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  // A palette block outside the program card in any direction is not a drop.
  const inRootArea =
    px >= rootRect.left - 28 &&
    px <= rootRect.right + 28 &&
    py >= rootRect.top - 34 &&
    py <= rootRect.bottom + 34;

  lists.forEach((listEl) => {
    const rawParent = listEl.dataset.listParent ?? 'root';
    const parentId = rawParent === 'root' ? null : rawParent;
    const depth = Number(listEl.dataset.listDepth ?? 0) || 0;

    if (parentId !== null) {
      const parentLoc = findBlock(program, parentId);
      if (!parentLoc || !isContainer(parentLoc.block.kind)) return;
      if (source.type === 'block' && isTargetInside(program, source.blockId, parentId)) return;
    }
    if (draggedKind === 'def' && parentId !== null) return;

    const listRect = listEl.getBoundingClientRect();
    const horizontalOk = px >= listRect.left - 26 && px <= listRect.right + 26;
    if (parentId === null) {
      if (!inRootArea) return;
    } else {
      // Inner lists only capture the pointer when it is clearly over their body.
      const verticalOk = py >= listRect.top - 10 && py <= listRect.bottom + 14;
      if (!horizontalOk || !verticalOk) return;
    }

    const children = Array.from(listEl.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains('blk-wrap'),
    );
    const count = children.length;

    for (let index = 0; index <= count; index += 1) {
      let slotY: number;
      if (count === 0) {
        slotY = listRect.top + listRect.height / 2;
      } else if (index === 0) {
        slotY = children[0].getBoundingClientRect().top;
      } else if (index === count) {
        slotY = children[count - 1].getBoundingClientRect().bottom;
      } else {
        const prev = children[index - 1].getBoundingClientRect();
        const next = children[index].getBoundingClientRect();
        slotY = (prev.bottom + next.top) / 2;
      }
      const dx = px < listRect.left ? listRect.left - px : px > listRect.right ? px - listRect.right : 0;
      const dy = Math.abs(py - slotY);
      // Prefer deeper containers when two slots are equally close.
      const score = dy + dx * 0.3 - depth * 8;
      if (score < bestScore) {
        bestScore = score;
        best = { parentId, index };
      }
    }
  });

  return best;
}

export function BlockDragProvider({ children }: { children: ReactNode }) {
  const [drag, setDrag] = useState<DragSession | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimer = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const setDragBoth = (next: DragSession | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const armClickSuppression = () => {
    suppressClickRef.current = true;
    if (suppressTimer.current) window.clearTimeout(suppressTimer.current);
    suppressTimer.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimer.current = null;
    }, 450);
  };

  const startDrag = (event: PointerEvent, source: BlockDragSource) => {
    // A new gesture always clears a pending click suppression, so a quick tap
    // right after a drag is never swallowed.
    suppressClickRef.current = false;
    if (dragRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (source.type === 'block' && target?.closest(INTERACTIVE_SELECTOR)) return;

    const origin = target?.closest<HTMLElement>(source.type === 'palette' ? '.chip' : '.blk-hit');
    if (!origin) return;

    const blockEl = source.type === 'block' ? origin.querySelector<HTMLElement>(':scope > .blk') : null;
    const rect = (blockEl ?? origin).getBoundingClientRect();

    if (source.type === 'block') {
      const state = useGame.getState();
      if (state.selectedBlockId !== source.blockId) state.selectBlock(source.blockId);
    }

    try {
      origin.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is a best effort */
    }

    setDragBoth({
      source,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
      target: null,
      overTrash: false,
      width: Math.max(rect.width, source.type === 'palette' ? 150 : 180),
      grabDX: event.clientX - rect.left,
      grabDY: event.clientY - rect.top,
    });
  };

  useEffect(() => {
    const stopAutoScroll = () => {
      if (rafRef.current != null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const withTarget = (
      current: DragSession,
      root: HTMLElement | null,
      x: number,
      y: number,
    ): DragSession => {
      if (!root) return { ...current, active: true, x, y, target: null, overTrash: false };
      const onTrash = isOverTrash(x, y, root);
      const overTrash = onTrash && current.source.type === 'block';
      const target = onTrash
        ? null
        : computeDropTarget(root, programOf(useGame.getState()), x, y, current.source);
      return { ...current, active: true, x, y, target, overTrash };
    };

    const tickAutoScroll = () => {
      rafRef.current = null;
      const current = dragRef.current;
      if (!current || !current.active) return;
      const root = document.querySelector<HTMLElement>('[data-program-root]');
      if (root && !isOverTrash(current.x, current.y, root) && autoScrollAt(root, current.x, current.y)) {
        // The content moved under a still finger: recompute the insertion line right away.
        setDragBoth(withTarget(current, root, current.x, current.y));
      }
      if (dragRef.current?.active) {
        rafRef.current = window.requestAnimationFrame(tickAutoScroll);
      }
    };

    const ensureAutoScroll = () => {
      if (rafRef.current == null) rafRef.current = window.requestAnimationFrame(tickAutoScroll);
    };

    const onMove = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) return;
      const distance = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
      if (!current.active && distance <= DRAG_THRESHOLD) return;
      event.preventDefault();

      const root = document.querySelector<HTMLElement>('[data-program-root]');
      const next = withTarget(current, root, event.clientX, event.clientY);
      setDragBoth(next);
      if (next.active) ensureAutoScroll();
    };

    const finish = (event: PointerEvent, cancelled = false) => {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) return;
      stopAutoScroll();
      if (current.active) armClickSuppression();

      if (!cancelled && current.active) {
        const state = useGame.getState();
        if (current.source.type === 'block' && current.overTrash) {
          state.deleteBlock(current.source.blockId);
        } else if (current.target) {
          const programNow = programOf(state);
          const { parentId, index } = current.target;
          const parentLoc = parentId === null ? null : findBlock(programNow, parentId);
          const validParent = parentId === null || Boolean(parentLoc && isContainer(parentLoc.block.kind));

          if (validParent) {
            if (current.source.type === 'palette') {
              state.insertBlockAt(current.source.tool, parentId, index);
            } else if (!isSameSlot(programNow, current.source.blockId, parentId, index)) {
              state.moveBlockTo(current.source.blockId, parentId, index);
            }
          }
        }
      }
      setDragBoth(null);
    };

    const onPointerUp = (event: PointerEvent) => finish(event, false);
    const onPointerCancel = (event: PointerEvent) => finish(event, true);

    const onKeyDown = (event: KeyboardEvent) => {
      const current = dragRef.current;
      if (!current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        stopAutoScroll();
        if (current.active) armClickSuppression();
        setDragBoth(null);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      stopAutoScroll();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  // Visual cursor + text selection lock while a block is being dragged.
  // `is-block-moving` only applies to blocks dragged from the program (keeps the trash header reachable).
  useEffect(() => {
    const active = Boolean(drag?.active);
    const moving = Boolean(drag?.active && drag.source.type === 'block');
    document.body.classList.toggle('is-block-dragging', active);
    document.body.classList.toggle('is-block-moving', moving);
    return () => {
      document.body.classList.remove('is-block-dragging');
      document.body.classList.remove('is-block-moving');
    };
  }, [drag?.active, drag?.source.type]);

  useEffect(() => {
    return () => {
      if (suppressTimer.current) window.clearTimeout(suppressTimer.current);
    };
  }, []);

  const api = useMemo<BlockDragApi>(
    () => ({
      drag,
      startDrag,
      consumeClick: () => {
        if (!suppressClickRef.current) return false;
        suppressClickRef.current = false;
        return true;
      },
    }),
    [drag],
  );

  const kind = drag ? kindOf(drag.source) : null;

  return (
    <BlockDragContext.Provider value={api}>
      {children}
      {drag?.active &&
        kind &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`drag-ghost${drag.overTrash ? ' is-over-trash' : ''}`}
            style={{
              width: drag.width,
              transform: `translate3d(${drag.x - drag.grabDX}px, ${drag.y - drag.grabDY}px, 0)`,
            }}
            aria-hidden="true"
          >
            <div className={`drag-ghost-card tone-${toneOf(kind)}`}>
              <ToolGlyph kind={kind} size={15} />
              <span className="drag-ghost-label">{drag.source.label}</span>
              {isContainer(kind) && drag.source.childCount > 0 && (
                <span className="ghost-count">{drag.source.childCount}</span>
              )}
            </div>
          </div>,
          document.body,
        )}
    </BlockDragContext.Provider>
  );
}

/** Convenience wrapper for palette chips. */
export function dragSourceForTool(tool: ToolId, lang: Lang = 'it'): BlockDragSource {
  return { type: 'palette', tool, label: toolLabel(tool, lang), childCount: 0 };
}
