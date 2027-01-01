import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  TOOL_COLOR,
  blockShortLabel,
  condContextLabel,
  condContextsFor,
  condForSelection,
  condIdFor,
  condOutcomeLabel,
  condOutcomesFor,
  condParts,
  isContainer,
  isSameSlot,
  type CondContext,
  toolLabel,
  type CondOutcome,
} from '../game/blocks';
import { getLevel } from '../game/levels';
import { EMPTY_PROGRAM, useGame, useI18n } from '../game/store';
import type { BlockKind, BlockNode, CondId, Program } from '../game/types';
import { useBlockDrag } from './BlockDrag';
import { ToolGlyph } from './Icons';

const REPEAT_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function toneOf(kind: BlockKind): 'blue' | 'amber' | 'violet' | 'teal' {
  return TOOL_COLOR[kind] ?? 'blue';
}

/**
 * A condition shown as a capsule of two short words. Only the words that can vary
 * in this sector become menus; fixed words stay as plain text.
 */
function ConditionCapsule({
  cond,
  allowed,
  onChange,
}: {
  cond: CondId;
  allowed: readonly CondId[];
  onChange: (cond: CondId) => void;
}) {
  const { lang, t } = useI18n();
  const current = condParts(cond);
  const contexts = condContextsFor(allowed, cond);
  const outcomes = condOutcomesFor(allowed, current.context, cond);
  const summary = `${condContextLabel(current.context, lang)} ${condOutcomeLabel(current.outcome, lang)}`;

  const pickContext = (context: CondContext) => {
    if (context === current.context) return;
    const next = condForSelection(allowed, context, current.outcome, cond);
    if (next && next !== cond) onChange(next);
  };

  const pickOutcome = (outcome: CondOutcome) => {
    const next = condIdFor(current.context, outcome);
    if (next && next !== cond) onChange(next);
  };

  return (
    <span className="cond-pill" role="group" aria-label={t('editor.condGroupAria', { summary })}>
      {contexts.length > 1 ? (
        <select
          className="cond-select"
          value={current.context}
          aria-label={t('editor.condLookAria')}
          title={t('editor.condLookAria')}
          onChange={(event) => pickContext(event.target.value as CondContext)}
        >
          {contexts.map((context) => (
            <option key={context} value={context}>
              {condContextLabel(context, lang)}
            </option>
          ))}
        </select>
      ) : (
        <span className="cond-fixed">{condContextLabel(current.context, lang)}</span>
      )}
      {outcomes.length > 1 ? (
        <select
          className="cond-select"
          value={current.outcome}
          aria-label={t('editor.condResultAria')}
          title={t('editor.condResultAria')}
          onChange={(event) => pickOutcome(event.target.value as CondOutcome)}
        >
          {outcomes.map((outcome) => (
            <option key={outcome} value={outcome}>
              {condOutcomeLabel(outcome, lang)}
            </option>
          ))}
        </select>
      ) : (
        <span className="cond-fixed">{condOutcomeLabel(current.outcome, lang)}</span>
      )}
    </span>
  );
}

