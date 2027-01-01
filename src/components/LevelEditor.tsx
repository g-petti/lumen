import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  COND_IDS,
  TOOL_IDS,
  conditionDotLabel,
  countBlocks,
  toolLabel,
  tree,
} from '../game/blocks';
import { clearDraft, draftExists, exportLevelsJson, saveDraft } from '../game/draft';
import { dirLabel, simulate, starsFor, type Simulation } from '../game/engine';
import {
  DIFFICULTY_IDS,
  WORLD_IDS,
  applyLevelsData,
  defaultDifficultyFor,
  difficultyLabel,
  getLevelsData,
  resetToBuiltinLevels,
  sectorLabel,
  serializeLevelsData,
  validateLevelsData,
} from '../game/levels';
import type { DictKey } from '../game/i18n';
import { useGame, useI18n } from '../game/store';
import type { CondId, Dir, Level, LevelsData, ToolId, WorldId, WorldInfo } from '../game/types';
import {
  IconArrowDown,
  IconArrowUp,
  IconCopy,
  IconDownload,
  IconEdit,
  IconHelp,
  IconPlay,
  IconPlus,
  IconReset,
  IconSave,
  IconTrash,
  IconUpload,
  IconX,
  ToolGlyph,
} from './Icons';
import { Scene } from './Scene';

type EditorTab = 'sector' | 'story';
type GridMode = 'tile' | 'beacon' | 'start';

interface PreviewState {
  simulation: Simulation | null;
  frameIndex: number;
  playing: boolean;
  ok: boolean;
  message: string;
  steps: number;
  blocks: number;
  stars: number;
}

const DIR_OPTIONS: Dir[] = ['E', 'N', 'W', 'S'];

/** Remember whether the teacher chose to hide the editor guide. */
const EDITOR_GUIDE_KEY = 'lumen-editor-guide-v1';

