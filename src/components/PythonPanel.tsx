import { useEffect, useMemo, useRef } from 'react';
import { actionCode, blockDisplayName, findBlock } from '../game/blocks';
import { getLevel } from '../game/levels';
import { generatePython, tokenizePython } from '../game/python';
import { EMPTY_PROGRAM, useGame, useI18n } from '../game/store';
import { IconCode, IconLock } from './Icons';

/** Two-digit prefix shown in the mini execution console. */
function logPrompt(kind: string, step: number, countsAsStep: boolean): string {
  if (countsAsStep) return String(step).padStart(2, '0');
  if (kind === 'start') return '00';
  if (kind === 'success') return 'OK';
  if (kind === 'error') return '!!';
  if (kind === 'incomplete') return '--';
  return '··';
}

export function PythonPanel() {
  const levelIndex = useGame((state) => state.levelIndex);
  const programs = useGame((state) => state.programs);
  const frames = useGame((state) => state.frames);
  const frameIndex = useGame((state) => state.frameIndex);
  const playback = useGame((state) => state.playback);
  const simulation = useGame((state) => state.simulation);
  const selectedBlockId = useGame((state) => state.selectedBlockId);
  const hoveredBlockId = useGame((state) => state.hoveredBlockId);
  const selectBlock = useGame((state) => state.selectBlock);
  const hoverBlock = useGame((state) => state.hoverBlock);
  const hidden = useGame((state) => state.settings.pythonHidden);
  const { lang, t } = useI18n();

  const level = getLevel(levelIndex);
  const program = programs[level.id] ?? EMPTY_PROGRAM;
  const py = useMemo(() => generatePython(program, lang), [program, lang]);

  const frame = frames[frameIndex] ?? null;
  const lastFrame = frames.length > 0 ? frames[frames.length - 1] : null;

  const hasProgram = program.length > 0;
  const isFinalKind = frame?.kind === 'success' || frame?.kind === 'incomplete' || frame?.kind === 'start';
  const activeLine = frame && !isFinalKind ? frame.line : null;
  const activeLoc = frame?.blockId ? findBlock(program, frame.blockId) : null;
  const activeBlock = activeLoc?.block ?? null;
  const activeIsError = Boolean(frame?.kind === 'error');
  const stepNow = frame?.step ?? 0;
  const totalSteps = simulation?.totalSteps ?? 0;

  const codeScrollRef = useRef<HTMLDivElement | null>(null);
  const logScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeLine == null) return;
    const container = codeScrollRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-line="${activeLine}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeLine]);

  const visibleLogs = frames.slice(0, frameIndex + 1);
  useEffect(() => {
    const el = logScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [frameIndex, frames.length]);

  let codeStateLabel = t('py.state.synced');
  let codeStateTone = 'ok';
  if (playback === 'running') {
    codeStateLabel = t('py.state.running');
    codeStateTone = 'running';
  } else if (playback === 'paused') {
    codeStateLabel = t('py.state.paused');
    codeStateTone = 'paused';
  } else if (playback === 'done') {
    if (lastFrame?.kind === 'success') {
      codeStateLabel = t('py.state.success');
      codeStateTone = 'success';
    } else if (lastFrame?.kind === 'error') {
      codeStateLabel = t('py.state.error');
      codeStateTone = 'error';
    } else {
      codeStateLabel = t('py.state.incomplete');
      codeStateTone = 'warn';
    }
  }

  let consoleStateLabel = t('py.state.waiting');
  if (playback === 'running') consoleStateLabel = t('py.state.running');
  else if (playback === 'paused') consoleStateLabel = t('py.state.paused');
  else if (playback === 'done') {
    if (lastFrame?.kind === 'success') consoleStateLabel = t('py.state.doneSuccess');
    else if (lastFrame?.kind === 'error') consoleStateLabel = t('py.state.error');
    else consoleStateLabel = t('py.state.doneIncomplete');
  }

  const activeRenderLabel = activeIsError
    ? t('py.render.error')
    : frame?.kind === 'check'
      ? t('py.render.check')
      : frame?.kind === 'call'
        ? t('py.render.call')
        : frame?.kind === 'def'
          ? t('py.render.def')
          : t('py.render.running');

  const codeLineCount = py.lines.filter((line) => !line.blank).length;
  const linesLabel = (n: number) => t(n === 1 ? 'py.linesOne' : 'py.linesMany', { n });

  return (
    <aside
      className="panel python-panel"
      id="pythonPanel"
      aria-label={t('py.panelAria')}
      aria-hidden={hidden || undefined}
      inert={hidden}
    >
      <div className="panel-head">
        <h2 className="panel-title">Python</h2>
        <div className="readonly" title={t('py.readonlyTitle')} aria-label={t('py.readonlyAria')}>
          <IconLock size={12} />
        </div>
      </div>

      <div className="code-card">
        <div className="code-bar">
          <div className="code-file">
            <span className="py-badge" aria-hidden="true">
              PY
            </span>
            <span>{t('py.fileName', { n: String(level.sector).padStart(2, '0') })}</span>
          </div>
          <div className={`code-state tone-${codeStateTone}`}>
            <i aria-hidden="true" />
            <span>{codeStateLabel}</span>
          </div>
        </div>

        <div
          className="code-scroll"
          ref={codeScrollRef}
          tabIndex={hasProgram ? 0 : undefined}
          aria-label={t('py.codeAria')}
        >
          {hasProgram ? (
            <div className="code-body">
              {py.lines.map((line) => {
                if (line.blank) {
                  return (
                    <div key={line.n} className="cl is-blank" aria-hidden="true">
                      <span className="ln">{line.n}</span>
                      <span className="src" />
                    </div>
                  );
                }
                const isActive = activeLine === line.n;
                const isError = isActive && activeIsError;
                const isLinked = !isActive && line.blockId !== null && line.blockId === hoveredBlockId;
                const isSelected = !isActive && line.blockId !== null && line.blockId === selectedBlockId;
                const tokens = tokenizePython(line.text, lang);
                const cls = [
                  'cl',
                  isActive ? 'active' : '',
                  isError ? 'is-error' : '',
                  isLinked ? 'linked' : '',
                  isSelected ? 'selected' : '',
                  line.synthetic ? 'is-synthetic' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                const interactive = line.blockId !== null;
                return (
                  <div
                    key={line.n}
                    className={cls}
                    data-line={line.n}
                    data-block-id={line.blockId ?? undefined}
                    onMouseEnter={() => {
                      if (line.blockId) hoverBlock(line.blockId);
                    }}
                    onMouseLeave={() => hoverBlock(null)}
                    onClick={() => {
                      if (line.blockId) selectBlock(line.blockId);
                    }}
                  >
                    <span className="ln">{line.n}</span>
                    <span className="src">
                      {line.indent > 0 && <span className="indent">{' '.repeat(line.indent * 4)}</span>}
                      {tokens.map((token, index) => (
                        <span key={index} className={`tok-${token.cls}`}>
                          {token.text}
                        </span>
                      ))}
                    </span>
                    {isActive && <span className="runmark">{activeRenderLabel}</span>}
                    {isLinked && interactive && <span className="runmark linkmark">{t('py.linkedBlock')}</span>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="code-empty">
              <div className="code-empty-icon" aria-hidden="true">
                <IconCode size={20} />
              </div>
              <b>{t('common.empty')}</b>
              <div className="code-ghost" aria-hidden="true">
                <span>
                  <i className="tok-kw">for</i> <i className="tok-var">_</i> <i className="tok-kw">in</i>{' '}
                  <i className="tok-bi">range</i>
                  <i className="tok-pun">(</i>
                  <i className="tok-num">3</i>
                  <i className="tok-pun">):</i>
                </span>
                <span>
                  {'    '}
                  <i className="tok-act">{actionCode('avanti', lang)}</i>
                </span>
                <span>
                  {'    '}
                  <i className="tok-act">{actionCode('accendi', lang)}</i>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="map-card" aria-live="polite" aria-label={t('py.mapAria')}>
        {activeBlock && activeLine != null ? (
          <>
            <span className={`map-block${activeIsError ? ' is-error' : ''}`} title={blockDisplayName(activeBlock, lang)}>
              <code>{blockDisplayName(activeBlock, lang)}</code>
            </span>
            <span className="map-arrow" aria-hidden="true">
              →
            </span>
            <span className="map-line">{activeIsError ? t('py.render.error') : t('py.line', { n: activeLine })}</span>
            <span className="map-text">
              <b>{activeIsError ? t('py.state.error') : t('py.blockArrow')}</b>
              {activeIsError ? t('py.errorLine') : t('py.sameInstr')}
            </span>
          </>
        ) : playback === 'done' && hasProgram ? (
          <>
            <span className="map-block map-block-muted">
              <code>{t('py.program')}</code>
            </span>
            <span className="map-arrow" aria-hidden="true">
              →
            </span>
            <span className="map-line">{linesLabel(codeLineCount)}</span>
            <span className="map-text">
              <b>{lastFrame?.kind === 'success' ? t('py.state.success') : t('py.state.incomplete')}</b>
              {linesLabel(codeLineCount)}
            </span>
          </>
        ) : hasProgram ? (
          <>
            <span className="map-block map-block-muted">
              <code>{linesLabel(codeLineCount)}</code>
            </span>
            <span className="map-arrow" aria-hidden="true">
              →
            </span>
            <span className="map-line">Python</span>
            <span className="map-text">
              <b>{t('py.blockArrow')}</b>
              {t('py.startToLink')}
            </span>
          </>
        ) : (
          <>
            <span className="map-block map-block-muted">
              <code>{t('py.waiting')}</code>
            </span>
            <span className="map-arrow" aria-hidden="true">
              →
            </span>
            <span className="map-line">{linesLabel(0)}</span>
            <span className="map-text">
              <b>{t('py.blockArrow')}</b>
            </span>
          </>
        )}
      </div>

      <section className="exec-card" aria-label={t('py.consoleAria')}>
        <div className="card-head">
          <h4>{t('py.console')}</h4>
          <span className={`console-state tone-${codeStateTone}`}>
            <i aria-hidden="true" />
            {consoleStateLabel}
          </span>
        </div>
        <div className="log-scroll" ref={logScrollRef} tabIndex={0} aria-label={t('py.logAria')}>
          {visibleLogs.length === 0 ? (
            <div className="log-empty">{t('common.empty')}</div>
          ) : (
            <div className="log">
              {visibleLogs.map((entry) => {
                const isCurrent = entry.index === frameIndex;
                return (
                  <div
                    key={entry.index}
                    className={`log-row tone-${entry.tone} kind-${entry.kind}${isCurrent ? ' is-current' : ''}${
                      entry.countsAsStep ? '' : ' is-meta'
                    }`}
                  >
                    <span className="prompt">{logPrompt(entry.kind, entry.step, entry.countsAsStep)}</span>
                    <span className="log-msg">{entry.message}</span>
                    {entry.line != null && entry.kind !== 'error' && (
                      <span className="log-line">{t('py.line', { n: entry.line })}</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="exec-bar">
          <div className="bar" aria-hidden="true">
            <span style={{ width: `${totalSteps > 0 ? Math.min(100, (stepNow / totalSteps) * 100) : 0}%` }} />
          </div>
          <small>{totalSteps > 0 ? t('py.steps', { done: stepNow, total: totalSteps }) : t('py.waiting')}</small>
        </div>
      </section>
    </aside>
  );
}
