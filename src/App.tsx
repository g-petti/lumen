import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BlocksPanel } from './components/BlocksPanel';
import { Guide } from './components/Guide';
import { HelpModal } from './components/HelpModal';
import { LevelEditor } from './components/LevelEditor';
import { LevelPicker } from './components/LevelPicker';
import { PythonPanel } from './components/PythonPanel';
import { Resizer } from './components/Resizer';
import { Stage } from './components/Stage';
import { TopBar } from './components/TopBar';
import { clearDraft } from './game/draft';
import { getLevel, localizeLevel } from './game/levels';
import { DEFAULT_SETTINGS, useGame, useI18n } from './game/store';
import { IconAlert, IconX } from './components/Icons';

/** Width of the draggable handle column. Must match the CSS grid track. */
const HANDLE = 14;
/** The scene never gets narrower than this in the desktop three-column layout. */
const STAGE_MIN = 430;
const LEFT_MIN = 260;
const LEFT_MAX = 520;
const RIGHT_MIN = 350;
const RIGHT_MAX = 620;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function Toast() {
  const toast = useGame((state) => state.toast);
  const clearToast = useGame((state) => state.clearToast);
  const undoDelete = useGame((state) => state.undoDelete);
  const { t } = useI18n();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(toast.id), toast.action === 'undo' ? 7000 : 3600);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;
  return (
    <div className={`toast tone-${toast.tone}${toast.action ? ' has-action' : ''}`} role="status" aria-live="polite">
      <span className="toast-dot" aria-hidden="true" />
      <span>{toast.text}</span>
      {toast.action === 'undo' && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            undoDelete();
            clearToast(toast.id);
          }}
        >
          {t('common.undo')}
        </button>
      )}
    </div>
  );
}

