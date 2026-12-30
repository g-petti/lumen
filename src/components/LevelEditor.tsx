import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  COND_IDS,
  TOOL_IDS,
  TOOL_LABEL,
  conditionDotLabel,
  countBlocks,
  tree,
} from '../game/blocks';
import { clearDraft, draftExists, exportLevelsJson, saveDraft } from '../game/draft';
import { simulate, starsFor, type Simulation } from '../game/engine';
import {
  DIFFICULTY_IDS,
  DIFFICULTY_LABEL,
  WORLD_IDS,
  applyLevelsData,
  defaultDifficultyFor,
  getLevelsData,
  resetToBuiltinLevels,
  sectorLabel,
  serializeLevelsData,
  validateLevelsData,
} from '../game/levels';
import { useGame } from '../game/store';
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

const DIR_OPTIONS: { value: Dir; label: string }[] = [
  { value: 'E', label: 'Est' },
  { value: 'N', label: 'Nord' },
  { value: 'W', label: 'Ovest' },
  { value: 'S', label: 'Sud' },
];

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

const GRID_MODES: { id: GridMode; label: string; hint: string }[] = [
  { id: 'tile', label: 'Piattaforma', hint: 'Clicca una cella per attivare o spegnere la piattaforma.' },
  { id: 'beacon', label: 'Fari', hint: 'Clicca una cella per mettere o togliere un faro (la cella viene aggiunta se manca).' },
  { id: 'start', label: 'Partenza', hint: 'Clicca una cella per spostare lì la sonda di partenza.' },
];

function renumber(levels: Level[]): Level[] {
  return levels.map((level, index) => ({ ...level, sector: index + 1 }));
}

