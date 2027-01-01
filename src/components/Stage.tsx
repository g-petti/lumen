import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { countBlocks } from '../game/blocks';
import { DIR_INFO, evaluateCondition, litCount, type Frame, type FrameKind } from '../game/engine';
import { diagnoseRun } from '../game/hints';
import {
  LEVELS,
  WORLDS,
  getLevel,
  localizeLevel,
  localizeStory,
  localizeWorld,
  sensorsForLevel,
  sectorLabel,
} from '../game/levels';
import {
  EMPTY_PROGRAM,
  SPEEDS,
  useGame,
  useI18n,
  type Speed,
} from '../game/store';
import type { DictKey } from '../game/i18n';
import type { Level } from '../game/types';
import {
  IconAlert,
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

function statusInfo(playback: string, frame: Frame | null, t: (key: DictKey) => string): StatusInfo {
  if (playback === 'idle') return { label: t('stage.status.idle'), tone: 'idle' };
  if (playback === 'running') return { label: t('stage.status.running'), tone: 'running' };
  if (playback === 'paused') return { label: t('stage.status.paused'), tone: 'paused' };
  const kind: FrameKind | undefined = frame?.kind;
  if (kind === 'success') return { label: t('stage.status.success'), tone: 'success' };
  if (kind === 'error') return { label: t('stage.status.error'), tone: 'error' };
  if (kind === 'incomplete') return { label: t('stage.status.incomplete'), tone: 'error' };
  return { label: t('stage.status.paused'), tone: 'paused' };
}

function SensorReading({ level, frame }: { level: Level; frame: Frame | null }) {
  const { t } = useI18n();
  const sensors = sensorsForLevel(level);
  if (!sensors.suFaro && !sensors.davantiLibero) return null;
  const probe = frame?.probe ?? level.start;
  const lit = frame?.lit ?? level.beacons.map(() => false);
  const state = { probe, lit };
  return (
    <div className="hud hud-tl2 hud-sensors" aria-label={t('stage.sensorsAria')}>
      {sensors.suFaro && (
        <span className="sensor-reading">
          <span>{t('stage.sensorBeacon')}</span>
          <b className={`bool ${evaluateCondition('su_faro', level, state) ? 'is-true' : 'is-false'}`}>
            {evaluateCondition('su_faro', level, state) ? t('stage.yes') : t('stage.no')}
          </b>
        </span>
      )}
      {sensors.davantiLibero && (
        <span className="sensor-reading">
          <span>{t('stage.sensorAhead')}</span>
          <b className={`bool ${evaluateCondition('davanti_libero', level, state) ? 'is-true' : 'is-false'}`}>
            {evaluateCondition('davanti_libero', level, state) ? t('stage.sensorClear') : t('stage.sensorBlocked')}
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
  const { lang, t } = useI18n();

  const rawLevel = getLevel(levelIndex);
  const level = localizeLevel(rawLevel, lang);
  const rawWorld = WORLDS[rawLevel.world];
  const world = rawWorld ? localizeWorld(rawWorld, lang) : undefined;
  const story = localizeStory(lang);
  const program = programs[level.id] ?? EMPTY_PROGRAM;
  const frame = frames[frameIndex] ?? null;
  const probe = frame?.probe ?? level.start;
  const lit = frame?.lit ?? level.beacons.map(() => false);
  const beaconsLit = litCount(lit);
  const beaconsTotal = level.beacons.length;
  const status = statusInfo(playback, frame, t);
  const stepNow = frame?.step ?? 0;
  const totalSteps = simulation?.totalSteps ?? 0;
  const complete = frame?.kind === 'success';
  const blocks = countBlocks(program);
  const isLastLevel = levelIndex === LEVELS.length - 1;
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const prevPlaybackRef = useRef(playback);
  const pulseTimerRef = useRef<number | null>(null);
  const pulseRafRef = useRef<number | null>(null);
  const pulseRaf2Ref = useRef<number | null>(null);
  const lastFailureRef = useRef('');
  const [scenePulse, setScenePulse] = useState(false);
  const [live, setLive] = useState('');

  const diagnosis = useMemo(
    () => (playback === 'done' && simulation ? diagnoseRun(level, program, simulation, lang) : null),
    [playback, simulation, level, program, lang],
  );
  const diagnosisKey = diagnosis ? `${diagnosis.reason}|${diagnosis.summary}|${diagnosis.hint}` : '';

  // On narrow screens bring the scene into view when a run starts (or on the first step).
  // The keyboard focus stays on the transport button, so Space keeps pausing/resuming.
  const revealScene = useCallback((pulse: boolean) => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(max-width: 1080px)').matches) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stageRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    if (!pulse || reduce) return;
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    if (pulseRafRef.current) window.cancelAnimationFrame(pulseRafRef.current);
    if (pulseRaf2Ref.current) window.cancelAnimationFrame(pulseRaf2Ref.current);
    setScenePulse(false);
    pulseRafRef.current = window.requestAnimationFrame(() => {
      pulseRafRef.current = null;
      pulseRaf2Ref.current = window.requestAnimationFrame(() => {
        pulseRaf2Ref.current = null;
        setScenePulse(true);
        pulseTimerRef.current = window.setTimeout(() => {
          setScenePulse(false);
          pulseTimerRef.current = null;
        }, 950);
      });
    });
  }, []);

  useEffect(() => {
    const previous = prevPlaybackRef.current;
    prevPlaybackRef.current = playback;
    if (previous === playback) return;
    const starting =
      (playback === 'running' && previous !== 'paused') || (playback === 'paused' && previous === 'idle');
    if (!starting) return;
    setLive(t('stage.liveStarted'));
    revealScene(true);
  }, [playback, revealScene, t]);

  useEffect(() => {
    if (!diagnosisKey) {
      lastFailureRef.current = '';
      return;
    }
    if (lastFailureRef.current === diagnosisKey) return;
    lastFailureRef.current = diagnosisKey;
    if (pulseTimerRef.current) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    setScenePulse(false);
    revealScene(false);
  }, [diagnosisKey, revealScene]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (pulseRafRef.current) window.cancelAnimationFrame(pulseRafRef.current);
      if (pulseRaf2Ref.current) window.cancelAnimationFrame(pulseRaf2Ref.current);
    };
  }, []);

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
      ? t('stage.run.pause')
      : playback === 'paused'
        ? t('stage.run.resume')
        : playback === 'done'
          ? t('stage.run.again')
          : t('stage.run.run');
  const runAria =
    playback === 'running'
      ? t('stage.runAria.pause')
      : playback === 'paused'
        ? t('stage.runAria.resume')
        : playback === 'done'
          ? t('stage.runAria.again')
          : t('stage.runAria.run');

  const completionTitle = isLastLevel ? t('stage.missionComplete') : t('stage.sectorComplete');

  const viewportClass = [
    'viewport',
    complete ? 'is-complete' : '',
    diagnosis?.reason === 'error' ? 'is-failed' : '',
    diagnosis?.reason === 'incomplete' ? 'is-incomplete' : '',
    scenePulse ? 'is-summoned' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section className="stage-col" aria-label={t('stage.aria')} ref={stageRef}>
      <div className={viewportClass}>
        <Scene level={level} probe={probe} lit={lit} complete={complete} lang={lang} />

        <div className="hud hud-tl" aria-label={t('stage.hudAria')}>
          <span className={`live-dot status-${status.tone}`} aria-hidden="true" />
          <b className="hud-id">L-07</b>
          <span className="hud-sep" aria-hidden="true" />
          <b className="hud-dir">{direction.label}</b>
          <span className="hud-sep" aria-hidden="true" />
          <span className={`hud-status status-${status.tone}`}>{status.label}</span>
        </div>

        <SensorReading level={level} frame={frame} />

        <div className="hud hud-tr" aria-label={t('stage.beaconsAria', { lit: beaconsLit, total: beaconsTotal })}>
          <IconBeacon size={15} />
          <b className="hud-count">
            {beaconsLit}/{beaconsTotal}
          </b>
        </div>

        {worldCard && !showCompletion && (
          <div className="world-card" role="dialog" aria-modal="false" aria-labelledby="world-card-title">
            <div className="world-card-kicker">
              {t('stage.worldKicker', {
                world: t('topbar.worldLabel', { id: worldCard.id }),
                chapter: worldCard.chapter,
              })}
            </div>
            <h3 id="world-card-title">{worldCard.name}</h3>
            <p>{worldCard.intro}</p>
            <button type="button" className="btn-primary small" ref={cardRef} onClick={dismissWorldCard}>
              {t('stage.start')}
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
                aria-label={t('stage.closeCompletionAria')}
                title={t('common.closeEsc')}
              >
                <IconX size={16} />
              </button>
              <div className="completion-eyebrow">
                <span className="completion-pip" aria-hidden="true" /> {completionTitle}
              </div>
              <h3 id="completion-title">{level.name}</h3>
              <p className="completion-sub">
                {sectorLabel(level, lang)}
                {world ? ` · ${world.name}` : ''}
              </p>
              <div className="completion-stars" aria-label={t('stage.starsAria', { n: lastStars })}>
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
                  <span>{t('stage.blocks')}</span>
                  <b>{blocks}</b>
                </div>
                <div>
                  <span>{t('stage.steps')}</span>
                  <b>{simulation?.totalSteps ?? stepNow}</b>
                </div>
                <div>
                  <span>{t('stage.parWithin')}</span>
                  <b>{level.par}</b>
                </div>
              </div>
              {lastStars < 3 && (
                <p className="completion-note">{t('stage.threeStarNote', { par: level.par })}</p>
              )}
              {showEpilogue && story.epilogue && (
                <blockquote className="completion-epilogue">{story.epilogue}</blockquote>
              )}
              <div className="completion-actions">
                <button type="button" className="btn-primary" ref={primaryRef} onClick={nextLevel}>
                  {isLastLevel ? t('topbar.map') : t('stage.nextSector')}
                </button>
                <button type="button" className="btn-ghost" onClick={closeCompletion}>
                  {lastStars === 3 ? t('common.close') : t('stage.optimize')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {diagnosis && (
        <div className={`run-diagnosis tone-${diagnosis.reason}`} role="alert">
          <span className="run-diagnosis-ico" aria-hidden="true">
            <IconAlert size={18} />
          </span>
          <div className="run-diagnosis-text">
            <p className="run-diagnosis-summary">{diagnosis.summary}</p>
            <p className="run-diagnosis-hint">
              <b>{t('stage.hint')}</b> {diagnosis.hint}
            </p>
          </div>
        </div>
      )}

      <span className="sr-only" role="status" aria-live="polite">
        {live}
      </span>

      <div className="transport" role="group" aria-label={t('stage.transportAria')}>
        <div className="t-group">
          <button
            type="button"
            className="t-btn"
            onClick={resetRun}
            disabled={playback === 'idle'}
            aria-label={t('stage.resetAria')}
            title={t('stage.resetAria')}
          >
            <IconReset size={16} />
          </button>
          <button
            type="button"
            className="t-btn step"
            onClick={stepForward}
            disabled={playback === 'done'}
            aria-label={t('stage.stepAria')}
            title={t('stage.stepTitle')}
          >
            <IconStep size={16} />
          </button>
        </div>

        <button
          type="button"
          className={`run-btn playback-${playback}`}
          onClick={toggleRun}
          title={t('stage.runTitle', { label: runLabel })}
          aria-label={runAria}
        >
          {playback === 'running' ? <IconPause size={16} /> : playback === 'done' ? <IconReset size={16} /> : <IconPlay size={16} />}
          <span>{runLabel}</span>
        </button>

        <div className="t-right">
          <div className="speed" role="group" aria-label={t('stage.speedAria')}>
            {SPEEDS.map((speed) => (
              <button
                key={speed}
                type="button"
                className={settings.speed === speed ? 'on' : undefined}
                aria-pressed={settings.speed === speed}
                onClick={() => setSpeed(speed as Speed)}
                title={t('stage.speedTitle', { speed })}
              >
                {speed}×
              </button>
            ))}
          </div>
          <div
            className="step-box"
            aria-label={t('stage.stepBoxAria', {
              step: stepNow,
              total: totalSteps > 0 ? totalSteps : t('stage.notStarted'),
            })}
            title={t('stage.stepsTitle')}
          >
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
