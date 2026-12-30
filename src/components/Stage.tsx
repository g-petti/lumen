import { useEffect, useRef } from 'react';
import { countBlocks } from '../game/blocks';
import { DIR_INFO, evaluateCondition, litCount, type Frame, type FrameKind } from '../game/engine';
import { LEVELS, STORY, WORLDS, getLevel, sensorsForLevel, sectorLabel } from '../game/levels';
import {
  EMPTY_PROGRAM,
  SPEEDS,
  useGame,
  type Speed,
} from '../game/store';
import type { Level } from '../game/types';
import {
  IconBeacon,
  IconPause,
  IconPlay,
  IconReset,
  IconStar,
  IconStep,
  IconX,
} from './Icons';
import { Scene } from './Scene';

type StatusTone = 'idle' | 'running' | 'paused' | 'success' | 'warn' | 'error';

interface StatusInfo {
  label: string;
  tone: StatusTone;
}

function statusInfo(playback: string, frame: Frame | null): StatusInfo {
  if (playback === 'idle') return { label: 'Pronta', tone: 'idle' };
  if (playback === 'running') return { label: 'In esecuzione', tone: 'running' };
  if (playback === 'paused') return { label: 'In pausa', tone: 'paused' };
  const kind: FrameKind | undefined = frame?.kind;
  if (kind === 'success') return { label: 'Completata', tone: 'success' };
  if (kind === 'error') return { label: 'Errore', tone: 'error' };
  if (kind === 'incomplete') return { label: 'Incompleta', tone: 'warn' };
  return { label: 'In pausa', tone: 'paused' };
}

function SensorReading({ level, frame }: { level: Level; frame: Frame | null }) {
  const sensors = sensorsForLevel(level);
  if (!sensors.suFaro && !sensors.davantiLibero) return null;
  const probe = frame?.probe ?? level.start;
  const lit = frame?.lit ?? level.beacons.map(() => false);
  const state = { probe, lit };
  return (
    <div className="hud hud-tl2 hud-sensors" aria-label="Letture dei sensori nella posizione attuale">
      {sensors.suFaro && (
        <span className="sensor-reading">
          <span>Faro</span>
          <b className={`bool ${evaluateCondition('su_faro', level, state) ? 'is-true' : 'is-false'}`}>
            {evaluateCondition('su_faro', level, state) ? 'sì' : 'no'}
          </b>
        </span>
      )}
      {sensors.davantiLibero && (
        <span className="sensor-reading">
          <span>Davanti</span>
          <b className={`bool ${evaluateCondition('davanti_libero', level, state) ? 'is-true' : 'is-false'}`}>
            {evaluateCondition('davanti_libero', level, state) ? 'libero' : 'bloccato'}
          </b>
        </span>
      )}
    </div>
  );
}