function uniqueId(base: string, taken: Set<string>): string {
  const clean = base
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  let candidate = clean || 'settore';
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${clean || 'settore'}-${n}`;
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
    const validation = validateLevelsData(serializeLevelsData(next));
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
    const id = uniqueId(`s${String(draft.levels.length + 1).padStart(2, '0')}-nuovo-settore`, taken);
    const created: Level = {
      id,
      sector: draft.levels.length + 1,
      world: selected.world,
      name: 'Nuovo settore',
      chapter: selected.chapter,
      summary: 'Descrizione breve del nuovo settore.',
      log: '«Una nuova riga di diario.»',
      objective: 'Accendi i 2 fari.',
      concept: {
        title: 'Nuovo concetto',
        badge: `${String(draft.levels.length + 1).padStart(2, '0')} · Nuovo`,
        body: 'Spiega qui il concetto chiave del settore.',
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
    copy.id = uniqueId(`${selected.id}-copia`, taken);
    copy.name = `${selected.name} (copia)`;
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
      setErrors(['Serve almeno un settore.']);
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
      const simulation = simulate(selected, selected.solution);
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
        message: `Impossibile provare la soluzione: ${detail}`,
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
    setSaveNotice('Copia levels.json scaricata.');
    notify('Copia levels.json scaricata.', 'ok');
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = validateLevelsData(parsed);
      if (!result.data) {
        setErrors(['Importazione rifiutata: il file non è valido.', ...result.errors].slice(0, 20));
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
      setSaveNotice(`File importato: ${file.name}.`);
      notify('Livelli importati e applicati.', 'ok');
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setErrors([`Importazione non riuscita: ${detail}`]);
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
        types: [{ description: 'Livelli LUMEN (JSON)', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(exportText);
      await writable.close();
      const name = handle.name ?? 'levels.json';
      setSaveNotice(`File salvato: ${name}.`);
      notify(`File salvato: ${name}.`, 'ok');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const detail = error instanceof Error ? error.message : String(error);
      setSaveNotice('');
      setErrors([`Salvataggio diretto non riuscito: ${detail}. Usa «Scarica copia».`]);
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
    setSaveNotice('Livelli originali ripristinati.');
    notify('Livelli originali ripristinati.', 'ok');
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
              <IconEdit size={13} /> Modalità docente
            </span>
            <h2 id="editor-title">Editor dei settori</h2>
          </div>
          <span
            className={`ed-status${hasErrors ? ' is-error' : draftActive ? ' is-draft' : ' is-default'}`}
            title={
              hasErrors
                ? 'La bozza contiene errori e non è applicata al gioco'
                : draftActive
                  ? 'Modifiche salvate su questo computer'
                  : 'Livelli originali'
            }
          >
            {hasErrors ? `${errors.length} errori` : draftActive ? 'salvato qui' : 'originali'}
          </span>
          <div className="ed-actions">
            <button
              type="button"
              className="ed-btn ed-help-btn"
              onClick={() => setShowGuide(true)}
              title="Rivedi la guida: come si usa l’editor"
            >
              <IconHelp size={15} />
              <span>Guida</span>
            </button>
            <button
              type="button"
              className="ed-btn"
              onClick={handleExport}
              title="Scarica una copia di levels.json"
              disabled={hasErrors}
            >
              <IconDownload size={15} />
              <span>Scarica copia</span>
            </button>
            <button
              type="button"
              className="ed-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Importa un file levels.json"
            >
              <IconUpload size={15} />
              <span>Importa file</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              tabIndex={-1}
              aria-label="Importa levels.json"
              onChange={handleImportFile}
            />
            <button
              type="button"
              className="ed-btn"
              onClick={handleSaveFile}
              disabled={!canSaveFile || hasErrors}
              title={
                !canSaveFile
                  ? 'Salvataggio diretto disponibile in Chrome/Edge. Usa «Scarica copia».'
                  : 'Scrivi direttamente sul file levels.json'
              }
            >
              <IconSave size={15} />
              <span>Salva su file</span>
            </button>
            <button
              type="button"
              className={`ed-btn danger${confirmReset ? ' is-confirming' : ''}`}
              onClick={handleResetDefaults}
              title={
                confirmReset
                  ? 'Clicca di nuovo: ripristina i livelli originali'
                  : 'Ripristina i livelli originali'
              }
            >
              <IconReset size={15} />
              <span>{confirmReset ? 'Confermi?' : 'Ripristina'}</span>
            </button>
            <button
              type="button"
              className="ed-close"
              onClick={closeEditor}
              aria-label="Chiudi l’editor dei settori"
              title="Chiudi (Esc)"
            >
              <IconX size={17} />
              <span>Chiudi</span>
            </button>
          </div>
        </header>

        {(errors.length > 0 || warnings.length > 0 || saveNotice) && (
          <div className="ed-issues-wrap">
            {errors.length > 0 && (
              <div className="ed-issues is-error" role="alert">
                <b>Da correggere ({errors.length})</b>
                <ul>
                  {errors.slice(0, 5).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
                {errors.length > 5 && <span>…e altri {errors.length - 5} errori.</span>}
              </div>
            )}
            {warnings.length > 0 && (
              <div className="ed-issues is-warn" role="status">
                <b>Avvisi ({warnings.length})</b>
                <ul>
                  {warnings.slice(0, 3).map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
                {warnings.length > 3 && <span>…e altri {warnings.length - 3} avvisi.</span>}
              </div>
            )}
            {saveNotice && <div className="ed-save-notice">{saveNotice}</div>}
          </div>
        )}

        <div className="ed-body">
          <aside className="ed-side" aria-label="Elenco dei settori">
            <div className="ed-side-list" role="listbox" aria-label="Settori">
              {draft.levels.map((level, index) => {
                const active = selected?.id === level.id;
                return (
                  <button
                    key={`${level.id}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`ed-level${active ? ' is-active' : ''}`}
                    title={`${sectorLabel({ sector: index + 1 })} · ${level.name}`}
                    onClick={() => {
                      setSelectedId(level.id);
                      setPreview(null);
                    }}
                  >
                    <span className="ed-level-num">{String(index + 1).padStart(2, '0')}</span>
                    <span className="ed-level-text">
                      <b>{level.name || 'Senza nome'}</b>
                      <em>Mondo {level.world}</em>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ed-side-actions" role="group" aria-label="Gestisci settori">
              <button
                type="button"
                className="ed-side-btn is-primary"
                onClick={addSector}
                title="Aggiungi un settore dopo quello selezionato"
                aria-label="Aggiungi settore"
              >
                <IconPlus size={15} />
                <span>Nuovo settore</span>
              </button>
              <button
                type="button"
                className="ed-side-btn"
                onClick={duplicateSector}
                title="Duplica il settore selezionato"
                aria-label="Duplica settore"
              >
                <IconCopy size={14} />
                <span>Duplica</span>
              </button>
              <button
                type="button"
                className="ed-side-btn"
                onClick={() => moveSector(-1)}
                disabled={selectedIndex <= 0}
                title="Sposta il settore su"
                aria-label="Sposta settore su"
              >
                <IconArrowUp size={14} />
                <span>Su</span>
              </button>
              <button
                type="button"
                className="ed-side-btn"
                onClick={() => moveSector(1)}
                disabled={selectedIndex >= draft.levels.length - 1}
                title="Sposta il settore giù"
                aria-label="Sposta settore giù"
              >
                <IconArrowDown size={14} />
                <span>Giù</span>
              </button>
              <button
                type="button"
                className={`ed-side-btn danger is-wide${confirmDelete ? ' is-confirming' : ''}`}
                onClick={deleteSector}
                disabled={draft.levels.length <= 1}
                title={
                  confirmDelete
                    ? 'Clicca di nuovo per eliminare il settore'
                    : 'Elimina il settore selezionato'
                }
                aria-label="Elimina settore"
              >
                <IconTrash size={14} />
                <span>{confirmDelete ? 'Confermi?' : 'Elimina'}</span>
              </button>
            </div>
          </aside>

          <main className="ed-main">
            {showGuide && (
              <section className="ed-guide" aria-labelledby="ed-guide-title">
                <div className="ed-guide-head">
                  <h3 id="ed-guide-title">Come si usa l’editor</h3>
                  <button
                    type="button"
                    className="ed-guide-x"
                    onClick={closeGuide}
                    aria-label="Chiudi la guida dell’editor"
                    title="Chiudi la guida"
                  >
                    <IconX size={15} />
                  </button>
                </div>
                <ol className="ed-guide-steps">
                  <li>
                    <b>1</b>
                    <span>
                      <strong>Scegli il settore</strong> da modificare nell’elenco a sinistra.
                    </span>
                  </li>
                  <li>
                    <b>2</b>
                    <span>
                      <strong>Cambia i testi e i dati</strong> qui a destra: nome, obiettivo, strumenti, stelle.
                    </span>
                  </li>
                  <li>
                    <b>3</b>
                    <span>
                      <strong>Per la griglia</strong> scegli Piattaforma, Fari o Partenza, poi clicca le celle.
                    </span>
                  </li>
                  <li>
                    <b>4</b>
                    <span>
                      <strong>Prova la soluzione</strong> con «Prova soluzione» e salva con «Salva su file» o «Scarica
                      copia». Le modifiche restano già salvate su questo computer.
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
                    <span>Non mostrare più</span>
                  </label>
                  <button type="button" className="btn-primary small" onClick={closeGuide}>
                    Ho capito
                  </button>
                </div>
              </section>
            )}
            <div className="ed-tabs" role="tablist" aria-label="Contenuti dell’editor">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'sector'}
                className={tab === 'sector' ? 'is-active' : undefined}
                onClick={() => setTab('sector')}
              >
                Settore
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'story'}
                className={tab === 'story' ? 'is-active' : undefined}
                onClick={() => setTab('story')}
              >
                Storia
              </button>
            </div>

            {tab === 'sector' && selected && (
              <div className="ed-sector">
                <div className="ed-form">
                  <section className="ed-section">
                    <h3>
                      <span className="ed-num">{String(selectedIndex + 1).padStart(2, '0')}</span> Identità
                    </h3>
                    <div className="ed-grid-fields">
                      <Field label="ID" hint="Identificativo del settore; viene letto da soli.">
                        <input className="ed-input" value={selected.id} readOnly />
                      </Field>
                      <Field label="Nome">
                        <input
                          className="ed-input"
                          value={selected.name}
                          onChange={(event) => updateSelected((level) => ({ ...level, name: event.target.value }))}
                        />
                      </Field>
                      <Field label="Mondo">
                        <select
                          className="ed-input"
                          value={selected.world}
                          onChange={(event) =>
                            updateSelected((level) => ({ ...level, world: Number(event.target.value) as WorldId }))
                          }
                        >
                          {WORLD_IDS.map((id) => (
                            <option key={id} value={id}>
                              {id} · {worldOf(id)?.name ?? 'Mondo'}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Capitolo">
                        <input
                          className="ed-input"
                          value={selected.chapter}
                          onChange={(event) => updateSelected((level) => ({ ...level, chapter: event.target.value }))}
                        />
                      </Field>
                    </div>
                  </section>

                  <section className="ed-section">
                    <h3>Testi</h3>
                    <div className="ed-grid-fields">
                      <Field label="Riassunto" wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={selected.summary}
                          onChange={(event) => updateSelected((level) => ({ ...level, summary: event.target.value }))}
                        />
                      </Field>
                      <Field label="Obiettivo" wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={selected.objective}
                          onChange={(event) => updateSelected((level) => ({ ...level, objective: event.target.value }))}
                        />
                      </Field>
                      <Field label="Riga di diario" hint="Frase del Prof. Netto mostrata nella mappa" wide>
                        <textarea
                          className="ed-input"
                          rows={2}
                          value={selected.log}
                          onChange={(event) => updateSelected((level) => ({ ...level, log: event.target.value }))}
                        />
                      </Field>
                      <Field label="Concetto · titolo">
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
                      <Field label="Concetto · etichetta">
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
                      <Field label="Concetto · testo" wide>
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
                      <Field label="Concetto · esempio Python" hint="Facoltativo. Vuoto per nascondere l’esempio." wide>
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
                    <h3>Strumenti e condizioni</h3>
                    <div className="ed-checks" role="group" aria-label="Strumenti disponibili">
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
                            <span>{TOOL_LABEL[tool]}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="ed-checks" role="group" aria-label="Condizioni disponibili">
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
                            <span>{conditionDotLabel(cond)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </section>

                  <section className="ed-section">
                    <h3>Stelle e sfida</h3>
                    <div className="ed-grid-fields">
                      <Field label="3★ entro (par)" hint="Numero massimo di blocchi per 3 stelle">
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
                      <Field label="2★ entro (par2)" hint="Numero massimo di blocchi per 2 stelle">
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
                        <span className="ed-label">Difficoltà</span>
                        <div className="ed-modes" role="group" aria-label="Difficoltà del settore">
                          {DIFFICULTY_IDS.map((value) => (
                            <button
                              key={value}
                              type="button"
                              className={selected.difficulty === value ? 'is-active' : ''}
                              onClick={() =>
                                updateSelected((level) => ({ ...level, difficulty: value }))
                              }
                              title={`Difficoltà ${value} di 4 · ${DIFFICULTY_LABEL[value]}`}
                            >
                              {value} · {DIFFICULTY_LABEL[value]}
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
                        <span>Sfida di trasferimento</span>
                      </label>
                    </div>
                  </section>

                  <section className="ed-section">
                    <div className="ed-section-head">
                      <h3>Griglia</h3>
                      <div className="ed-modes" role="group" aria-label="Cosa modificare nella griglia">
                        {GRID_MODES.map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            className={`ed-mode ed-mode-${mode.id}${gridMode === mode.id ? ' is-active' : ''}`}
                            aria-pressed={gridMode === mode.id}
                            onClick={() => setGridMode(mode.id)}
                            title={mode.hint}
                          >
                            {mode.label}
                          </button>
                        ))}
                        <button type="button" className="ed-clear-grid" onClick={clearGrid} title="Svuota la griglia">
                          Svuota
                        </button>
                      </div>
                    </div>
                    <p className="ed-grid-instruction" role="status" aria-live="polite">
                      <b>{GRID_MODES.find((mode) => mode.id === gridMode)?.label}:</b>{' '}
                      {GRID_MODES.find((mode) => mode.id === gridMode)?.hint}
                    </p>
                    <div className="ed-grid-tools">
                      <div className="ed-grid-wrap">
                        {gridBounds && (
                          <div
                            className="ed-grid"
                            style={{ gridTemplateColumns: `repeat(${gridBounds.xList.length}, 34px)` }}
                            role="grid"
                            aria-label="Griglia della piattaforma"
                          >
                            {gridBounds.yList.map((y) =>
                              gridBounds.xList.map((x) => {
                                const isTile = selected.tiles.some(([tx, ty]) => tx === x && ty === y);
                                const isBeacon = selected.beacons.some(([bx, by]) => bx === x && by === y);
                                const isStart = selected.start.x === x && selected.start.y === y;
                                const label = `Cella ${x}, ${y}${isTile ? ', piattaforma' : ''}${isBeacon ? ', faro' : ''}${isStart ? ', partenza' : ''}`;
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
                          <p className="ed-grid-hint">Clicca una cella per iniziare: la griglia cresce da sola.</p>
                        )}
                      </div>
                      <div className="ed-grid-side">
                        <Field label="Direzione di partenza">
                          <select
                            className="ed-input"
                            value={selected.start.dir}
                            onChange={(event) => {
                              const dir = event.target.value as Dir;
                              updateSelected((level) => ({ ...level, start: { ...level.start, dir } }));
                            }}
                          >
                            {DIR_OPTIONS.map((dir) => (
                              <option key={dir.value} value={dir.value}>
                                {dir.label} ({dir.value})
                              </option>
                            ))}
                          </select>
                        </Field>
                        <div className="ed-grid-stats">
                          <span>
                            Celle <b>{selected.tiles.length}</b>
                          </span>
                          <span>
                            Fari <b>{selected.beacons.length}</b>
                          </span>
                          <span>
                            Partenza <b>({selected.start.x}, {selected.start.y})</b>
                          </span>
                        </div>
                        <p className="ed-grid-hint">
                          I fari sono {selected.beacons.length}; servono tutti accesi per completare il settore.
                        </p>
                      </div>
                    </div>
                  </section>
                </div>

                <aside className="ed-preview" aria-label="Anteprima e prova soluzione">
                  <div className="ed-preview-head">
                    <h3>Anteprima</h3>
                    <button type="button" className="btn-primary small" onClick={runTest} title="Esegui la soluzione di riferimento">
                      <IconPlay size={13} />
                      <span>Prova soluzione</span>
                    </button>
                  </div>
                  <div className="ed-preview-scene">
                    <Scene
                      level={selected}
                      probe={previewFrame?.probe ?? selected.start}
                      lit={previewFrame?.lit ?? selected.beacons.map(() => false)}
                      complete={previewFrame?.kind === 'success'}
                    />
                  </div>
                  {preview ? (
                    <div className={`ed-test-result${preview.ok ? ' is-ok' : ' is-fail'}`} role="status">
                      <b>{preview.ok ? 'Soluzione riuscita' : 'Soluzione non riuscita'}</b>
                      <span>
                        {preview.blocks} blocchi · {preview.steps} passi
                        {preview.ok ? ` · ${preview.stars}★ su 3` : ''}
                      </span>
                      <em>{preview.message}</em>
                    </div>
                  ) : (
                    <p className="ed-preview-hint">
                      Prova la soluzione di riferimento: la sonda si muove nell’anteprima e vedi esito, passi e stelle.
                    </p>
                  )}
                </aside>
              </div>
            )}

            {tab === 'story' && (
              <div className="ed-story">
                <section className="ed-section">
                  <h3>Storia</h3>
                  <div className="ed-grid-fields">
                    <Field label="Titolo" wide>
                      <input
                        className="ed-input"
                        value={draft.story.title}
                        onChange={(event) =>
                          applyNext({ ...draft, story: { ...draft.story, title: event.target.value } })
                        }
                      />
                    </Field>
                    <Field label="Epilogo" hint="Mostrato alla prima vittoria dell’Anello finale. Firma inclusa." wide>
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
                      <span className="ed-num" style={{ background: world.accent }} /> Mondo {world.id}
                    </h3>
                    <div className="ed-grid-fields">
                      <Field label="Nome">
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
                      <Field label="Nome breve">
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
                      <Field label="Capitolo">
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
                      <Field label="Accento">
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
                      <Field label="Testo della card di introduzione" hint="Mostrata una sola volta, al primo ingresso nel mondo" wide>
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
