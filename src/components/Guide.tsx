import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TOOL_LABEL } from '../game/blocks';
import { getLevel } from '../game/levels';
import { useGame } from '../game/store';
import type { BlockKind } from '../game/types';
import { IconPlay, IconStar, IconTrash, IconX, ToolGlyph } from './Icons';

/** First sector id in public/levels.json: the guided mission. */
export const FIRST_LEVEL_ID = 's01-primo-contatto';
const FIRST_SOLUTION: BlockKind[] = ['avanti', 'accendi', 'avanti', 'accendi'];
const TOTAL_STEPS = FIRST_SOLUTION.length + 1;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface GuideStep {
  kind: 'blocks' | 'run' | 'fix';
  tool?: BlockKind;
  title: string;
  text: string;
  targets: string[];
  stepNumber: number;
}

function matchedPrefix(program: { kind: BlockKind }[]): number {
  let n = 0;
  while (n < FIRST_SOLUTION.length && n < program.length && program[n].kind === FIRST_SOLUTION[n]) n += 1;
  return n;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readRects(selectors: string[]): Rect[] {
  const rects: Rect[] = [];
  for (const selector of selectors) {
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) rects.push({ x: r.x, y: r.y, w: r.width, h: r.height });
    });
  }
  return rects;
}

function sameRects(a: Rect[], b: Rect[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (Math.abs(a[i].x - b[i].x) > 0.5 || Math.abs(a[i].y - b[i].y) > 0.5) return false;
    if (Math.abs(a[i].w - b[i].w) > 0.5 || Math.abs(a[i].h - b[i].h) > 0.5) return false;
  }
  return true;
}

function dimPath(rects: Rect[], vw: number, vh: number): string {
  let d = `M0 0 H${vw} V${vh} H0 Z`;
  for (const r of rects) {
    const x = Math.max(0, r.x - 6);
    const y = Math.max(0, r.y - 6);
    const w = Math.min(vw, r.x + r.w + 6) - x;
    const h = Math.min(vh, r.y + r.h + 6) - y;
    if (w <= 0 || h <= 0) continue;
    d += ` M${x} ${y} H${x + w} V${y + h} H${x} Z`;
  }
  return d;
}

