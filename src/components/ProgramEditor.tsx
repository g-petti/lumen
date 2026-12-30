import {
  Fragment,
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  COND_CONTEXT_LABEL,
  COND_OUTCOME_LABEL,
  TOOL_COLOR,
  TOOL_LABEL,
  blockShortLabel,
  condContextsFor,
  condForSelection,
  condIdFor,
  condOutcomesFor,
  condParts,
  isContainer,
  isSameSlot,
  type CondContext,
  type CondOutcome,
} from '../game/blocks';
import { getLevel } from '../game/levels';
import { EMPTY_PROGRAM, useGame } from '../game/store';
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
  const current = condParts(cond);
  const contexts = condContextsFor(allowed, cond);
  const outcomes = condOutcomesFor(allowed, current.context, cond);
  const summary = `${COND_CONTEXT_LABEL[current.context]} ${COND_OUTCOME_LABEL[current.outcome]}`;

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
    <span className="cond-pill" role="group" aria-label={`Condizione: ${summary}`}>
      {contexts.length > 1 ? (
        <select
          className="cond-select"
          value={current.context}
          aria-label="Cosa guarda la sonda"
          title="Cosa guarda la sonda"
          onChange={(event) => pickContext(event.target.value as CondContext)}
        >
          {contexts.map((context) => (
            <option key={context} value={context}>
              {COND_CONTEXT_LABEL[context]}
            </option>
          ))}
        </select>
      ) : (
        <span className="cond-fixed">{COND_CONTEXT_LABEL[current.context]}</span>
      )}
      {outcomes.length > 1 ? (
        <select
          className="cond-select"
          value={current.outcome}
          aria-label="Cosa deve risultare"
          title="Cosa deve risultare"
          onChange={(event) => pickOutcome(event.target.value as CondOutcome)}
        >
          {outcomes.map((outcome) => (
            <option key={outcome} value={outcome}>
              {COND_OUTCOME_LABEL[outcome]}
            </option>
          ))}
        </select>
      ) : (
        <span className="cond-fixed">{COND_OUTCOME_LABEL[current.outcome]}</span>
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
  const rootRef = useRef<HTMLDivElement | null>(null);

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
      label: blockShortLabel(block),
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
                <span>Trascina qui un blocco</span>
              </>
            ) : (
              <span>Trascina qui i blocchi</span>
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
    const short = blockShortLabel(block);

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
            <span className="blk-word">{TOOL_LABEL.repeat}</span>
            <select
              className="blk-num"
              value={block.times ?? 1}
              aria-label="Numero di ripetizioni"
              title="Numero di ripetizioni"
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
            <span className="blk-word">{TOOL_LABEL[block.kind]}</span>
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
            <span className="blk-word">{TOOL_LABEL.def}</span>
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
          <span className="blk-word">{TOOL_LABEL[block.kind]}</span>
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
          aria-label={`${short}${isContainerBlock ? `, contiene ${block.children?.length ?? 0} blocchi` : ''}. Trascina per spostarlo o portalo sul cestino in alto per eliminarlo; da tastiera Canc lo elimina, Alt su e giù lo spostano.`}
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
        className="program-list-wrap"
        onClick={(event) => {
          if (event.target === event.currentTarget) selectBlock(null);
        }}
      >
        {renderList(program, null, 0)}
      </div>
    </div>
  );
}