export function Stage() {
  const levelIndex = useGame((state) => state.levelIndex);
  const programs = useGame((state) => state.programs);
  const frames = useGame((state) => state.frames);
  const frameIndex = useGame((state) => state.frameIndex);
  const playback = useGame((state) => state.playback);
  const simulation = useGame((state) => state.simulation);
  const settings = useGame((state) => state.settings);
  const showCompletion = useGame((state) => state.showCompletion);
  const showEpilogue = useGame((state) => state.showEpilogue);
  const lastStars = useGame((state) => state.lastStars);
  const worldCard = useGame((state) => state.worldCard);
  const dismissWorldCard = useGame((state) => state.dismissWorldCard);
  const toggleRun = useGame((state) => state.toggleRun);
  const stepForward = useGame((state) => state.stepForward);
  const resetRun = useGame((state) => state.resetRun);
  const setSpeed = useGame((state) => state.setSpeed);
  const closeCompletion = useGame((state) => state.closeCompletion);
  const nextLevel = useGame((state) => state.nextLevel);

  const level = getLevel(levelIndex);
  const world = WORLDS[level.world];
  const program = programs[level.id] ?? EMPTY_PROGRAM;
  const frame = frames[frameIndex] ?? null;
  const probe = frame?.probe ?? level.start;
  const lit = frame?.lit ?? level.beacons.map(() => false);
  const beaconsLit = litCount(lit);
  const beaconsTotal = level.beacons.length;
  const status = statusInfo(playback, frame);
  const stepNow = frame?.step ?? 0;
  const totalSteps = simulation?.totalSteps ?? 0;
  const complete = frame?.kind === 'success';
  const blocks = countBlocks(program);
  const isLastLevel = levelIndex === LEVELS.length - 1;
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!showCompletion) return;
    const timer = window.setTimeout(() => primaryRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [showCompletion]);

  useEffect(() => {
    if (worldCard) cardRef.current?.focus();
  }, [worldCard]);

  const tickCount = totalSteps > 0 ? Math.min(Math.max(totalSteps, 6), 18) : 12;
  const tickProgress = totalSteps > 0 ? stepNow / totalSteps : 0;
  const doneTicks = Math.floor(tickProgress * tickCount + 1e-9);
  const showNowTick = tickProgress > 0 && tickProgress < 1 && (playback === 'running' || playback === 'paused');
  const direction = DIR_INFO[probe.dir];

  const runLabel =
    playback === 'running'
      ? 'Pausa'
      : playback === 'paused'
        ? 'Riprendi'
        : playback === 'done'
          ? 'Riesegui'
          : 'Esegui';

  const completionTitle = isLastLevel ? 'Missione compiuta' : 'Settore completato';

  return (
    <section className="stage-col" aria-label="Scena e comandi di esecuzione">
      <div className={`viewport${complete ? ' is-complete' : ''}`}>
        <Scene level={level} probe={probe} lit={lit} complete={complete} />

        <div className="hud hud-tl" aria-label="Stato della sonda">
          <span className={`live-dot status-${status.tone}`} aria-hidden="true" />
          <b className="hud-id">L-07</b>
          <span className="hud-sep" aria-hidden="true" />
          <b className="hud-dir">{direction.label}</b>
          <span className="hud-sep" aria-hidden="true" />
          <span className={`hud-status status-${status.tone}`}>{status.label}</span>
        </div>

        <SensorReading level={level} frame={frame} />

        <div className="hud hud-tr" aria-label={`Fari accesi: ${beaconsLit} su ${beaconsTotal}`}>
          <IconBeacon size={15} />
          <b className="hud-count">
            {beaconsLit}/{beaconsTotal}
          </b>
        </div>

        {worldCard && !showCompletion && (
          <div className="world-card" role="dialog" aria-modal="false" aria-labelledby="world-card-title">
            <div className="world-card-kicker">
              Mondo {worldCard.id} · {worldCard.chapter}
            </div>
            <h3 id="world-card-title">{worldCard.name}</h3>
            <p>{worldCard.intro}</p>
            <button type="button" className="btn-primary small" ref={cardRef} onClick={dismissWorldCard}>
              Inizia
            </button>
          </div>
        )}

        {showCompletion && complete && (
          <div
            className="completion-backdrop"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeCompletion();
            }}
          >
            <div className="completion-card" role="dialog" aria-modal="true" aria-labelledby="completion-title">
              <button
                type="button"
                className="completion-close"
                onClick={closeCompletion}
                aria-label="Chiudi e torna al programma"
                title="Chiudi (Esc)"
              >
                <IconX size={16} />
              </button>
              <div className="completion-eyebrow">
                <span className="completion-pip" aria-hidden="true" /> {completionTitle}
              </div>
              <h3 id="completion-title">{level.name}</h3>
              <p className="completion-sub">
                {sectorLabel(level)}
                {world ? ` · ${world.name}` : ''}
              </p>
              <div className="completion-stars" aria-label={`${lastStars} stelle su 3`}>
                {[1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={`completion-star${index <= lastStars ? ' is-on' : ''}`}
                    style={{ animationDelay: `${0.12 * index}s` }}
                  >
                    <IconStar size={34} filled={index <= lastStars} />
                  </span>
                ))}
              </div>
              <div className="completion-stats">
                <div>
                  <span>Blocchi</span>
                  <b>{blocks}</b>
                </div>
                <div>
                  <span>Passi</span>
                  <b>{simulation?.totalSteps ?? stepNow}</b>
                </div>
                <div>
                  <span>3★ entro</span>
                  <b>{level.par}</b>
                </div>
              </div>
              {lastStars < 3 && (
                <p className="completion-note">3★ con al massimo {level.par} blocchi.</p>
              )}
              {showEpilogue && STORY.epilogue && (
                <blockquote className="completion-epilogue">{STORY.epilogue}</blockquote>
              )}
              <div className="completion-actions">
                <button type="button" className="btn-primary" ref={primaryRef} onClick={nextLevel}>
                  {isLastLevel ? 'Mappa dei settori' : 'Prossimo settore'}
                </button>
                <button type="button" className="btn-ghost" onClick={closeCompletion}>
                  {lastStars === 3 ? 'Chiudi' : 'Ottimizza'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="transport" role="group" aria-label="Comandi di esecuzione">
        <div className="t-group">
          <button
            type="button"
            className="t-btn"
            onClick={resetRun}
            disabled={playback === 'idle'}
            aria-label="Azzera l’esecuzione"
            title="Azzera l’esecuzione"
          >
            <IconReset size={16} />
          </button>
          <button
            type="button"
            className="t-btn step"
            onClick={stepForward}
            disabled={playback === 'done'}
            aria-label="Esegui un passo"
            title="Esegui un passo alla volta"
          >
            <IconStep size={16} />
          </button>
        </div>

        <button
          type="button"
          className={`run-btn playback-${playback}`}
          onClick={toggleRun}
          title={`${runLabel} (Ctrl/⌘ + Invio)`}
          aria-label={`${runLabel} il programma`}
        >
          {playback === 'running' ? <IconPause size={16} /> : playback === 'done' ? <IconReset size={16} /> : <IconPlay size={16} />}
          <span>{runLabel}</span>
        </button>

        <div className="t-right">
          <div className="speed" role="group" aria-label="Velocità di esecuzione">
            {SPEEDS.map((speed) => (
              <button
                key={speed}
                type="button"
                className={settings.speed === speed ? 'on' : undefined}
                aria-pressed={settings.speed === speed}
                onClick={() => setSpeed(speed as Speed)}
                title={`Velocità ${speed}×`}
              >
                {speed}×
              </button>
            ))}
          </div>
          <div className="step-box" aria-label={`Passo ${stepNow} di ${totalSteps || 'programma non avviato'}`} title="Passi eseguiti">
            <span className="step-count">
              <b>{stepNow}</b>/{totalSteps > 0 ? totalSteps : '—'}
            </span>
            <div className="ticks" aria-hidden="true">
              {Array.from({ length: tickCount }, (_, index) => {
                const cls = index < doneTicks ? 'done' : showNowTick && index === doneTicks ? 'now' : '';
                return <i key={index} className={cls || undefined} />;
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