export function Guide() {
  const levelIndex = useGame((state) => state.levelIndex);
  const programs = useGame((state) => state.programs);
  const tutorialDone = useGame((state) => state.tutorialDone);
  const tutorialCelebrated = useGame((state) => state.tutorialCelebrated);
  const worldCard = useGame((state) => state.worldCard);
  const modal = useGame((state) => state.modal);
  const playback = useGame((state) => state.playback);
  const frames = useGame((state) => state.frames);
  const showCompletion = useGame((state) => state.showCompletion);
  const finishTutorial = useGame((state) => state.finishTutorial);
  const markTutorialCelebrated = useGame((state) => state.markTutorialCelebrated);
  const notify = useGame((state) => state.notify);

  const level = getLevel(levelIndex);
  const program = programs[level.id] ?? [];
  const [celebrate, setCelebrate] = useState(false);
  const [rects, setRects] = useState<Rect[]>([]);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  const isFirst = level.id === FIRST_LEVEL_ID;
  const guideOpen = isFirst && !tutorialDone && !worldCard && !modal && !showCompletion && playback !== 'running';
  const lastFrame = frames[frames.length - 1] ?? null;

  // First victory on the guided sector: remember it, then show the stars recap.
  // This also fires when the student skipped the guide, so nobody misses the recap.
  useEffect(() => {
    if (!isFirst) {
      setCelebrate(false);
      return;
    }
    if (!tutorialCelebrated && playback === 'done' && lastFrame?.kind === 'success') {
      setCelebrate(true);
      markTutorialCelebrated();
      if (!tutorialDone) finishTutorial();
    }
  }, [isFirst, tutorialCelebrated, tutorialDone, playback, lastFrame, finishTutorial, markTutorialCelebrated]);

  const prefix = matchedPrefix(program);
  const hasExtra = program.length > prefix;

  const step: GuideStep | null = useMemo(() => {
    if (!isFirst) return null;
    if (hasExtra) {
      return {
        kind: 'fix',
        title: 'Togli i blocchi in più',
        text: 'Per seguire la guida, trascina sul cestino in alto i blocchi in più. Puoi anche selezionarli e premere Canc.',
        targets: ['.blk-wrap[data-guide-extra]', '[data-block-trash]'],
        stepNumber: Math.min(prefix + 1, FIRST_SOLUTION.length),
      };
    }
    if (prefix < FIRST_SOLUTION.length) {
      const tool = FIRST_SOLUTION[prefix];
      const label = TOOL_LABEL[tool];
      return {
        kind: 'blocks',
        tool,
        title: `Aggiungi ${label}`,
        text:
          prefix === 0
            ? `Prendi ${label} dalla palette e trascinalo qui sopra nel programma (oppure toccalo).`
            : prefix === 1
              ? `Ora trascina ${label} subito dopo Avanti, dentro il programma.`
              : `Aggiungi un altro ${label} in fondo al programma.`,
        targets: [`[data-tool="${tool}"]`, '.program-card'],
        stepNumber: prefix + 1,
      };
    }
    return {
      kind: 'run',
      title: 'Premi Esegui',
      text: 'Il programma è pronto: premi Esegui e guarda la sonda accendere i fari.',
      targets: ['.run-btn'],
      stepNumber: TOTAL_STEPS,
    };
  }, [isFirst, hasExtra, prefix]);

  // Highlight the root blocks that come after the expected sequence (guide `fix` step).
  useEffect(() => {
    if (!guideOpen || !step || step.kind !== 'fix') return;
    const extras = Array.from(
      document.querySelectorAll<HTMLElement>('.program-list-wrap > .blk-list > .blk-wrap'),
    ).slice(prefix);
    for (const el of extras) el.dataset.guideExtra = '1';
    return () => {
      for (const el of extras) delete el.dataset.guideExtra;
    };
  }, [guideOpen, step, prefix]);

  useEffect(() => {
    if (!guideOpen || !step) {
      setRects([]);
      setPos(null);
      return;
    }
    const update = () => {
      const next = readRects(step.targets);
      setRects((prev) => (sameRects(prev, next) ? prev : next));
    };
    update();
    const timer = window.setInterval(update, 200);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [guideOpen, step]);

  useLayoutEffect(() => {
    if (!guideOpen || !step) return;
    const bubble = bubbleRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!bubble) return;
    const bw = bubble.offsetWidth;
    const bh = bubble.offsetHeight;
    const target = rects[0];
    if (!target) {
      setPos({ left: Math.max(8, (vw - bw) / 2), top: Math.max(8, vh - bh - 18) });
      return;
    }
    let top = target.y + target.h + 14;
    if (top + bh > vh - 8) top = target.y - bh - 14;
    top = clamp(top, 8, Math.max(8, vh - bh - 8));
    const left = clamp(target.x + target.w / 2 - bw / 2, 8, Math.max(8, vw - bw - 8));
    setPos({ left, top });
  }, [guideOpen, step, rects]);

  const showFinalCard = celebrate && isFirst && !showCompletion && !modal;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  if (showFinalCard) {
    return (
      <div className="guide-final" role="dialog" aria-label="Guida completata">
        <div className="guide-card guide-card-final" aria-live="polite">
          <div className="guide-final-icon" aria-hidden="true">
            <IconStar size={22} />
          </div>
          <div className="guide-card-copy">
            <span className="guide-step">Missione riuscita</span>
            <b>Fatto! Hai acceso i due fari.</b>
            <p>
              Le stelle premiano i programmi con meno blocchi: qui il massimo è 3 stelle con {FIRST_SOLUTION.length}{' '}
              blocchi. Ora scegli il settore 02 dalla mappa: il resto della missione ti aspetta.
            </p>
          </div>
          <div className="guide-card-actions">
            <button type="button" className="guide-primary" onClick={() => setCelebrate(false)}>
              Inizia a giocare
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!guideOpen || !step) return null;

  return (
    <div className="tutorial-layer">
      <svg
        className="tutorial-dim"
        width={vw}
        height={vh}
        viewBox={`0 0 ${vw} ${vh}`}
        aria-hidden="true"
      >
        <path d={dimPath(rects, vw, vh)} fill="rgba(2,6,14,0.62)" fillRule="evenodd" />
      </svg>
      {rects.map((r, index) => (
        <span
          key={index}
          className="tutorial-ring"
          style={{ left: r.x - 6, top: r.y - 6, width: r.w + 12, height: r.h + 12 }}
          aria-hidden="true"
        />
      ))}
      <div
        className="guide-card guide-bubble"
        ref={bubbleRef}
        style={{ left: pos?.left ?? 8, top: pos?.top ?? 8, visibility: pos ? 'visible' : 'hidden' }}
        role="region"
        aria-label={`Guida interattiva, passo ${step.stepNumber} di ${TOTAL_STEPS}`}
      >
        <div className="guide-card-head">
          <span className="guide-step">
            Passo {step.stepNumber} di {TOTAL_STEPS}
          </span>
          <button
            type="button"
            className="guide-skip"
            onClick={() => {
              finishTutorial();
              notify('Guida chiusa. Puoi riaprirla dalla guida in alto (?).', 'info');
            }}
            aria-label="Salta la guida"
            title="Salta la guida"
          >
            <IconX size={14} />
          </button>
        </div>
        <div className="guide-card-copy" aria-live="polite">
          <b>
            {step.tool ? (
              <span className={`guide-tool tone-${step.tool === 'accendi' ? 'amber' : 'blue'}`} aria-hidden="true">
                <ToolGlyph kind={step.tool} size={15} />
              </span>
            ) : step.kind === 'run' ? (
              <span className="guide-tool tone-blue" aria-hidden="true">
                <IconPlay size={13} />
              </span>
            ) : step.kind === 'fix' ? (
              <span className="guide-tool tone-red" aria-hidden="true">
                <IconTrash size={13} />
              </span>
            ) : null}
            {step.title}
          </b>
          <p>{step.text}</p>
        </div>
        <div className="guide-dots" aria-hidden="true">
          {Array.from({ length: TOTAL_STEPS }, (_, i) => (
            <i key={i} className={i < step.stepNumber ? 'is-done' : i === step.stepNumber - 1 ? 'is-now' : ''} />
          ))}
        </div>
      </div>
    </div>
  );
}
