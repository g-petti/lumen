import { useEffect, useMemo, useRef, useState } from 'react';
import { DIR_INFO, dirLabel as dirName, type ProbeState } from '../game/engine';
import { t, type Lang } from '../game/i18n';
import { WORLDS, localizeWorld } from '../game/levels';
import type { Dir, Level } from '../game/types';

const HALF_W = 48;
const HALF_H = 28;
const THICK = 20;

function project(x: number, y: number) {
  return { px: (x - y) * HALF_W, py: (x + y) * HALF_H };
}

function dirAngle(dir: Dir): number {
  const info = DIR_INFO[dir];
  const screenDx = (info.dx - info.dy) * HALF_W;
  const screenDy = (info.dx + info.dy) * HALF_H;
  const deg = (Math.atan2(screenDy, screenDx) * 180) / Math.PI;
  return (deg + 360) % 360;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Deterministic PRNG so stars stay in place between renders. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2(x: number, y: number, salt = 0): number {
  let h = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263) ^ Math.imul(salt + 7, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface TilePoint {
  x: number;
  y: number;
  px: number;
  py: number;
  hash: number;
}

interface Star {
  t: number;
  l: number;
  r: number;
  opacity: number;
  color: string;
  twinkle: boolean;
  delay: number;
  duration: number;
}

const STAR_COLORS = ['#e4efff', '#9dd8ff', '#ffe8bd', '#ffffff', '#c9d6ff', '#ffd9a8'];

function buildStars(seed: number): Star[] {
  const rnd = mulberry32(seed);
  const stars: Star[] = [];
  for (let i = 0; i < 170; i += 1) {
    const bright = rnd() > 0.9;
    stars.push({
      t: rnd(),
      l: rnd(),
      r: bright ? 1.2 + rnd() * 1.1 : 0.45 + rnd() * 0.9,
      opacity: bright ? 0.8 + rnd() * 0.2 : 0.3 + rnd() * 0.55,
      color: STAR_COLORS[Math.floor(rnd() * STAR_COLORS.length)],
      twinkle: rnd() > 0.74,
      delay: rnd() * 5,
      duration: 2.6 + rnd() * 3.6,
    });
  }
  return stars;
}

interface AnimatedProbe {
  x: number;
  y: number;
  deg: number;
  levelId: string;
}

function useAnimatedProbe(target: ProbeState, levelId: string): AnimatedProbe {
  const initial = useRef<AnimatedProbe>({ x: target.x, y: target.y, deg: dirAngle(target.dir), levelId });
  const [view, setView] = useState<AnimatedProbe>(initial.current);
  const viewRef = useRef<AnimatedProbe>(initial.current);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = viewRef.current;
    const targetDeg = dirAngle(target.dir);
    let delta = ((targetDeg - from.deg + 540) % 360) - 180;
    const distance = Math.abs(target.x - from.x) + Math.abs(target.y - from.y);
    const reduceMotion =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const jump = reduceMotion || from.levelId !== levelId || distance > 3;

    const commit = (next: AnimatedProbe) => {
      viewRef.current = next;
      setView(next);
    };

    if (jump) {
      commit({ x: target.x, y: target.y, deg: targetDeg, levelId });
      return;
    }
    if (distance === 0 && Math.abs(delta) < 0.01) {
      return;
    }
    if (Math.abs(delta) > 180) delta = 0;
    const start = performance.now();
    const duration = distance > 0 ? 300 : 250;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next: AnimatedProbe = {
        x: from.x + (target.x - from.x) * eased,
        y: from.y + (target.y - from.y) * eased,
        deg: from.deg + delta * eased,
        levelId,
      };
      commit(next);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [target.x, target.y, target.dir, levelId]);

  return view;
}

export interface SceneProps {
  level: Level;
  probe: ProbeState;
  lit: boolean[];
  complete: boolean;
}

export function Scene({ level, probe, lit, complete, lang = 'it' }: SceneProps & { lang?: Lang }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 900, h: 560 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
            ? { w: rect.width, h: rect.height }
            : prev,
        );
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const view = useAnimatedProbe(probe, level.id);
  const world = localizeWorld(WORLDS[level.world] ?? WORLDS[1]!, lang);
  const stars = useMemo(() => buildStars(hashString(level.id)), [level.id]);

  // ----- Layout: fit the platform in the available scene while keeping HUD space -----
  const w = Math.max(320, size.w);
  const h = Math.max(280, size.h);
  const points: TilePoint[] = level.tiles.map(([x, y]) => {
    const p = project(x, y);
    return { x, y, px: p.px, py: p.py, hash: hash2(x, y) };
  });
  const minPx = Math.min(...points.map((p) => p.px - HALF_W));
  const maxPx = Math.max(...points.map((p) => p.px + HALF_W));
  const minPy = Math.min(...points.map((p) => p.py - HALF_H));
  const maxPy = Math.max(...points.map((p) => p.py + HALF_H + THICK));
  const contentW = maxPx - minPx;
  const contentTop = minPy - 96;
  const contentBottom = maxPy + 16;
  const contentH = contentBottom - contentTop;
  const centerX = (minPx + maxPx) / 2;
  const centerY = (contentTop + contentBottom) / 2;

  const sidePad = w < 560 ? 34 : 64;
  const topSafe = 100;
  const bottomSafe = 44;
  const availW = Math.max(120, w - sidePad * 2);
  const availH = Math.max(120, h - topSafe - bottomSafe);
  const scale = Math.min(availW / contentW, availH / contentH, 1.8);
  const viewW = w / scale;
  const viewH = h / scale;
  const targetScreenY = topSafe + availH / 2;
  const viewX = centerX - w / 2 / scale;
  const viewY = centerY - targetScreenY / scale;

  const fullBleed = { x: viewX - 140, y: viewY - 140, w: viewW + 280, h: viewH + 280 };
  const planetR = clamp(Math.min(viewW, viewH) * 0.12, 18, 62);
  const planetX = viewX + viewW * 0.84;
  const planetY = viewY + viewH * 0.255;
  const planetRingRx = planetR * 1.85;
  const planetRingRy = planetR * 0.5;

  const sortedTiles = useMemo(() => [...points].sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x), [level.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const beaconSet = useMemo(() => new Set(level.beacons.map(([bx, by]) => `${bx},${by}`)), [level.beacons]);
  const debris = [
    { dx: -(contentW / 2 + 74), dy: -contentH * 0.16, s: 1.0, rot: -18, delay: 0.2 },
    { dx: contentW / 2 + 82, dy: contentH * 0.2, s: 0.72, rot: 24, delay: 1.4 },
    { dx: -(contentW / 2 + 58), dy: contentH * 0.3, s: 0.52, rot: 42, delay: 2.2 },
    { dx: contentW / 2 + 64, dy: -contentH * 0.34, s: 0.58, rot: 8, delay: 0.9 },
    { dx: contentW / 2 + 150, dy: contentH * 0.02, s: 0.4, rot: -32, delay: 3.1 },
  ];

  const probePos = project(view.x, view.y);
  const dirLabel = dirName(probe.dir, lang);

  const tileTopVariants = ['tileTopA', 'tileTopB', 'tileTopC'];

  return (
    <div className={`scene-host${complete ? ' is-complete' : ''}`} ref={hostRef} aria-label={t(lang, 'scene.aria', { world: world.name, dir: dirLabel.toLowerCase() })} role="img">
      <svg
        className="scene-svg"
        viewBox={`${viewX.toFixed(2)} ${viewY.toFixed(2)} ${viewW.toFixed(2)} ${viewH.toFixed(2)}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <radialGradient id="nebulaBlue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#2f6fe0" stopOpacity="0.36" />
            <stop offset="55%" stopColor="#1d3f8f" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1d3f8f" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nebulaAccent" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={world.accent} stopOpacity="0.24" />
            <stop offset="55%" stopColor={world.accent} stopOpacity="0.08" />
            <stop offset="100%" stopColor={world.accent} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nebulaViolet" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7c5cff" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#7c5cff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="milky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8fc7ff" stopOpacity="0" />
            <stop offset="50%" stopColor="#b6d8ff" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#8fc7ff" stopOpacity="0" />
          </linearGradient>

          <radialGradient id="planetGrad" cx="34%" cy="30%" r="78%">
            <stop offset="0%" stopColor={world.planet.hue2} />
            <stop offset="46%" stopColor={world.planet.hue} />
            <stop offset="100%" stopColor="#060c1d" />
          </radialGradient>
          <radialGradient id="planetShade" cx="30%" cy="26%" r="80%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
            <stop offset="48%" stopColor="#020617" stopOpacity="0" />
            <stop offset="100%" stopColor="#01040c" stopOpacity="0.72" />
          </radialGradient>
          <linearGradient id="planetBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#000814" stopOpacity="0.22" />
          </linearGradient>

          <radialGradient id="completeAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffcf7a" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#ff9e42" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ff9e42" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="tileTopA" x1="0" y1="0" x2="0.9" y2="1">
            <stop offset="0%" stopColor="#3a5a86" />
            <stop offset="55%" stopColor="#223d62" />
            <stop offset="100%" stopColor="#132946" />
          </linearGradient>
          <linearGradient id="tileTopB" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#35527d" />
            <stop offset="55%" stopColor="#1f375b" />
            <stop offset="100%" stopColor="#112543" />
          </linearGradient>
          <linearGradient id="tileTopC" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#405f8c" />
            <stop offset="55%" stopColor="#264166" />
            <stop offset="100%" stopColor="#162c4b" />
          </linearGradient>
          <linearGradient id="tileLeft" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#12243e" />
            <stop offset="100%" stopColor="#071121" />
          </linearGradient>
          <linearGradient id="tileRight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d1c34" />
            <stop offset="100%" stopColor="#050c19" />
          </linearGradient>
          <radialGradient id="padOff" cx="40%" cy="35%" r="75%">
            <stop offset="0%" stopColor="#4b3b28" />
            <stop offset="100%" stopColor="#1c1a1c" />
          </radialGradient>
          <radialGradient id="padLit" cx="45%" cy="40%" r="75%">
            <stop offset="0%" stopColor="#ffe4a8" />
            <stop offset="45%" stopColor="#ffb454" />
            <stop offset="100%" stopColor="#a75a1a" />
          </radialGradient>
          <radialGradient id="haloAmber" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffd27a" stopOpacity="0.72" />
            <stop offset="42%" stopColor="#ffb454" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#ffb454" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="beamAmber" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#ffd480" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#ffb454" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#ffb454" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lampOff" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3e5675" />
            <stop offset="55%" stopColor="#22364f" />
            <stop offset="100%" stopColor="#15263c" />
          </linearGradient>
          <linearGradient id="lampLit" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fff0c4" />
            <stop offset="50%" stopColor="#ffb454" />
            <stop offset="100%" stopColor="#c86f1d" />
          </linearGradient>
          <linearGradient id="glassOff" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5d718d" />
            <stop offset="100%" stopColor="#293c56" />
          </linearGradient>
          <linearGradient id="glassLit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffbe9" />
            <stop offset="55%" stopColor="#ffe09a" />
            <stop offset="100%" stopColor="#ffb454" />
          </linearGradient>

          <radialGradient id="probeShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#01050d" stopOpacity="0.62" />
            <stop offset="70%" stopColor="#01050d" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#01050d" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hullGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4fbff" />
            <stop offset="48%" stopColor="#c4d9ec" />
            <stop offset="100%" stopColor="#7f9cba" />
          </linearGradient>
          <radialGradient id="visorGrad" cx="35%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#b8f4ff" />
            <stop offset="48%" stopColor="#3aa9f5" />
            <stop offset="100%" stopColor="#0d3a7a" />
          </radialGradient>
          <linearGradient id="panelGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3b82e6" />
            <stop offset="55%" stopColor="#1d4ea8" />
            <stop offset="100%" stopColor="#122f6e" />
          </linearGradient>
          <linearGradient id="debrisGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3f5878" />
            <stop offset="100%" stopColor="#14233a" />
          </linearGradient>
        </defs>

        {/* ---------- SKY ---------- */}
        <rect x={fullBleed.x} y={fullBleed.y} width={fullBleed.w} height={fullBleed.h} fill="#040a16" />
        <ellipse cx={viewX + viewW * 0.24} cy={viewY + viewH * 0.3} rx={viewW * 0.55} ry={viewH * 0.46} fill="url(#nebulaBlue)" />
        <ellipse cx={viewX + viewW * 0.86} cy={viewY + viewH * 0.74} rx={viewW * 0.48} ry={viewH * 0.44} fill="url(#nebulaAccent)" />
        <ellipse cx={viewX + viewW * 0.62} cy={viewY + viewH * 0.08} rx={viewW * 0.42} ry={viewH * 0.3} fill="url(#nebulaViolet)" />
        <ellipse
          cx={viewX + viewW * 0.5}
          cy={viewY + viewH * 0.42}
          rx={viewW * 0.72}
          ry={viewH * 0.13}
          fill="url(#milky)"
          transform={`rotate(-24 ${viewX + viewW * 0.5} ${viewY + viewH * 0.42})`}
        />

        {stars.map((star, index) => {
          const cx = viewX - 30 + star.t * (viewW + 60);
          const cy = viewY - 30 + star.l * (viewH + 60);
          return (
            <g key={index} className={star.twinkle ? 'star star-twinkle' : 'star'} style={star.twinkle ? { animationDelay: `-${star.delay}s`, animationDuration: `${star.duration}s` } : undefined}>
              {star.r > 1.45 && <circle cx={cx} cy={cy} r={star.r * 2.6} fill={star.color} opacity={0.13} />}
              <circle cx={cx} cy={cy} r={star.r} fill={star.color} opacity={star.opacity} />
            </g>
          );
        })}

        {/* ---------- PLANET ---------- */}
        <g className="planet" transform={`translate(${planetX} ${planetY})`}>
          {world.planet.ring && (
            <ellipse rx={planetRingRx} ry={planetRingRy} fill="none" stroke={world.planet.hue2} strokeOpacity={0.3} strokeWidth={planetR * 0.13} transform="rotate(-18)" />
          )}
          <circle r={planetR} fill="url(#planetGrad)" />
          <circle r={planetR} fill="url(#planetShade)" />
          <ellipse cx={-planetR * 0.1} cy={planetR * 0.16} rx={planetR * 0.96} ry={planetR * 0.15} fill="url(#planetBand)" opacity={0.65} />
          <ellipse cx={planetR * 0.12} cy={-planetR * 0.34} rx={planetR * 0.7} ry={planetR * 0.1} fill="url(#planetBand)" opacity={0.45} />
          <circle r={planetR} fill="none" stroke="#bfe4ff" strokeOpacity={0.22} strokeWidth={0.9} />
          {world.planet.ring && (
            <path
              d={`M ${-planetRingRx} 0 A ${planetRingRx} ${planetRingRy} 0 0 0 ${planetRingRx} 0`}
              fill="none"
              stroke={world.planet.hue2}
              strokeOpacity={0.72}
              strokeWidth={planetR * 0.13}
              transform="rotate(-18)"
              strokeLinecap="round"
            />
          )}
        </g>
        <circle cx={planetX - planetR * 2.15} cy={planetY + planetR * 0.9} r={Math.max(2.2, planetR * 0.08)} fill="#d9ecff" opacity={0.75} />
        <ellipse cx={planetX} cy={planetY} rx={planetR * 2.45} ry={planetR * 0.86} fill="none" stroke="#9bd5ff" strokeOpacity={0.12} strokeWidth={0.8} strokeDasharray="2 7" transform={`rotate(-18 ${planetX} ${planetY})`} />

        {/* ---------- DEBRIS ---------- */}
        {debris.map((rock, index) => (
          <g
            key={index}
            className="debris"
            style={{ animationDelay: `-${rock.delay}s` }}
            transform={`translate(${centerX + rock.dx + (index === 4 ? Math.min(60, contentW * 0.15) : 0)} ${centerY + rock.dy}) rotate(${rock.rot}) scale(${rock.s})`}
          >
            <path d="M -18 -4 L -10 -15 L 6 -17 L 19 -8 L 17 6 L 5 15 L -11 12 L -19 4 Z" fill="url(#debrisGrad)" stroke="#90b8e0" strokeOpacity="0.24" strokeWidth="1.1" />
            <ellipse cx="-4" cy="-4" rx="5.5" ry="4" fill="#08131f" opacity="0.5" />
            <ellipse cx="6" cy="5" rx="3.2" ry="2.4" fill="#08131f" opacity="0.45" />
            <path d="M -13 -8 L -5 -13" stroke="#b9dcff" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        ))}

        {/* ---------- ORBIT DECOR ---------- */}
        <g opacity="0.55" fill="none" stroke="#8cc6ff" strokeOpacity="0.13">
          <ellipse cx={centerX} cy={centerY + 6} rx={Math.max(150, contentW * 0.82)} ry={Math.max(60, contentH * 0.36)} strokeDasharray="2 8" />
          <ellipse cx={centerX} cy={centerY + 6} rx={Math.max(200, contentW * 1.05)} ry={Math.max(78, contentH * 0.48)} strokeDasharray="1 12" />
        </g>

        {complete && (
          <ellipse
            className="complete-aura"
            cx={centerX}
            cy={centerY + 4}
            rx={contentW * 0.78 + 30}
            ry={contentH * 0.5 + 20}
            fill="url(#completeAura)"
          />
        )}

        {/* ---------- PLATFORM ---------- */}
        {sortedTiles.map((tile) => {
          const { x, y, px, py, hash } = tile;
          const topId = tileTopVariants[Math.floor(hash * 3) % 3];
          const hasBeacon = beaconSet.has(`${x},${y}`);
          const padDx = (hash2(x, y, 3) - 0.5) * 22;
          const padDy = (hash2(x, y, 5) - 0.5) * 8;
          return (
            <g key={`${x},${y}`} className="tile">
              <polygon
                points={`${px - HALF_W},${py} ${px},${py + HALF_H} ${px},${py + HALF_H + THICK} ${px - HALF_W},${py + THICK}`}
                fill="url(#tileLeft)"
              />
              <polygon
                points={`${px + HALF_W},${py} ${px},${py + HALF_H} ${px},${py + HALF_H + THICK} ${px + HALF_W},${py + THICK}`}
                fill="url(#tileRight)"
              />
              <polygon
                points={`${px - HALF_W},${py} ${px},${py - HALF_H} ${px + HALF_W},${py} ${px},${py + HALF_H}`}
                fill={`url(#${topId})`}
                stroke="rgba(155,205,255,0.26)"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <polygon
                points={`${px},${py - HALF_H + 6} ${px + HALF_W - 11},${py} ${px},${py + HALF_H - 6} ${px - HALF_W + 11},${py}`}
                fill="none"
                stroke="rgba(190,225,255,0.1)"
                strokeWidth="1"
              />
              <path
                d={`M ${px - HALF_W + 3},${py - 0.5} L ${px},${py - HALF_H + 1} L ${px + HALF_W - 3},${py - 0.5}`}
                fill="none"
                stroke="rgba(205,235,255,0.35)"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              {hash2(x, y, 11) > 0.25 && (
                <ellipse cx={px + (hash2(x, y, 13) - 0.5) * 36} cy={py + padDy} rx={4 + hash2(x, y, 17) * 4} ry={2.2 + hash2(x, y, 19) * 2} fill="rgba(5,12,24,0.3)" stroke="rgba(160,205,255,0.09)" strokeWidth="0.8" />
              )}
              {hash2(x, y, 23) > 0.38 && (
                <ellipse cx={px + (hash2(x, y, 29) - 0.5) * 44} cy={py + (hash2(x, y, 31) - 0.5) * 10} rx={2.4 + hash2(x, y, 37) * 3} ry={1.4 + hash2(x, y, 41) * 1.5} fill="rgba(5,12,24,0.26)" />
              )}
              <ellipse cx={px + padDx * 0.3} cy={py + padDy * 0.4} rx={11} ry={5} fill="rgba(5,12,24,0.14)" />
              {hasBeacon && (
                <ellipse cx={px} cy={py + 1} rx={38} ry={22} fill={lit.some((value) => value) ? 'rgba(255,180,84,0.06)' : 'rgba(255,180,84,0.035)'} />
              )}
              <polygon
                points={`${px},${py + HALF_H} ${px + HALF_W},${py} ${px + HALF_W},${py + THICK} ${px},${py + HALF_H + THICK}`}
                fill="none"
                stroke="rgba(5,12,24,0.35)"
                strokeWidth="0.8"
              />
            </g>
          );
        })}

        {/* ---------- BEACONS ---------- */}
        {level.beacons.map(([bx, by], index) => {
          const { px, py } = project(bx, by);
          const isLit = Boolean(lit[index]);
          return (
            <g key={`${bx},${by}`} className={`beacon ${isLit ? 'is-lit' : 'is-off'}`} transform={`translate(${px}, ${py - 2})`}>
              {isLit && (
                <>
                  <circle className="beacon-halo" cx="0" cy="-23" r="46" fill="url(#haloAmber)" />
                  <path className="beacon-beam" d="M -5 -29 L -20 -82 Q 0 -92 20 -82 L 5 -29 Z" fill="url(#beamAmber)" />
                </>
              )}
              <ellipse cx="0" cy="3" rx="16" ry="8.5" fill="rgba(2,7,15,0.55)" />
              <ellipse cx="0" cy="1" rx="13" ry="7" fill={isLit ? 'url(#padLit)' : 'url(#padOff)'} stroke={isLit ? 'rgba(255,226,160,0.8)' : 'rgba(255,180,84,0.35)'} strokeWidth="1" />
              <ellipse cx="0" cy="1" rx="7" ry="3.6" fill="rgba(6,12,22,0.45)" />
              <path d="M -6 1 L -5 -26 Q 0 -31 5 -26 L 6 1 Z" fill={isLit ? 'url(#lampLit)' : 'url(#lampOff)'} stroke={isLit ? 'rgba(255,239,200,0.85)' : 'rgba(160,200,240,0.35)'} strokeWidth="1" strokeLinejoin="round" />
              <rect x="-4" y="-25" width="8" height="17" rx="3.6" fill={isLit ? 'url(#glassLit)' : 'url(#glassOff)'} stroke={isLit ? 'rgba(255,248,225,0.9)' : 'rgba(160,200,240,0.25)'} strokeWidth="0.8" />
              <ellipse cx="0" cy="-29" rx="6.2" ry="2.6" fill={isLit ? '#ffe6ac' : '#334a66'} stroke="rgba(200,225,255,0.3)" strokeWidth="0.8" />
              <ellipse cx="0" cy="-29" rx="2.2" ry="1" fill={isLit ? '#fffdf5' : '#1a2b42'} />
              {isLit ? (
                <>
                  <circle className="beacon-core" cx="0" cy="-17" r="3" fill="#fffdf4" />
                  <circle className="spark spark-1" cx="11" cy="-38" r="1.6" fill="#ffe3a6" />
                  <circle className="spark spark-2" cx="-12" cy="-46" r="1.2" fill="#ffd480" />
                  <circle className="spark spark-3" cx="7" cy="-58" r="1.4" fill="#fff0c8" />
                  <circle className="spark spark-4" cx="-8" cy="-34" r="1" fill="#ffd480" />
                </>
              ) : (
                <circle cx="0" cy="-17" r="2" fill="#ffb454" opacity="0.4" />
              )}
            </g>
          );
        })}

        {/* ---------- PROBE L-07 ---------- */}
        <g transform={`translate(${probePos.px.toFixed(2)} ${probePos.py.toFixed(2)})`} className="probe">
          <ellipse cx="0" cy="11" rx="29" ry="13" fill="url(#probeShadow)" />
          <g transform={`translate(0 -21) rotate(${view.deg.toFixed(2)})`}>
            <g className="probe-flames">
              <path d="M -23 -7 L -41 -11 L -33 -4 L -42 -1 L -24 0 Z" fill="#73e6ff" opacity="0.82" />
              <path d="M -23 7 L -41 11 L -33 4 L -42 1 L -24 0 Z" fill="#73e6ff" opacity="0.82" />
              <path d="M -23 -3 L -34 -4 L -28 0 L -23 3 Z" fill="#d9fbff" opacity="0.9" />
            </g>
            {/* solar wings */}
            <rect x="-14" y="-23.5" width="27" height="9.5" rx="3" fill="url(#panelGrad)" stroke="rgba(150,222,255,0.6)" strokeWidth="1" />
            <path d="M -6 -23.5 v9.5 M 1 -23.5 v9.5 M 8 -23.5 v9.5" stroke="#061426" strokeOpacity="0.5" strokeWidth="0.8" />
            <rect x="-14" y="14" width="27" height="9.5" rx="3" fill="url(#panelGrad)" stroke="rgba(150,222,255,0.6)" strokeWidth="1" />
            <path d="M -6 14 v9.5 M 1 14 v9.5 M 8 14 v9.5" stroke="#061426" strokeOpacity="0.5" strokeWidth="0.8" />
            <path d="M -12 -14 L -12 -21 M -12 14 L -12 21" stroke="rgba(160,205,240,0.55)" strokeWidth="1.6" strokeLinecap="round" />
            {/* antenna */}
            <path d="M -7 -7.5 L -13 -19" stroke="#d6ebfb" strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="-13.4" cy="-20.2" r="4.8" fill="#ffb454" opacity="0.24" />
            <circle cx="-13.4" cy="-20.2" r="2.4" fill="#ffb454" />
            {/* hull */}
            <path
              d="M 24.5 0 L 15 -9.2 L -10 -11.2 Q -20.5 -10.2 -24 -3.4 L -24 3.4 Q -20.5 10.2 -10 11.2 L 15 9.2 Z"
              fill="url(#hullGrad)"
              stroke="rgba(235,247,255,0.92)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M 13.5 -8.4 Q 20 -4.6 23.4 0" fill="none" stroke="#ffb454" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M -23.6 -3.4 Q -25 0 -23.6 3.4" fill="none" stroke="#ff9e42" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="-18" y="4.4" width="12.5" height="3.2" rx="1.6" fill="#ffb454" opacity="0.92" />
            <ellipse cx="7.2" cy="0" rx="7.4" ry="4.7" fill="url(#visorGrad)" stroke="rgba(240,252,255,0.78)" strokeWidth="0.9" />
            <ellipse cx="9.3" cy="-1.6" rx="2.3" ry="1.1" fill="#ffffff" opacity="0.7" />
            <text x="-8.2" y="1.7" fontSize="4" fontFamily="'JetBrains Mono', monospace" fontWeight="700" fill="#1a3350" textAnchor="middle" letterSpacing="0.2">
              L-07
            </text>
            <circle cx="21.8" cy="0" r="2" fill="#e2fcff" />
            <circle cx="21.8" cy="0" r="4.6" fill="#9be7ff" opacity="0.22" />
            <circle cx="-15" cy="0" r="1.6" fill="#9be7ff" />
          </g>
        </g>
      </svg>
    </div>
  );
}