export default function App({ bootErrors = [] }: { bootErrors?: string[] }) {
  const levelIndex = useGame((state) => state.levelIndex);
  const settings = useGame((state) => state.settings);
  const modal = useGame((state) => state.modal);
  const playback = useGame((state) => state.playback);
  const frameIndex = useGame((state) => state.frameIndex);
  const frames = useGame((state) => state.frames);
  const { lang, t } = useI18n();

  const workspaceRef = useRef<HTMLElement | null>(null);
  const [workspaceW, setWorkspaceW] = useState(0);
  const [resizing, setResizing] = useState(false);
  const [notice, setNotice] = useState<string[]>(bootErrors);

  // Show the world intro card once per world (also on the very first launch).
  useEffect(() => {
    useGame.getState().ensureWorldIntro();
  }, []);

  // ---- Effective panel widths: respect the user's saved values, but never
  // squeeze the scene below STAGE_MIN in the desktop layout. ----
  const hidden = settings.pythonHidden;
  const rawLeft = clamp(settings.leftW, LEFT_MIN, LEFT_MAX);
  const rawRight = clamp(settings.rightW, RIGHT_MIN, RIGHT_MAX);
  const maxLeft = Math.max(
    LEFT_MIN,
    Math.min(LEFT_MAX, workspaceW - (hidden ? 0 : rawRight + HANDLE) - HANDLE - STAGE_MIN),
  );
  const left = workspaceW > 0 ? clamp(rawLeft, LEFT_MIN, maxLeft) : rawLeft;
  const maxRight = Math.max(
    RIGHT_MIN,
    Math.min(RIGHT_MAX, workspaceW - left - 2 * HANDLE - STAGE_MIN),
  );
  const right = workspaceW > 0 ? clamp(rawRight, RIGHT_MIN, maxRight) : rawRight;

  useLayoutEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const width = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      setWorkspaceW((prev) => (Math.abs(prev - width) > 0.5 ? width : prev));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const handleResizeDrag = useCallback(
    (side: 'left' | 'right', clientX: number) => {
      const el = workspaceRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const contentLeft = rect.left + (parseFloat(cs.paddingLeft) || 0);
      const contentRight = rect.right - (parseFloat(cs.paddingRight) || 0);
      const state = useGame.getState();
      const current = state.settings;
      const rightRaw = clamp(current.rightW, RIGHT_MIN, RIGHT_MAX);
      if (side === 'left') {
        const limit = Math.max(
          LEFT_MIN,
          Math.min(LEFT_MAX, workspaceW - (current.pythonHidden ? 0 : rightRaw + HANDLE) - HANDLE - STAGE_MIN),
        );
        state.setPanelWidth('left', clamp(clientX - HANDLE / 2 - contentLeft, LEFT_MIN, limit));
      } else {
        const leftEff = clamp(
          current.leftW,
          LEFT_MIN,
          Math.max(
            LEFT_MIN,
            Math.min(LEFT_MAX, workspaceW - (current.pythonHidden ? 0 : rightRaw + HANDLE) - HANDLE - STAGE_MIN),
          ),
        );
        const limit = Math.max(RIGHT_MIN, Math.min(RIGHT_MAX, workspaceW - leftEff - 2 * HANDLE - STAGE_MIN));
        state.setPanelWidth('right', clamp(contentRight - clientX - HANDLE / 2, RIGHT_MIN, limit));
      }
    },
    [workspaceW],
  );

  const handleResizeChange = useCallback(
    (side: 'left' | 'right', width: number) => {
      useGame.getState().setPanelWidth(side, width);
    },
    [],
  );

  const handleResizeReset = useCallback((side: 'left' | 'right') => {
    useGame.getState().setPanelWidth(side, side === 'left' ? DEFAULT_SETTINGS.leftW : DEFAULT_SETTINGS.rightW);
  }, []);

  // ---- Playback: while running, advance the precomputed trace on a timer. ----
  useEffect(() => {
    if (playback !== 'running') return;
    const current = frames[frameIndex];
    const base = current?.countsAsStep ? 620 : current?.kind === 'check' ? 380 : 440;
    const delay = Math.max(60, base / settings.speed);
    const timer = window.setTimeout(() => {
      useGame.getState().advanceFrame();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playback, frameIndex, frames, settings.speed]);

  // ---- Global keyboard shortcuts ----
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useGame.getState();
      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.altKey && event.key === 'Enter') {
        event.preventDefault();
        state.toggleRun();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const typing =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable);

      if (event.key === 'Escape') {
        if (state.modal === 'editor') {
          event.preventDefault();
          state.closeEditor();
          return;
        }
        if (state.modal) {
          event.preventDefault();
          state.closeModal();
          return;
        }
        if (state.showCompletion) {
          event.preventDefault();
          state.closeCompletion();
          return;
        }
        return;
      }

      if (state.modal || state.showCompletion) return;
      if (typing) return;

      if (event.key === 'p' || event.key === 'P') {
        event.preventDefault();
        state.togglePython();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        state.stepTextScale(1);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        state.stepTextScale(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // ---- Document title follows the current sector and language ----
  useEffect(() => {
    const level = localizeLevel(getLevel(levelIndex), lang);
    document.title = `${level.name} · LUMEN`;
  }, [levelIndex, lang]);

  const style = {
    '--left-w': `${left}px`,
    '--right-w': `${right}px`,
    '--ts': String(settings.textScale),
  } as CSSProperties;

  return (
    <div className={`app${hidden ? ' python-hidden' : ''}${resizing ? ' resizing' : ''}`} style={style}>
      <TopBar />

      <main className="workspace" ref={workspaceRef}>
        <BlocksPanel />

        <Resizer
          side="left"
          value={left}
          min={LEFT_MIN}
          max={maxLeft}
          label={t('resizer.blocks')}
          onDrag={(clientX) => handleResizeDrag('left', clientX)}
          onChange={(width) => handleResizeChange('left', width)}
          onReset={() => handleResizeReset('left')}
          onDraggingChange={setResizing}
        />

        <Stage />

        <Resizer
          side="right"
          value={right}
          min={RIGHT_MIN}
          max={maxRight}
          label={t('resizer.python')}
          onDrag={(clientX) => handleResizeDrag('right', clientX)}
          onChange={(width) => handleResizeChange('right', width)}
          onReset={() => handleResizeReset('right')}
          onDraggingChange={setResizing}
        />

        <PythonPanel />
      </main>

      {modal === 'levels' && <LevelPicker />}
      {modal === 'help' && <HelpModal />}
      {modal === 'editor' && <LevelEditor />}
      {notice.length > 0 && (
        <div className="boot-alert" role="alert">
          <IconAlert size={15} />
          <span title={notice.join('\n')}>
            <b>{t('app.levelsLabel')}</b> {notice[0]}
            {notice.length > 1 ? t('app.moreErrors', { n: notice.length - 1 }) : ''}
          </span>
          <button
            type="button"
            className="boot-reset"
            onClick={() => {
              clearDraft();
              try {
                window.localStorage.removeItem('lumen-save-v1');
              } catch {
                /* storage unavailable: reload is still safe */
              }
              window.location.reload();
            }}
            title={t('app.restartTitle')}
          >
            {t('app.restart')}
          </button>
          <button
            type="button"
            onClick={() => setNotice([])}
            aria-label={t('app.bootClose')}
            title={t('common.close')}
          >
            <IconX size={14} />
          </button>
        </div>
      )}
      <Guide />
      <Toast />
    </div>
  );
}