function editorGuideHidden(): boolean {
  try {
    return window.localStorage.getItem(EDITOR_GUIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberEditorGuide(hidden: boolean): void {
  try {
    if (hidden) window.localStorage.setItem(EDITOR_GUIDE_KEY, '1');
    else window.localStorage.removeItem(EDITOR_GUIDE_KEY);
  } catch {
    /* storage unavailable: the guide simply shows again next time */
  }
}

const GRID_MODES: { id: GridMode; labelKey: DictKey; hintKey: DictKey }[] = [
  { id: 'tile', labelKey: 'editor.grid.tile', hintKey: 'editor.grid.tileHint' },
  { id: 'beacon', labelKey: 'editor.grid.beacon', hintKey: 'editor.grid.beaconHint' },
  { id: 'start', labelKey: 'editor.grid.start', hintKey: 'editor.grid.startHint' },
];

function renumber(levels: Level[]): Level[] {
  return levels.map((level, index) => ({ ...level, sector: index + 1 }));
}

function uniqueId(base: string, taken: Set<string>, fallback = 'sector'): string {
  const clean = base
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  let candidate = clean || fallback;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${clean || fallback}-${n}`;
    n += 1;
  }
  return candidate;
}

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`ed-field${wide ? ' is-wide' : ''}`} title={hint}>
      <span className="ed-label">{label}</span>
      {children}
    </label>
  );
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LevelEditor() {
  const levelIndex = useGame((state) => state.levelIndex);
  const closeEditor = useGame((state) => state.closeEditor);
  const notify = useGame((state) => state.notify);
  const { lang, t } = useI18n();

  const [draft, setDraft] = useState<LevelsData>(() => getLevelsData());
  const [selectedId, setSelectedId] = useState<string>(() => {
    const data = getLevelsData();
    const index = Math.max(0, Math.min(data.levels.length - 1, levelIndex));
    return data.levels[index]?.id ?? '';
  });
  const [tab, setTab] = useState<EditorTab>('sector');
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [draftActive, setDraftActive] = useState<boolean>(() => draftExists());
  const [gridMode, setGridMode] = useState<GridMode>('tile');
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [showGuide, setShowGuide] = useState<boolean>(() => !editorGuideHidden());
  const [dontShowGuide, setDontShowGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resetTimer = useRef<number | null>(null);
  const deleteTimer = useRef<number | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
      if (deleteTimer.current) window.clearTimeout(deleteTimer.current);
    };
  }, []);

  // A different sector always starts without a pending delete confirmation.
  useEffect(() => {
    setConfirmDelete(false);
    if (deleteTimer.current) {
      window.clearTimeout(deleteTimer.current);
      deleteTimer.current = null;
    }
  }, [selectedId]);

  // Move focus into the editor dialog (like the other modals).
  useEffect(() => {
    const timer = window.setTimeout(() => shellRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  const selectedIndex = Math.max(
    0,
    draft.levels.findIndex((level) => level.id === selectedId),
  );
  const selected = draft.levels[selectedIndex] ?? draft.levels[0] ?? null;

  const applyNext = (next: LevelsData, selectId?: string) => {
    const validation = validateLevelsData(serializeLevelsData(next), lang);
    setDraft(next);
    setErrors(validation.errors);
    setWarnings(validation.warnings);
    setPreview(null);
    if (validation.data) {
      applyLevelsData(validation.data);
      saveDraft(validation.data);
      setDraftActive(true);
    }
    if (selectId !== undefined) setSelectedId(selectId);
  };

  const updateLevel = (id: string, updater: (level: Level) => Level) => {
    const next: LevelsData = {
      ...draft,
      levels: draft.levels.map((level) => (level.id === id ? updater(level) : level)),
    };
    applyNext(next, selectedId);
  };

  const updateSelected = (updater: (level: Level) => Level) => {
    if (!selected) return;
    updateLevel(selected.id, updater);
  };

  // ---- Sector list operations ----
  const addSector = () => {
    if (!selected) return;
    const taken = new Set(draft.levels.map((level) => level.id));
    const id = uniqueId(
      `s${String(draft.levels.length + 1).padStart(2, '0')}-${lang === 'en' ? 'new-sector' : 'nuovo-settore'}`,
      taken,
      lang === 'en' ? 'sector' : 'settore',
    );
    const created: Level = {
      id,
      sector: draft.levels.length + 1,
      world: selected.world,
      name: t('editor.newName'),
      chapter: selected.chapter,
      summary: t('editor.newSummary'),
      log: t('editor.newLog'),
      objective: t('editor.newObjective'),
      concept: {
        title: t('editor.newConceptTitle'),
        badge: t('editor.newConceptBadge', { n: String(draft.levels.length + 1).padStart(2, '0') }),
        body: t('editor.newConceptBody'),
      },
      tools: ['avanti', 'accendi'],
      conditions: [],
      tiles: [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      start: { x: 0, y: 0, dir: 'E' },
      beacons: [
        [1, 0],
        [2, 0],
      ],
      par: 4,
      par2: 6,
      difficulty: selected.difficulty ?? defaultDifficultyFor(selected.world),
      solution: [tree('avanti'), tree('accendi'), tree('avanti'), tree('accendi')],
    };
    const levels = [...draft.levels];
    levels.splice(selectedIndex + 1, 0, created);
    applyNext({ ...draft, levels: renumber(levels) }, id);
    setTab('sector');
  };

  const duplicateSector = () => {
    if (!selected) return;
    const taken = new Set(draft.levels.map((level) => level.id));
    const copy = structuredClone(selected);
    copy.id = uniqueId(`${selected.id}-${lang === 'en' ? 'copy' : 'copia'}`, taken, lang === 'en' ? 'sector' : 'settore');
    copy.name = t('editor.copyName', { name: selected.name });
    const levels = [...draft.levels];
    levels.splice(selectedIndex + 1, 0, copy);
    applyNext({ ...draft, levels: renumber(levels) }, copy.id);
  };

  const moveSector = (delta: -1 | 1) => {
    if (!selected) return;
    const target = selectedIndex + delta;
    if (target < 0 || target >= draft.levels.length) return;
    const levels = [...draft.levels];
    [levels[selectedIndex], levels[target]] = [levels[target], levels[selectedIndex]];
    applyNext({ ...draft, levels: renumber(levels) }, selected.id);
  };

  const deleteSector = () => {
    if (!selected) return;
    if (draft.levels.length <= 1) {
      setErrors([t('editor.needOne')]);
      return;
    }
    if (!confirmDelete) {
      setConfirmDelete(true);
      if (deleteTimer.current) window.clearTimeout(deleteTimer.current);
      deleteTimer.current = window.setTimeout(() => {
        setConfirmDelete(false);
        deleteTimer.current = null;
      }, 3500);
      return;
    }
    if (deleteTimer.current) {
      window.clearTimeout(deleteTimer.current);
      deleteTimer.current = null;
    }
    setConfirmDelete(false);
    const levels = renumber(draft.levels.filter((level) => level.id !== selected.id));
    const nextSelected = levels[Math.min(selectedIndex, levels.length - 1)];
    applyNext({ ...draft, levels }, nextSelected.id);
  };

  const closeGuide = () => {
    rememberEditorGuide(dontShowGuide);
    setShowGuide(false);
  };

  // ---- Grid editing ----
  const gridBounds = useMemo(() => {
    if (!selected) return null;
    const xs = [...selected.tiles.map(([x]) => x), selected.start.x, ...selected.beacons.map(([x]) => x)];
    const ys = [...selected.tiles.map(([, y]) => y), selected.start.y, ...selected.beacons.map(([, y]) => y)];
    let minX = Math.min(...xs) - 1;
    let maxX = Math.max(...xs) + 1;
    let minY = Math.min(...ys) - 1;
    let maxY = Math.max(...ys) + 1;
    while (maxX - minX + 1 < 6) maxX += 1;
    while (maxY - minY + 1 < 4) maxY += 1;
    const xList: number[] = [];
    const yList: number[] = [];
    for (let x = minX; x <= maxX; x += 1) xList.push(x);
    for (let y = minY; y <= maxY; y += 1) yList.push(y);
    return { xList, yList };
  }, [selected]);

  const onCellClick = (x: number, y: number) => {
    if (!selected) return;
    if (gridMode === 'tile') {
      updateSelected((level) => {
        const exists = level.tiles.some(([tx, ty]) => tx === x && ty === y);
        if (exists) {
          const tiles = level.tiles.filter(([tx, ty]) => !(tx === x && ty === y));
          const beacons = level.beacons.filter(([bx, by]) => !(bx === x && by === y));
          let start = level.start;
          if (start.x === x && start.y === y && tiles.length > 0) {
            start = { ...start, x: tiles[0][0], y: tiles[0][1] };
          }
          return { ...level, tiles, beacons, start };
        }
        return { ...level, tiles: [...level.tiles, [x, y]] };
      });
    } else if (gridMode === 'beacon') {
      updateSelected((level) => {
        const hasTile = level.tiles.some(([tx, ty]) => tx === x && ty === y);
        const tiles: [number, number][] = hasTile ? level.tiles : [...level.tiles, [x, y]];
        const hasBeacon = level.beacons.some(([bx, by]) => bx === x && by === y);
        const beacons: [number, number][] = hasBeacon
          ? level.beacons.filter(([bx, by]) => !(bx === x && by === y))
          : [...level.beacons, [x, y]];
        return { ...level, tiles, beacons };
      });
    } else {
      updateSelected((level) => {
        const hasTile = level.tiles.some(([tx, ty]) => tx === x && ty === y);
        return {
          ...level,
          tiles: hasTile ? level.tiles : [...level.tiles, [x, y]],
          start: { ...level.start, x, y },
        };
      });
    }
  };

  const clearGrid = () => {
    updateSelected((level) => ({
      ...level,
      tiles: [],
      beacons: [],
      start: { ...level.start, x: 0, y: 0 },
    }));
  };

  // ---- Reference solution test + preview animation ----
  const runTest = () => {
    if (!selected) return;
    try {
      const simulation = simulate(selected, selected.solution, lang);
      const blocks = countBlocks(selected.solution);
      const stars = simulation.success ? starsFor(selected, selected.solution) : 0;
      setPreview({
        simulation,
        frameIndex: 0,
        playing: simulation.frames.length > 1,
        ok: simulation.success,
        message: simulation.finalMessage,
        steps: simulation.totalSteps,
        blocks,
        stars,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setPreview({
        simulation: null,
        frameIndex: 0,
        playing: false,
        ok: false,
        message: t('editor.testError', { detail }),
        steps: 0,
        blocks: countBlocks(selected.solution),
        stars: 0,
      });
    }
  };

  useEffect(() => {
    if (!preview || !preview.playing || !preview.simulation) return;
    const last = preview.simulation.frames.length - 1;
    if (preview.frameIndex >= last) {
      setPreview((current) => (current ? { ...current, playing: false } : current));
      return;
    }
    const timer = window.setTimeout(() => {
      setPreview((current) => {
        if (!current || !current.playing || !current.simulation) return current;
        const end = current.simulation.frames.length - 1;
        return { ...current, frameIndex: Math.min(current.frameIndex + 1, end) };
      });
    }, 420);
    return () => window.clearTimeout(timer);
  }, [preview]);

  const previewFrame = preview?.simulation?.frames[preview.frameIndex] ?? null;

  // ---- Import / export / file save / reset ----
  const exportText = useMemo(() => exportLevelsJson(draft), [draft]);
  const hasErrors = errors.length > 0;
  const canSaveFile = typeof window !== 'undefined' && 'showSaveFilePicker' in window;

  const handleExport = () => {
    downloadText('levels.json', exportText);
    setSaveNotice(t('editor.exported'));
    notify(t('editor.exported'), 'ok');
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = validateLevelsData(parsed, lang);
      if (!result.data) {
        setErrors([t('editor.importRejected'), ...result.errors].slice(0, 20));
        return;
      }
      setDraft(result.data);
      setSelectedId(result.data.levels[0]?.id ?? '');
      setErrors([]);
      setWarnings(result.warnings);
      setPreview(null);
      applyLevelsData(result.data);
      saveDraft(result.data);
      setDraftActive(true);
      setSaveNotice(t('editor.importedNotice', { name: file.name }));
      notify(t('editor.importedToast'), 'ok');
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setErrors([t('editor.importFailed', { detail })]);
    }
  };

  const handleSaveFile = async () => {
    if (!canSaveFile || hasErrors) return;
    type Writable = { write: (data: string) => Promise<void>; close: () => Promise<void> };
    type Picker = (options?: unknown) => Promise<{ createWritable: () => Promise<Writable>; name?: string }>;
    const picker = (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;
    if (!picker) return;
    try {
      const handle = await picker({
        suggestedName: 'levels.json',
        types: [{ description: t('editor.fileType'), accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(exportText);
      await writable.close();
      const name = handle.name ?? 'levels.json';
      setSaveNotice(t('editor.savedNotice', { name }));
      notify(t('editor.savedNotice', { name }), 'ok');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const detail = error instanceof Error ? error.message : String(error);
      setSaveNotice('');
      setErrors([t('editor.saveFailed', { detail })]);
    }
  };

  const handleResetDefaults = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    setConfirmReset(false);
    clearDraft();
    const data = resetToBuiltinLevels();
    setDraft(data);
    const index = Math.max(0, Math.min(data.levels.length - 1, useGame.getState().levelIndex));
    setSelectedId(data.levels[index]?.id ?? '');
    setErrors([]);
    setWarnings([]);
    setPreview(null);
    setDraftActive(false);
    setSaveNotice(t('editor.resetNotice'));
    notify(t('editor.resetNotice'), 'ok');
  };

  const worldOf = (id: WorldId): WorldInfo | undefined => draft.worlds.find((world) => world.id === id);

  return (
    <div className="editor-overlay">
      <div
        className="editor-shell"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
        ref={shellRef}
        tabIndex={-1}
      >
        <header className="ed-head">
          <div className="ed-head-title">
            <span className="eyebrow">
              <IconEdit size={13} /> {t('editor.teacherMode')}
            </span>
            <h2 id="editor-title">{t('editor.title')}</h2>
          </div>
          <span
            className={`ed-status${hasErrors ? ' is-error' : draftActive ? ' is-draft' : ' is-default'}`}
            title={
              hasErrors
                ? t('editor.status.errorTitle')
                : draftActive
                  ? t('editor.status.draftTitle')
                  : t('editor.status.defaultTitle')
            }
          >
            {hasErrors
              ? t(errors.length === 1 ? 'editor.status.errorOne' : 'editor.status.errorMany', {
                  n: errors.length,
                })
              : draftActive
                ? t('editor.status.draft')
                : t('editor.status.default')}
          </span>
          <div className="ed-actions">
            <button
              type="button"
              className="ed-btn ed-help-btn"
              onClick={() => setShowGuide(true)}
              title={t('editor.helpTitle')}
            >
              <IconHelp size={15} />
              <span>{t('editor.help')}</span>
            </button>
            <button
              type="button"
              className="ed-btn"
              onClick={handleExport}
              title={t('editor.downloadTitle')}
              disabled={hasErrors}
            >
              <IconDownload size={15} />
              <span>{t('editor.download')}</span>
            </button>
            <button
              type="button"
              className="ed-btn"
              onClick={() => fileInputRef.current?.click()}
              title={t('editor.importTitle')}
            >
              <IconUpload size={15} />
              <span>{t('editor.importFile')}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              tabIndex={-1}
              aria-label={t('editor.importAria')}
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="ed-btn"
              onClick={handleSaveFile}
              disabled={!canSaveFile || hasErrors}
              title={!canSaveFile ? t('editor.saveNoPicker') : t('editor.saveTitle')}
            >
              <IconSave size={15} />
              <span>{t('editor.saveFile')}</span>
            </button>
            <button
              type="button"
              className={`ed-btn danger${confirmReset ? ' is-confirming' : ''}`}
              onClick={handleResetDefaults}
              title={confirmReset ? t('editor.resetConfirmTitle') : t('editor.resetTitle')}
            >
              <IconReset size={15} />
              <span>{confirmReset ? t('editor.confirm') : t('editor.reset')}</span>
            </button>
            <button
              type="button"
              className="ed-close"
              onClick={closeEditor}
              aria-label={t('editor.closeAria')}
              title={t('common.closeEsc')}
            >
              <IconX size={17} />
              <span>{t('common.close')}</span>
            </button>
          </div>
        </header>

        {(errors.length > 0 || warnings.length > 0 || saveNotice) && (
          <div className="ed-issues-wrap">
            {errors.length > 0 && (
              <div className="ed-issues is-error" role="alert">
                <b>{t('editor.errorsTitle', { n: errors.length })}</b>
                <ul>
                  {errors.slice(0, 5).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
                {errors.length > 5 && <span>{t('editor.moreErrors', { n: errors.length - 5 })}</span>}
              </div>
            )}
            {warnings.length > 0 && (
              <div className="ed-issues is-warn" role="status">
                <b>{t('editor.warningsTitle', { n: warnings.length })}</b>
                <ul>
                  {warnings.slice(0, 3).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
                {warnings.length > 3 && <span>{t('editor.moreWarnings', { n: warnings.length - 3 })}</span>}
              </div>
            )}
            {saveNotice && <div className="ed-save-notice">{saveNotice}</div>}
          </div>
        )}

        <div className="ed-body">
          <aside className="ed-side" aria-label={t('editor.sideAria')}>
            <div className="ed-side-list" role="listbox" aria-label={t('picker.title')}>
              {draft.levels.map((level, index) => {
                const active = selected?.id === level.id;
                return (
                  <button
                    key={`${level.id}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`ed-level${active ? ' is-active' : ''}`}
                    title={`${sectorLabel({ sector: index + 1 }, lang)} · ${level.name}`}
                    onClick={() => {
                      setSelectedId(level.id);
                      setPreview(null);
                    }}
                  >
                    <span className="ed-level-num">{String(index + 1).padStart(2, '0')}</span>
                    <span className="ed-level-text">
                      <b>{level.name || t('editor.unnamed')}</b>
                      <em>{t('topbar.worldLabel', { id: level.world })}</em>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ed-side-actions" role="group" aria-label={t('editor.manageAria')}>
              <button
                type="button"
                className="ed-side-btn is-primary"
                onClick={addSector}
                title={t('editor.addTitle')}
                aria-label={t('editor.addAria')}
              >
                <IconPlus size={15} />
                <span>{t('editor.newSector')}</span>
              </button>
              <button
                type="button"
                className="ed-side-btn"
                onClick={duplicateSector}
                title={t('editor.dupTitle')}
                aria-label={t('editor.dupAria')}
              >
                <IconCopy size={14} />
                <span>{t('editor.duplicate')}</span>
              </button>
              <button
                type="button"
                className="ed-side-btn"
                onClick={() => moveSector(-1)}
                disabled={selectedIndex <= 0}
                title={t('editor.upTitle')}
                aria-label={t('editor.upAria')}
              >
                <IconArrowUp size={14} />
                <span>{t('editor.up')}</span>
              </button>
              <button
                type="button"
                className="ed-side-btn"
                onClick={() => moveSector(1)}
                disabled={selectedIndex >= draft.levels.length - 1}
                title={t('editor.downTitle')}
                aria-label={t('editor.downAria')}
              >
                <IconArrowDown size={14} />
                <span>{t('editor.down')}</span>
              </button>
              <button
                type="button"
                className={`ed-side-btn danger is-wide${confirmDelete ? ' is-confirming' : ''}`}
                onClick={deleteSector}
                disabled={draft.levels.length <= 1}
                title={confirmDelete ? t('editor.deleteConfirmTitle') : t('editor.deleteTitle')}
                aria-label={t('editor.deleteAria')}
              >
                <IconTrash size={14} />
                <span>{confirmDelete ? t('editor.confirm') : t('editor.delete')}</span>
              </button>
            </div>
          </aside>

          <main className="ed-main">
            {showGuide && (
              <section className="ed-guide" aria-labelledby="ed-guide-title">
                <div className="ed-guide-head">
                  <h3 id="ed-guide-title">{t('editor.guide.title')}</h3>
                  <button
                    type="button"
                    className="ed-guide-x"
                    onClick={closeGuide}
                    aria-label={t('editor.guide.closeAria')}
                    title={t('editor.guide.closeTitle')}
                  >
                    <IconX size={15} />
                  </button>
                </div>
                <ol className="ed-guide-steps">
                  <li>
                    <b>1</b>
                    <span>
                      <strong>{t('editor.guide.s1Lead')}</strong> {t('editor.guide.s1Rest')}
                    </span>
                  </li>
                  <li>
                    <b>2</b>
                    <span>
                      <strong>{t('editor.guide.s2Lead')}</strong> {t('editor.guide.s2Rest')}
                    </span>
                  </li>
                  <li>
                    <b>3</b>
                    <span>
                      <strong>{t('editor.guide.s3Lead')}</strong> {t('editor.guide.s3Rest')}
                    </span>
                  </li>
                  <li>
                    <b>4</b>
                    <span>
                      <strong>{t('editor.guide.s4Lead')}</strong> {t('editor.guide.s4Rest')}
                    </span>
                  </li>
                </ol>
                <div className="ed-guide-foot">
                  <label className="ed-check">
                    <input
                      type="checkbox"
                      checked={dontShowGuide}
                      onChange={(event) => setDontShowGuide(event.target.checked)}
                    />
                    <span>{t('editor.guide.dontShow')}</span>
                  </label>
                  <button type="button" className="btn-primary small" onClick={closeGuide}>
                    {t('help.gotIt')}
                  </button>
                </div>
              </section>
            )}
            <div className="ed-tabs" role="tablist" aria-label={t('editor.tabsAria')}>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'sector'}
                className={tab === 'sector' ? 'is-active' : undefined}
                onClick={() => setTab('sector')}
              >
                {t('editor.tabSector')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'story'}
                className={tab === 'story' ? 'is-active' : undefined}
                onClick={() => setTab('story')}
              >
                {t('editor.tabStory')}
              </button>
            </div>

            {tab === 'sector' && selected && (
              <div className="ed-sector">
                <div className="ed-form">
                  <section className="ed-section">
                    <h3>
                      <span className="ed-num">{String(selectedIndex + 1).padStart(2, '0')}</span>{' '}
                      {t('editor.section.identity')}
                    </h3>
                    <div className="ed-grid-fields">
                      <Field label="ID" hint={t('editor.field.idHint')}>
                        <input className="ed-input" value={selected.id} readOnly />
                      </Field>
                      <Field label={t('editor.field.name')}>
                        <input
                          className="ed-input"
                          value={selected.name}
                          onChange={(event) => updateSelected((level) => ({ ...level, name: event.target.value }))}
                        />
                      </Field>
                      <Field label={t('editor.field.world')}>
                        <select
                          className="ed-input"
                          value={selected.world}
                          onChange={(event) =>
                            updateSelected((level) => ({ ...level, world: Number(event.target.value) as WorldId }))
                          }
                        >
                          {WORLD_IDS.map((id) => (
                            <option key={id} value={id}>
                              {t('editor.worldOption', {
                                id,
                                name: worldOf(id)?.name ?? t('editor.worldFallback'),
                              })}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t('editor.field.chapter')}>
                        <input
                          className="ed-input"
                          value={selected.chapter}
                          onChange={(event) => updateSelected((level) => ({ ...level, chapter: event.target.value }))}
                        />
                      </Field>
                    </div>
                  </section>

                  <section className="ed-section">
                    <h3>{t('editor.section.texts')}</h3>
                    <div className="ed-grid-fields">
                      <Field label={t('editor.field.summary')} wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={selected.summary}
                          onChange={(event) => updateSelected((level) => ({ ...level, summary: event.target.value }))}
                        />
                      </Field>
                      <Field label={t('editor.field.objective')} wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={selected.objective}
                          onChange={(event) => updateSelected((level) => ({ ...level, objective: event.target.value }))}
                        />
                      </Field>
                      <Field label={t('editor.field.log')} hint={t('editor.field.logHint')} wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={selected.log}
                          onChange={(event) => updateSelected((level) => ({ ...level, log: event.target.value }))}
                        />
                      </Field>
                      <Field label={t('editor.field.conceptTitle')}>
                        <input
                          className="ed-input"
                          value={selected.concept.title}
                          onChange={(event) =>
                            updateSelected((level) => ({
                              ...level,
                              concept: { ...level.concept, title: event.target.value },
                            }))
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.conceptBadge')}>
                        <input
                          className="ed-input"
                          value={selected.concept.badge}
                          onChange={(event) =>
                            updateSelected((level) => ({
                              ...level,
                              concept: { ...level.concept, badge: event.target.value },
                            }))
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.conceptBody')} wide>
                        <textarea
                          className="ed-input"
                          rows={3}
                          value={selected.concept.body}
                          onChange={(event) =>
                            updateSelected((level) => ({
                              ...level,
                              concept: { ...level.concept, body: event.target.value },
                            }))
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.conceptSnippet')} hint={t('editor.field.conceptSnippetHint')} wide>
                        <textarea
                          className="ed-input ed-mono"
                          rows={3}
                          value={selected.concept.snippet ?? ''}
                          onChange={(event) => {
                            const value = event.target.value;
                            updateSelected((level) => {
                              const concept = { ...level.concept };
                              if (value.trim()) concept.snippet = value;
                              else delete concept.snippet;
                              return { ...level, concept };
                            });
                          }}
                        />
                      </Field>
                    </div>
                  </section>

                  <section className="ed-section">
                    <h3>{t('editor.section.tools')}</h3>
                    <div className="ed-checks" role="group" aria-label={t('editor.toolsAria')}>
                      {TOOL_IDS.map((tool) => {
                        const on = selected.tools.includes(tool);
                        return (
                          <label key={tool} className={`ed-check tone-${tool}${on ? ' is-on' : ''}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() =>
                                updateSelected((level) => ({
                                  ...level,
                                  tools: on
                                    ? level.tools.filter((item) => item !== tool)
                                    : ([...level.tools, tool] as ToolId[]),
                                }))
                              }
                            />
                            <ToolGlyph kind={tool} size={14} />
                            <span>{toolLabel(tool, lang)}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="ed-checks" role="group" aria-label={t('editor.condsAria')}>
                      {COND_IDS.map((cond) => {
                        const on = selected.conditions.includes(cond);
                        return (
                          <label key={cond} className={`ed-check is-cond${on ? ' is-on' : ''}`}>
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() =>
                                updateSelected((level) => ({
                                  ...level,
                                  conditions: on
                                    ? level.conditions.filter((item) => item !== cond)
                                    : ([...level.conditions, cond] as CondId[]),
                                }))
                              }
                            />
                            <span>{conditionDotLabel(cond, lang)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </section>

                  <section className="ed-section">
                    <h3>{t('editor.section.stars')}</h3>
                    <div className="ed-grid-fields">
                      <Field label={t('editor.field.par')} hint={t('editor.field.parHint')}>
                        <input
                          className="ed-input"
                          type="number"
                          min={1}
                          value={Number.isFinite(selected.par) ? selected.par : ''}
                          onChange={(event) =>
                            updateSelected((level) => ({ ...level, par: Number(event.target.value) }))
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.par2')} hint={t('editor.field.par2Hint')}>
                        <input
                          className="ed-input"
                          type="number"
                          min={1}
                          value={Number.isFinite(selected.par2) ? selected.par2 : ''}
                          onChange={(event) =>
                            updateSelected((level) => ({ ...level, par2: Number(event.target.value) }))
                          }
                        />
                      </Field>
                      <div className="ed-field is-wide">
                        <span className="ed-label">{t('editor.field.difficulty')}</span>
                        <div className="ed-modes" role="group" aria-label={t('editor.difficultyAria')}>
                          {DIFFICULTY_IDS.map((value) => (
                            <button
                              key={value}
                              type="button"
                              className={selected.difficulty === value ? 'is-active' : ''}
                              onClick={() =>
                                updateSelected((level) => ({ ...level, difficulty: value }))
                              }
                              title={t('editor.difficultyTitle', {
                                value,
                                label: difficultyLabel(value, lang),
                              })}
                            >
                              {value} · {difficultyLabel(value, lang)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="ed-check is-wide is-challenge">
                        <input
                          type="checkbox"
                          checked={Boolean(selected.challenge)}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            updateSelected((level) => {
                              const copy = { ...level };
                              if (checked) copy.challenge = true;
                              else delete copy.challenge;
                              return copy;
                            });
                          }}
                        />
                        <span>{t('editor.field.challenge')}</span>
                      </label>
                    </div>
                  </section>

                  <section className="ed-section">
                    <div className="ed-section-head">
                      <h3>{t('editor.section.grid')}</h3>
                      <div className="ed-modes" role="group" aria-label={t('editor.grid.aria')}>
                        {GRID_MODES.map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            className={`ed-mode ed-mode-${mode.id}${gridMode === mode.id ? ' is-active' : ''}`}
                            aria-pressed={gridMode === mode.id}
                            onClick={() => setGridMode(mode.id)}
                            title={t(mode.hintKey)}
                          >
                            {t(mode.labelKey)}
                          </button>
                        ))}
                        <button type="button" className="ed-clear-grid" onClick={clearGrid} title={t('editor.grid.clearTitle')}>
                          {t('editor.grid.clear')}
                        </button>
                      </div>
                    </div>
                    <p className="ed-grid-instruction" role="status" aria-live="polite">
                      <b>{t(GRID_MODES.find((mode) => mode.id === gridMode)?.labelKey ?? 'editor.grid.tile')}:</b>{' '}
                      {t(GRID_MODES.find((mode) => mode.id === gridMode)?.hintKey ?? 'editor.grid.tileHint')}
                    </p>
                    <div className="ed-grid-tools">
                      <div className="ed-grid-wrap">
                        {gridBounds && (
                          <div
                            className="ed-grid"
                            style={{ gridTemplateColumns: `repeat(${gridBounds.xList.length}, 34px)` }}
                            role="grid"
                            aria-label={t('editor.grid.gridAria')}
                          >
                            {gridBounds.yList.map((y) =>
                              gridBounds.xList.map((x) => {
                                const isTile = selected.tiles.some(([tx, ty]) => tx === x && ty === y);
                                const isBeacon = selected.beacons.some(([bx, by]) => bx === x && by === y);
                                const isStart = selected.start.x === x && selected.start.y === y;
                                const label = `${t('editor.grid.cell', { x, y })}${
                                  isTile ? t('editor.grid.cellTile') : ''
                                }${isBeacon ? t('editor.grid.cellBeacon') : ''}${
                                  isStart ? t('editor.grid.cellStart') : ''
                                }`;
                                return (
                                  <button
                                    key={`${x},${y}`}
                                    type="button"
                                    className={`ed-cell${isTile ? ' is-tile' : ''}${isBeacon ? ' is-beacon' : ''}${isStart ? ' is-start' : ''}`}
                                    onClick={() => onCellClick(x, y)}
                                    title={label}
                                    aria-label={label}
                                    aria-pressed={gridMode === 'tile' ? isTile : gridMode === 'beacon' ? isBeacon : isStart}
                                  >
                                    {isTile && <span className="ed-cell-tile" aria-hidden="true" />}
                                    {isBeacon && <span className="ed-cell-beacon" aria-hidden="true" />}
                                    {isStart && <span className="ed-cell-start" aria-hidden="true" />}
                                  </button>
                                );
                              }),
                            )}
                          </div>
                        )}
                        {!gridBounds && (
                          <p className="ed-grid-hint">{t('editor.grid.emptyHint')}</p>
                        )}
                      </div>
                      <div className="ed-grid-side">
                        <Field label={t('editor.field.startDir')}>
                          <select
                            className="ed-input"
                            value={selected.start.dir}
                            onChange={(event) => {
                              const dir = event.target.value as Dir;
                              updateSelected((level) => ({ ...level, start: { ...level.start, dir } }));
                            }}
                          >
                            {DIR_OPTIONS.map((dir) => (
                              <option key={dir} value={dir}>
                                {dirLabel(dir, lang)} ({dir})
                              </option>
                            ))}
                          </select>
                        </Field>
                        <div className="ed-grid-stats">
                          <span>
                            {t('editor.grid.tiles')} <b>{selected.tiles.length}</b>
                          </span>
                          <span>
                            {t('editor.grid.beacons')} <b>{selected.beacons.length}</b>
                          </span>
                          <span>
                            {t('editor.grid.startStat')} <b>({selected.start.x}, {selected.start.y})</b>
                          </span>
                        </div>
                        <p className="ed-grid-hint">
                          {t('editor.grid.beaconsHint', { n: selected.beacons.length })}
                        </p>
                      </div>
                    </div>
                  </section>
                </div>

                <aside className="ed-preview" aria-label={t('editor.preview.aria')}>
                  <div className="ed-preview-head">
                    <h3>{t('editor.preview.title')}</h3>
                    <button type="button" className="btn-primary small" onClick={runTest} title={t('editor.preview.runTitle')}>
                      <IconPlay size={13} />
                      <span>{t('editor.preview.run')}</span>
                    </button>
                  </div>
                  <div className="ed-preview-scene">
                    <Scene
                      level={selected}
                      probe={previewFrame?.probe ?? selected.start}
                      lit={previewFrame?.lit ?? selected.beacons.map(() => false)}
                      complete={previewFrame?.kind === 'success'}
                      lang={lang}
                    />
                  </div>
                  {preview ? (
                    <div className={`ed-test-result${preview.ok ? ' is-ok' : ' is-fail'}`} role="status">
                      <b>{preview.ok ? t('editor.preview.ok') : t('editor.preview.fail')}</b>
                      <span>
                        {t('editor.preview.stats', { blocks: preview.blocks, steps: preview.steps })}
                        {preview.ok ? ` · ${t('editor.preview.stars', { n: preview.stars })}` : ''}
                      </span>
                      <em>{preview.message}</em>
                    </div>
                  ) : (
                    <p className="ed-preview-hint">
                      {t('editor.preview.hint')}
                    </p>
                  )}
                </aside>
              </div>
            )}

            {tab === 'story' && (
              <div className="ed-story">
                <section className="ed-section">
                  <h3>{t('editor.tabStory')}</h3>
                  <div className="ed-grid-fields">
                    <Field label={t('editor.field.title')} wide>
                      <input
                        className="ed-input"
                        value={draft.story.title}
                        onChange={(event) =>
                          applyNext({ ...draft, story: { ...draft.story, title: event.target.value } })
                        }
                      />
                    </Field>
                    <Field label={t('editor.field.epilogue')} hint={t('editor.field.epilogueHint')} wide>
                      <textarea
                        className="ed-input"
                        rows={5}
                        value={draft.story.epilogue}
                        onChange={(event) =>
                          applyNext({ ...draft, story: { ...draft.story, epilogue: event.target.value } })
                        }
                      />
                    </Field>
                  </div>
                </section>
                {draft.worlds.map((world) => (
                  <section className="ed-section" key={world.id}>
                    <h3>
                      <span className="ed-num" style={{ background: world.accent }} />{' '}
                      {t('topbar.worldLabel', { id: world.id })}
                    </h3>
                    <div className="ed-grid-fields">
                      <Field label={t('editor.field.worldName')}>
                        <input
                          className="ed-input"
                          value={world.name}
                          onChange={(event) =>
                            applyNext({
                              ...draft,
                              worlds: draft.worlds.map((item) =>
                                item.id === world.id ? { ...item, name: event.target.value } : item,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.worldShort')}>
                        <input
                          className="ed-input"
                          value={world.short}
                          onChange={(event) =>
                            applyNext({
                              ...draft,
                              worlds: draft.worlds.map((item) =>
                                item.id === world.id ? { ...item, short: event.target.value } : item,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.worldChapter')}>
                        <input
                          className="ed-input"
                          value={world.chapter}
                          onChange={(event) =>
                            applyNext({
                              ...draft,
                              worlds: draft.worlds.map((item) =>
                                item.id === world.id ? { ...item, chapter: event.target.value } : item,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.accent')}>
                        <input
                          className="ed-input ed-color"
                          type="color"
                          value={/^#[0-9a-fA-F]{6}$/.test(world.accent) ? world.accent : '#6ccbff'}
                          onChange={(event) =>
                            applyNext({
                              ...draft,
                              worlds: draft.worlds.map((item) =>
                                item.id === world.id ? { ...item, accent: event.target.value } : item,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={t('editor.field.worldIntro')} hint={t('editor.field.worldIntroHint')} wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={world.intro}
                          onChange={(event) =>
                            applyNext({
                              ...draft,
                              worlds: draft.worlds.map((item) =>
                                item.id === world.id ? { ...item, intro: event.target.value } : item,
                              ),
                            })
                          }
                        />
                      </Field>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
