import { useEffect, useRef, useState, type ReactNode } from 'react';
import { countBlocks, TOOL_COLOR, toolLabel, toolTitle } from '../game/blocks';
import { litCount } from '../game/engine';
import { getLevel, localizeLevel, sectorLabel } from '../game/levels';
import { EMPTY_PROGRAM, useGame, useI18n } from '../game/store';
import { BlockDragProvider, dragSourceForTool, useBlockDrag } from './BlockDrag';
import { DifficultyDots } from './Difficulty';
import { ProgramEditor } from './ProgramEditor';
import { IconChevronDown, IconCheck, IconSpark, IconStar, IconTarget, IconTrash, ToolGlyph } from './Icons';

function Fold({
  className,
  summary,
  defaultOpen = false,
  children,
  ariaLabel,
}: {
  className: string;
  summary: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`fold ${className}${open ? ' is-open' : ''}`} aria-label={ariaLabel}>
      <button
        type="button"
        className="fold-head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {summary}
        <IconChevronDown size={14} className="fold-chevron" />
      </button>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}

export function BlocksPanel() {
  return (
    <BlockDragProvider>
      <BlocksPanelContent />
    </BlockDragProvider>
  );
}

function BlocksPanelContent() {
  const levelIndex = useGame((state) => state.levelIndex);
  const programs = useGame((state) => state.programs);
  const lit = useGame((state) => state.frames[state.frameIndex]?.lit ?? null);
  const progress = useGame((state) => state.progress);
  const addBlock = useGame((state) => state.addBlock);
  const clearProgram = useGame((state) => state.clearProgram);
  const { drag, startDrag, consumeClick } = useBlockDrag();
  const { lang, t } = useI18n();

  const draggingBlock = Boolean(drag?.active && drag.source.type === 'block');
  const overTrash = Boolean(draggingBlock && drag?.overTrash);

  const level = localizeLevel(getLevel(levelIndex), lang);
  const program = programs[level.id] ?? EMPTY_PROGRAM;
  const blocks = countBlocks(program);
  const beaconsTotal = level.beacons.length;
  const beaconsLit = lit ? litCount(lit) : 0;
  const percent = beaconsTotal === 0 ? 0 : Math.round((beaconsLit / beaconsTotal) * 100);
  const record = progress[level.id];
  const hasDef = program.some((block) => block.kind === 'def');

  const [confirmClear, setConfirmClear] = useState(false);
  const clearTimer = useRef<number | null>(null);
  useEffect(() => {
    setConfirmClear(false);
  }, [level.id]);
  useEffect(() => {
    if (draggingBlock) setConfirmClear(false);
  }, [draggingBlock]);
  useEffect(() => {
    return () => {
      if (clearTimer.current) window.clearTimeout(clearTimer.current);
    };
  }, []);

  const handleClear = () => {
    if (drag?.active) return;
    if (consumeClick()) return;
    if (!confirmClear) {
      setConfirmClear(true);
      if (clearTimer.current) window.clearTimeout(clearTimer.current);
      clearTimer.current = window.setTimeout(() => setConfirmClear(false), 3200);
      return;
    }
    if (clearTimer.current) window.clearTimeout(clearTimer.current);
    setConfirmClear(false);
    clearProgram();
  };

  return (
    <aside className="panel blocks-panel" aria-label={t('blocks.panelAria')}>
      <div className="panel-head">
        <h2 className="panel-title">{t('blocks.title')}</h2>
        <div className="head-tools">
          {blocks > 0 && (
            <button
              type="button"
              data-block-trash=""
              className={[
                'icon-btn',
                'clear-btn',
                confirmClear && !draggingBlock ? 'is-confirming' : '',
                draggingBlock ? 'is-delete-armed' : '',
                overTrash ? 'is-delete-over' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={(event) => {
                event.stopPropagation();
                handleClear();
              }}
              aria-label={
                overTrash
                  ? t('blocks.deleteOverAria')
                  : draggingBlock
                    ? t('blocks.trashArmedAria')
                    : confirmClear
                      ? t('blocks.confirmClearAria')
                      : t('blocks.clearAria')
              }
              title={
                overTrash
                  ? t('blocks.deleteOverTitle')
                  : draggingBlock
                    ? t('blocks.trashArmedTitle')
                    : confirmClear
                      ? t('blocks.confirmClearTitle')
                      : t('blocks.clearTitle')
              }
            >
              {confirmClear && !draggingBlock ? <IconCheck size={16} /> : <IconTrash size={15} />}
              <span className="clear-label" aria-hidden="true">
                {t('blocks.dropLabel')}
              </span>
            </button>
          )}
          <div
            className={`counter${blocks > 0 && blocks <= level.par ? ' is-par' : ''}`}
            title={t('blocks.counterTitle', { blocks, par: level.par })}
          >
            <b>{blocks}</b>/{level.par}
          </div>
        </div>
      </div>

      <div className="program-card">
        <ProgramEditor />
      </div>

      <section className="palette" aria-label={t('blocks.paletteAria')}>
        <div className="palette-grid">
          {level.tools.map((tool) => {
            const defLocked = tool === 'def' && hasDef;
            return (
              <button
                key={tool}
                type="button"
                data-tool={tool}
                className={`chip tone-${TOOL_COLOR[tool]}${defLocked ? ' is-used' : ''}`}
                onPointerDown={(event) => {
                  if (defLocked) return;
                  if (event.pointerType === 'mouse' && event.button !== 0) return;
                  startDrag(event.nativeEvent, dragSourceForTool(tool, lang));
                }}
                onClick={() => {
                  if (consumeClick()) return;
                  addBlock(tool);
                }}
                title={
                  defLocked
                    ? t('blocks.defLocked')
                    : t('blocks.toolTitle', { title: toolTitle(tool, lang) })
                }
                aria-label={t('blocks.toolAria', { label: toolLabel(tool, lang) })}
              >
                <span className="chip-ico" aria-hidden="true">
                  <ToolGlyph kind={tool} size={14} />
                </span>
                <span className="chip-label">{toolLabel(tool, lang)}</span>
                <span className="chip-plus" aria-hidden="true">
                  +
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="folds">
        <Fold
          key={`${level.id}-objective`}
          className="objective-fold"
          defaultOpen
          ariaLabel={t('blocks.objectiveAria')}
          summary={
            <>
              <span className="fold-ico" aria-hidden="true">
                <IconTarget size={15} />
              </span>
              <span className="fold-title">{sectorLabel(level, lang)}</span>
              <span className="fold-progress">
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${percent}%` }} />
                </span>
                <b>
                  {beaconsLit}/{beaconsTotal}
                </b>
              </span>
            </>
          }
        >
          <p className="fold-text">{level.objective}</p>
          <div className="obj-meta">
            <DifficultyDots level={level} withLabel />
            <span title={t('blocks.par3Title')}>
              <IconStar size={11} /> ≤ {level.par}
            </span>
            <span title={t('blocks.par2Title')}>
              <IconStar size={11} /> ≤ {level.par2}
            </span>
            {record?.completed && (
              <span className="obj-record" title={t('blocks.recordTitle')}>
                {t('blocks.record', { stars: record.stars })}
                {record.bestBlocks != null ? ` · ${record.bestBlocks}` : ''}
              </span>
            )}
          </div>
        </Fold>

        <Fold
          key={`${level.id}-concept`}
          className="concept-fold"
          ariaLabel={t('blocks.conceptAria')}
          summary={
            <>
              <span className="fold-ico" aria-hidden="true">
                <IconSpark size={15} />
              </span>
              <span className="fold-title">{level.concept.title}</span>
            </>
          }
        >
          <p className="fold-text">{level.concept.body}</p>
          {level.concept.snippet && (
            <pre className="concept-snippet" aria-label={t('blocks.snippetAria')}>
              <code>{level.concept.snippet}</code>
            </pre>
          )}
        </Fold>
      </div>
    </aside>
  );
}