export function ProgramEditor() {
  const levelIndex = useGame((state) => state.levelIndex);
  const programs = useGame((state) => state.programs);
  const level = getLevel(levelIndex);
  const program = programs[level.id] ?? EMPTY_PROGRAM;

  const selectedBlockId = useGame((state) => state.selectedBlockId);
  const hoveredBlockId = useGame((state) => state.hoveredBlockId);
  const frame = useGame((state) => state.frames[state.frameIndex] ?? null);
  const selectBlock = useGame((state) => state.selectBlock);
  const hoverBlock = useGame((state) => state.hoverBlock);
  const shiftBlockBy = useGame((state) => state.shiftBlockBy);
  const deleteBlock = useGame((state) => state.deleteBlock);
  const patchBlock = useGame((state) => state.patchBlock);

  const { drag, startDrag, consumeClick } = useBlockDrag();
  const { lang, t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [rail, setRail] = useState({ show: false, top: 0, height: 0 });

  // Mobile only: a thin thumb on the side rail mirrors the scroll position of the program area.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const update = () => {
      const client = scroller.clientHeight;
      const total = scroller.scrollHeight;
      const max = total - client;
      if (max <= 2 || client <= 0) {
        setRail((prev) => (prev.show ? { show: false, top: 0, height: 0 } : prev));
        return;
      }
      const height = Math.max(26, Math.round((client / total) * client));
      const top = Math.round((scroller.scrollTop / max) * (client - height));
      setRail((prev) =>
        prev.show && prev.top === top && prev.height === height ? prev : { show: true, top, height },
      );
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(scroller);
    if (listRef.current) observer?.observe(listRef.current);
    window.addEventListener('resize', update);
    return () => {
      scroller.removeEventListener('scroll', update);
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [level.id]);

  // Scroll the selected block into view (e.g. after adding it from the palette).
  useEffect(() => {
    if (!selectedBlockId || drag?.active) return;
    const root = rootRef.current;
    if (!root) return;
    const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(selectedBlockId) : selectedBlockId;
    const selector = `.blk-wrap[data-block-id="${escaped}"] > .blk-hit > .blk`;
    const el = root.querySelector<HTMLElement>(selector);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedBlockId, drag?.active]);

  const frameKind = frame?.kind ?? null;
  const activeId =
    frame && frameKind !== 'start' && frameKind !== 'success' && frameKind !== 'incomplete' ? frame.blockId : null;
  const activeIsError = frameKind === 'error';

  const draggedId = drag?.source.type === 'block' ? drag.source.blockId : null;
  const sameSlot = Boolean(
    drag?.target &&
      drag.source.type === 'block' &&
      isSameSlot(program, drag.source.blockId, drag.target.parentId, drag.target.index),
  );
  const showTarget = drag?.active && drag.target && !sameSlot ? drag.target : null;

  const onBlockPointerDown = (event: ReactPointerEvent<HTMLDivElement>, block: BlockNode) => {
    // Always stop here so a nested block never forwards its pointerdown to a parent block.
    event.stopPropagation();
    startDrag(event.nativeEvent, {
      type: 'block',
      blockId: block.id,
      kind: block.kind,
      label: blockShortLabel(block, lang),
      childCount: block.children?.length ?? 0,
    });
  };

  const renderIndicator = (parentId: string | null, index: number) => {
    if (!showTarget || showTarget.parentId !== parentId || showTarget.index !== index) return null;
    return (
      <div className="drop-indicator" aria-hidden="true">
        <span />
      </div>
    );
  };

  const renderList = (blocks: Program, parentId: string | null, depth: number) => {
    const targetHere = Boolean(showTarget && showTarget.parentId === parentId);
    return (
      <div
        className={`blk-list${targetHere ? ' is-drop-target' : ''}${blocks.length === 0 ? ' is-empty' : ''}`}
        data-list-parent={parentId ?? 'root'}
        data-list-depth={depth}
      >
        {renderIndicator(parentId, 0)}
        {blocks.map((block, index) => (
          <Fragment key={block.id}>
            {renderBlock(block, parentId, depth)}
            {renderIndicator(parentId, index + 1)}
          </Fragment>
        ))}
        {blocks.length === 0 && (
          <div className={`blk-empty${depth === 0 ? ' blk-empty-root' : ''}`}>
            {depth === 0 ? (
              <>
                <span className="empty-orb" aria-hidden="true" />
                <span>{t('editor.dropHere')}</span>
              </>
            ) : (
              <span>{t('editor.dropHereBlocks')}</span>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderBlock = (block: BlockNode, parentId: string | null, depth: number): ReactNode => {
    const isActive = activeId === block.id;
    const isSelected = selectedBlockId === block.id;
    const isLinked = hoveredBlockId === block.id && !isSelected;
    const isDragging = Boolean(drag?.active && draggedId === block.id);
    const isContainerBlock = isContainer(block.kind);
    const tone = toneOf(block.kind);
    const short = blockShortLabel(block, lang);

    const wrapperClass = [
      'blk-wrap',
      isActive ? 'is-active' : '',
      isActive && activeIsError ? 'is-error' : '',
      isSelected ? 'is-selected' : '',
      isLinked ? 'is-linked' : '',
      isDragging ? 'is-dragging' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const blockClass = ['blk', `blk-${block.kind}`, isContainerBlock ? 'blk-container' : 'blk-leaf', `tone-${tone}`]
      .filter(Boolean)
      .join(' ');

    const onBlockKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectBlock(block.id);
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        deleteBlock(block.id);
      } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        shiftBlockBy(block.id, event.key === 'ArrowUp' ? -1 : 1);
      }
    };

    let content: ReactNode;
    if (isContainerBlock) {
      let head: ReactNode = null;
      if (block.kind === 'repeat') {
        head = (
          <>
            <ToolGlyph kind="repeat" size={15} />
            <span className="blk-word">{toolLabel('repeat', lang)}</span>
            <select
              className="blk-num"
              value={block.times ?? 1}
              aria-label={t('editor.repeatAria')}
              title={t('editor.repeatAria')}
              onChange={(event) => patchBlock(block.id, { times: Number(event.target.value) })}
            >
              {REPEAT_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </>
        );
      } else if (block.kind === 'if' || block.kind === 'while') {
        const cond = (block.cond ?? 'su_faro') as CondId;
        head = (
          <>
            <ToolGlyph kind={block.kind} size={15} />
            <span className="blk-word">{toolLabel(block.kind, lang)}</span>
            <ConditionCapsule
              cond={cond}
              allowed={level.conditions}
              onChange={(next) => patchBlock(block.id, { cond: next })}
            />
          </>
        );
      } else if (block.kind === 'def') {
        head = (
          <>
            <ToolGlyph kind="def" size={15} />
            <span className="blk-word">{toolLabel('def', lang)}</span>
          </>
        );
      }

      const hasCondition = block.kind === 'if' || block.kind === 'while';
      content = (
        <div className={blockClass}>
          <div className={`blk-head${hasCondition ? ' blk-head-cond' : ''}`}>{head}</div>
          <div className="blk-body">{renderList(block.children ?? [], block.id, depth + 1)}</div>
        </div>
      );
    } else {
      content = (
        <div className={blockClass}>
          <ToolGlyph kind={block.kind} size={15} />
          <span className="blk-word">{toolLabel(block.kind, lang)}</span>
        </div>
      );
    }

    return (
      <div
        className={wrapperClass}
        data-block-id={block.id}
        data-parent-id={parentId ?? 'root'}
        data-depth={depth}
        onMouseEnter={() => hoverBlock(block.id)}
        onMouseLeave={() => hoverBlock(null)}
      >
        <div
          className="blk-hit"
          tabIndex={0}
          role="group"
          aria-label={`${
            isContainerBlock
              ? t('block.groupAria', { label: short, count: block.children?.length ?? 0 })
              : short
          }${t('block.groupAriaHelp')}`}
          aria-current={isActive ? 'step' : undefined}
          onPointerDown={(event) => onBlockPointerDown(event, block)}
          onClick={(event) => {
            event.stopPropagation();
            if (consumeClick()) return;
            selectBlock(block.id);
          }}
          onFocus={(event) => {
            if (event.target === event.currentTarget) selectBlock(block.id);
          }}
          onKeyDown={onBlockKeyDown}
        >
          {content}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`program-editor${drag?.active ? ' is-dragging-active' : ''}${drag?.active && drag.overTrash ? ' is-over-trash' : ''}`}
      ref={rootRef}
      data-program-root=""
      onClick={(event) => {
        if (event.target === event.currentTarget) selectBlock(null);
      }}
    >
      <div
        className="program-scroll"
        ref={scrollRef}
        data-program-scroll=""
        onClick={(event) => {
          if (event.target === event.currentTarget) selectBlock(null);
        }}
      >
        <div
          className="program-list-wrap"
          ref={listRef}
          onClick={(event) => {
            if (event.target === event.currentTarget) selectBlock(null);
          }}
        >
          {renderList(program, null, 0)}
        </div>
      </div>
      <div className={`program-rail${rail.show ? ' is-visible' : ''}`} aria-hidden="true">
        {rail.show && (
          <span className="program-rail-thumb" style={{ top: `${rail.top}px`, height: `${rail.height}px` }} />
        )}
      </div>
    </div>
  );
}
