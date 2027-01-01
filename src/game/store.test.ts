import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * The store persists through `localStorage`. The default test environment is Node,
 * so we install a tiny in-memory implementation before importing the store.
 */
const memory = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, String(value));
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
    clear: () => {
      memory.clear();
    },
  },
});

const {
  useGame,
  programOf,
  totalStars,
  DEFAULT_SETTINGS,
  TEXT_SCALES,
  FINALE_ID,
} = await import('./store');
const { LEVELS, indexOfLevel } = await import('./levels');
const { countBlocks } = await import('./blocks');
type Program = import('./types').Program;
type BlockNode = import('./types').BlockNode;

const SAVE_KEY = 'lumen-save-v1';

const solution = (index: number): Program => structuredClone(LEVELS[index].solution);

function resetStore() {
  memory.clear();
  useGame.setState({
    levelIndex: 0,
    programs: {},
    progress: {},
    settings: { ...DEFAULT_SETTINGS },
    teacherMode: false,
    seenWorlds: [],
    tutorialDone: false,
    tutorialCelebrated: false,
    lastDeleted: null,
    worldCard: null,
    showEpilogue: false,
    frames: [],
    frameIndex: 0,
    playback: 'idle',
    simulation: null,
    selectedBlockId: null,
    hoveredBlockId: null,
    showCompletion: false,
    lastStars: 0,
    modal: null,
    toast: null,
  });
}

/** Starts the current program and pumps frames until the run is over. */
function runToEnd() {
  useGame.getState().startRun();
  let guard = 0;
  while (useGame.getState().advanceFrame() && guard < 5000) guard += 1;
  expect(guard).toBeLessThan(5000);
}

beforeEach(resetStore);
afterEach(resetStore);

describe('program editing', () => {
  it('returns a stable empty program for untouched levels', () => {
    const first = programOf(useGame.getState());
    const second = programOf(useGame.getState());
    expect(first).toEqual([]);
    expect(first).toBe(second);
  });

  it('appends blocks, selects the new block and invalidates a previous run', () => {
    useGame.setState({ levelIndex: 0 });
    useGame.setState({
      programs: { [LEVELS[0].id]: solution(0) },
    });
    runToEnd();
    expect(useGame.getState().playback).toBe('done');

    useGame.getState().addBlock('avanti');
    const state = useGame.getState();
    const program = programOf(state);
    expect(program).toHaveLength(5);
    expect(program[4].kind).toBe('avanti');
    expect(state.selectedBlockId).toBe(program[4].id);
    expect(state.playback).toBe('idle');
    expect(state.frames).toEqual([]);
    expect(state.simulation).toBeNull();
    expect(state.showCompletion).toBe(false);
  });

  it('ignores tools that are not available in the current sector', () => {
    useGame.getState().addBlock('repeat');
    expect(programOf(useGame.getState())).toEqual([]);
    expect(useGame.getState().toast).toBeNull();
  });

  it('defaults conditions to the first one offered by the level', () => {
    useGame.setState({ levelIndex: indexOfLevel('s05-fari-a-sorpresa') }); // conditions: ['su_faro']
    useGame.getState().addBlock('if');
    const block = programOf(useGame.getState())[0];
    expect(block.kind).toBe('if');
    expect(block.cond).toBe('su_faro');
    expect(block.children).toEqual([]);
  });

  it('allows a single passo() procedure per sector', () => {
    useGame.setState({ levelIndex: indexOfLevel('s08-modulo-orbitale') }); // tools include def/call
    useGame.getState().addBlock('def');
    expect(programOf(useGame.getState())).toHaveLength(1);

    useGame.getState().addBlock('def');
    expect(programOf(useGame.getState())).toHaveLength(1);
    expect(useGame.getState().toast?.tone).toBe('warn');
    expect(useGame.getState().toast?.text).toContain('Procedura');
  });

  it('moves a block into a container and selects it', () => {
    useGame.setState({ levelIndex: indexOfLevel('s03-pioggia-di-meteore') }); // tools: repeat
    const repeat = { id: 'r1', kind: 'repeat', times: 2, children: [] } as BlockNode;
    const move = { id: 'm1', kind: 'avanti' } as BlockNode;
    useGame.setState({ programs: { [LEVELS[indexOfLevel('s03-pioggia-di-meteore')].id]: [repeat, move] } });

    useGame.getState().moveBlockTo('m1', 'r1', 0);
    const program = programOf(useGame.getState());
    expect(program.map((block) => block.id)).toEqual(['r1']);
    expect(program[0].children?.map((block) => block.id)).toEqual(['m1']);
    expect(useGame.getState().selectedBlockId).toBe('m1');
  });

  it('refuses to move a container inside itself', () => {
    useGame.setState({ levelIndex: indexOfLevel('s03-pioggia-di-meteore') });
    const repeat = { id: 'r1', kind: 'repeat', times: 2, children: [] } as BlockNode;
    const move = { id: 'm1', kind: 'avanti' } as BlockNode;
    useGame.setState({ programs: { [LEVELS[indexOfLevel('s03-pioggia-di-meteore')].id]: [repeat, move] } });

    useGame.getState().moveBlockTo('r1', 'r1', 0);
    const program = programOf(useGame.getState());
    expect(program.map((block) => block.id)).toEqual(['r1', 'm1']);
    expect(program[0].children).toEqual([]);
  });

  it('shifts blocks with shiftBlockBy and keeps the selection on the moved block', () => {
    useGame.setState({ levelIndex: 0 });
    useGame.setState({
      programs: {
        [LEVELS[0].id]: [
          { id: 'a', kind: 'avanti' },
          { id: 'b', kind: 'accendi' },
        ],
      },
    });

    useGame.getState().shiftBlockBy('b', -1);
    expect(programOf(useGame.getState()).map((block) => block.id)).toEqual(['b', 'a']);
    expect(useGame.getState().selectedBlockId).toBe('b');

    // Already first: nothing changes.
    useGame.getState().shiftBlockBy('b', -1);
    expect(programOf(useGame.getState()).map((block) => block.id)).toEqual(['b', 'a']);
  });

  it('patches loop counts and conditions, clamped to the allowed ranges', () => {
    const s05 = indexOfLevel('s05-fari-a-sorpresa');
    useGame.setState({ levelIndex: s05 });
    const repeat = { id: 'r1', kind: 'repeat', times: 2, children: [] } as BlockNode;
    const conditional = {
      id: 'i1',
      kind: 'if',
      cond: 'su_faro',
      children: [],
    } as BlockNode;
    useGame.setState({ programs: { [LEVELS[s05].id]: [repeat, conditional] } });

    useGame.getState().patchBlock('r1', { times: 99 });
    expect(programOf(useGame.getState())[0].times).toBe(10);
    useGame.getState().patchBlock('r1', { times: 0 });
    expect(programOf(useGame.getState())[0].times).toBe(1);
    useGame.getState().patchBlock('i1', { cond: 'davanti_libero' });
    expect(programOf(useGame.getState())[1].cond).toBe('davanti_libero');
  });

  it('deletes blocks and repairs the selection', () => {
    useGame.setState({ levelIndex: 0 });
    const program: Program = [
      { id: 'r', kind: 'repeat', times: 2, children: [{ id: 'm', kind: 'avanti' }] },
      { id: 'l', kind: 'accendi' },
    ];
    useGame.setState({ programs: { [LEVELS[0].id]: program }, selectedBlockId: 'l' });

    useGame.getState().deleteBlock('l');
    expect(programOf(useGame.getState()).map((block) => block.id)).toEqual(['r']);
    expect(useGame.getState().selectedBlockId).toBeNull();

    useGame.getState().selectBlock('r');
    useGame.getState().deleteBlock('m');
    expect(workspaceIds(programOf(useGame.getState()))).toEqual(['r']);
    expect(useGame.getState().selectedBlockId).toBe('r');
  });

  it('clears the program and the selection', () => {
    useGame.setState({ levelIndex: 0 });
    useGame.setState({ programs: { [LEVELS[0].id]: solution(0) }, selectedBlockId: 'x' });
    useGame.getState().clearProgram();
    expect(programOf(useGame.getState())).toEqual([]);
    expect(useGame.getState().selectedBlockId).toBeNull();
  });
});

describe('navigation and sectors', () => {
  it('offers every sector from the start, with no locks', () => {
    expect(LEVELS).toHaveLength(33);
    for (let index = 0; index < LEVELS.length; index += 1) {
      useGame.setState({ levelIndex: 0, seenWorlds: [1, 2, 3, 4, 5] });
      expect(useGame.getState().loadLevel(index)).toBe(true);
      expect(useGame.getState().levelIndex).toBe(index);
    }
    expect(useGame.getState().loadLevel(LEVELS.length)).toBe(false);
    expect(useGame.getState().loadLevel(-1)).toBe(false);
  });

  it('nextLevel moves to the following sector after a completed mission', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) }, seenWorlds: [1, 2, 3, 4, 5] });
    runToEnd();
    expect(useGame.getState().progress[LEVELS[0].id]?.completed).toBe(true);

    useGame.getState().nextLevel();
    expect(useGame.getState().levelIndex).toBe(1);
    expect(useGame.getState().showCompletion).toBe(false);
    expect(useGame.getState().playback).toBe('idle');
    expect(useGame.getState().frames).toEqual([]);
  });

  it('teacher mode only gates the editor and does not change which sectors can be opened', () => {
    expect(useGame.getState().teacherMode).toBe(false);
    expect(useGame.getState().loadLevel(LEVELS.length - 1)).toBe(true);
    expect(useGame.getState().levelIndex).toBe(LEVELS.length - 1);

    useGame.getState().toggleTeacherMode();
    expect(useGame.getState().teacherMode).toBe(true);
    expect(useGame.getState().toast?.tone).toBe('info');
    useGame.getState().toggleTeacherMode();
    expect(useGame.getState().teacherMode).toBe(false);
  });

  it('opens the map instead of going past the last sector', () => {
    useGame.setState({
      levelIndex: LEVELS.length - 1,
      progress: Object.fromEntries(
        LEVELS.map((level) => [level.id, { stars: 3, bestBlocks: 1, completed: true }]),
      ),
    });
    useGame.getState().nextLevel();
    expect(useGame.getState().levelIndex).toBe(LEVELS.length - 1);
    expect(useGame.getState().modal).toBe('levels');
  });

  it('opens and closes modals', () => {
    useGame.getState().openModal('help');
    expect(useGame.getState().modal).toBe('help');
    useGame.getState().closeModal();
    expect(useGame.getState().modal).toBeNull();
    useGame.getState().openModal('editor');
    expect(useGame.getState().modal).toBe('editor');
    useGame.getState().closeEditor();
    expect(useGame.getState().modal).toBeNull();
    expect(useGame.getState().frames).toEqual([]);
    expect(useGame.getState().playback).toBe('idle');
  });

  it('shows each world intro card once and only when entering that world', () => {
    useGame.setState({ seenWorlds: [], worldCard: null, levelIndex: 0 });
    useGame.getState().ensureWorldIntro();
    expect(useGame.getState().worldCard?.id).toBe(1);
    expect(useGame.getState().seenWorlds).toEqual([1]);
    useGame.getState().dismissWorldCard();
    expect(useGame.getState().worldCard).toBeNull();

    // Re-entering world 1 does not show the card again.
    useGame.getState().ensureWorldIntro();
    expect(useGame.getState().worldCard).toBeNull();

    // Jumping to world 3 shows its card once.
    useGame.setState({ levelIndex: LEVELS.findIndex((level) => level.world === 3), worldCard: null });
    useGame.getState().ensureWorldIntro();
    expect(useGame.getState().worldCard?.id).toBe(3);
    expect(useGame.getState().seenWorlds).toEqual([1, 3]);
  });

  it('loadLevel triggers the world card when the world has not been seen yet', () => {
    useGame.setState({ seenWorlds: [], worldCard: null });
    useGame.getState().loadLevel(LEVELS.findIndex((level) => level.world === 2)); // first sector of world 2
    expect(useGame.getState().worldCard?.id).toBe(2);
  });

  it('shows the epilogue only at the first victory of the final sector', () => {
    const finaleIndex = LEVELS.findIndex((level) => level.id === FINALE_ID);
    expect(finaleIndex).toBe(LEVELS.length - 1);
    const finale = LEVELS[finaleIndex];
    useGame.setState({
      levelIndex: finaleIndex,
      programs: { [finale.id]: structuredClone(finale.solution) },
      progress: {},
      seenWorlds: [1, 2, 3, 4, 5],
    });
    runToEnd();
    expect(useGame.getState().showCompletion).toBe(true);
    expect(useGame.getState().showEpilogue).toBe(true);
    expect(useGame.getState().progress[finale.id]?.completed).toBe(true);

    // Second victory: no epilogue.
    useGame.getState().closeCompletion();
    runToEnd();
    expect(useGame.getState().showEpilogue).toBe(false);
  });

  it('a normal sector victory never shows the epilogue', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) }, seenWorlds: [1, 2, 3, 4, 5] });
    runToEnd();
    expect(useGame.getState().showCompletion).toBe(true);
    expect(useGame.getState().showEpilogue).toBe(false);
  });

  it('loads a level with a fresh runtime state', () => {
    useGame.setState({
      programs: { [LEVELS[0].id]: solution(0) },
      progress: { [LEVELS[0].id]: { stars: 3, bestBlocks: 4, completed: true } },
    });
    useGame.getState().startRun();
    useGame.getState().advanceFrame();
    expect(useGame.getState().frames.length).toBeGreaterThan(0);

    expect(useGame.getState().loadLevel(1)).toBe(true);
    const state = useGame.getState();
    expect(state.frames).toEqual([]);
    expect(state.playback).toBe('idle');
    expect(state.frameIndex).toBe(0);
    expect(state.simulation).toBeNull();
    expect(state.selectedBlockId).toBeNull();
    expect(programOf(state)).toEqual([]);
  });
});

describe('settings', () => {
  it('starts with the Python panel closed and toggles it, optionally forcing a state', () => {
    expect(DEFAULT_SETTINGS.pythonHidden).toBe(true);
    expect(useGame.getState().settings.pythonHidden).toBe(true);
    useGame.getState().togglePython();
    expect(useGame.getState().settings.pythonHidden).toBe(false);
    useGame.getState().togglePython(true);
    expect(useGame.getState().settings.pythonHidden).toBe(true);
    useGame.getState().togglePython(false);
    expect(useGame.getState().settings.pythonHidden).toBe(false);
  });

  it('steps the text scale within its bounds', () => {
    useGame.getState().stepTextScale(1);
    expect(useGame.getState().settings.textScale).toBe(TEXT_SCALES[2]);
    useGame.getState().patchSettings({ textScale: TEXT_SCALES[TEXT_SCALES.length - 1] });
    useGame.getState().stepTextScale(1);
    expect(useGame.getState().settings.textScale).toBe(TEXT_SCALES[TEXT_SCALES.length - 1]);

    useGame.getState().patchSettings({ textScale: TEXT_SCALES[0] });
    useGame.getState().stepTextScale(-1);
    expect(useGame.getState().settings.textScale).toBe(TEXT_SCALES[0]);
  });

  it('clamps the panel widths to their limits', () => {
    useGame.getState().setPanelWidth('left', 10);
    expect(useGame.getState().settings.leftW).toBe(260);
    useGame.getState().setPanelWidth('left', 9999);
    expect(useGame.getState().settings.leftW).toBe(520);
    useGame.getState().setPanelWidth('right', 10);
    expect(useGame.getState().settings.rightW).toBe(350);
    useGame.getState().setPanelWidth('right', 9999.4);
    expect(useGame.getState().settings.rightW).toBe(620);
  });

  it('normalizes invalid settings through patchSettings', () => {
    useGame.getState().patchSettings({ textScale: 0.77, speed: 7 as never, leftW: -5 });
    const settings = useGame.getState().settings;
    expect(settings.textScale).toBe(1);
    expect(settings.speed).toBe(1);
    expect(settings.leftW).toBe(260);
  });

  it('accepts only supported playback speeds', () => {
    useGame.getState().setSpeed(2);
    expect(useGame.getState().settings.speed).toBe(2);
    useGame.getState().setSpeed(3 as never);
    expect(useGame.getState().settings.speed).toBe(2);
  });
});

describe('execution', () => {
  it('warns when running an empty program', () => {
    useGame.getState().startRun();
    expect(useGame.getState().playback).toBe('idle');
    expect(useGame.getState().toast?.tone).toBe('warn');
    expect(useGame.getState().toast?.text).toContain('blocco');
  });

  it('stepForward builds the trace on first use, pauses and advances one frame', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) } });
    useGame.getState().stepForward();
    const state = useGame.getState();
    expect(state.playback).toBe('paused');
    expect(state.frameIndex).toBe(1);
    expect(state.frames[0].kind).toBe('start');
    expect(state.frames[state.frameIndex].countsAsStep).toBe(true);
    expect(state.showCompletion).toBe(false);
  });

  it('toggleRun pauses and resumes a run', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) } });
    useGame.getState().toggleRun();
    expect(useGame.getState().playback).toBe('running');
    useGame.getState().toggleRun();
    expect(useGame.getState().playback).toBe('paused');
    useGame.getState().toggleRun();
    expect(useGame.getState().playback).toBe('running');
    const atPause = useGame.getState().frameIndex;
    useGame.getState().pauseRun();
    expect(useGame.getState().frameIndex).toBe(atPause);
    expect(useGame.getState().playback).toBe('paused');
  });

  it('never steps past the end of the trace', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) } });
    runToEnd();
    const finalIndex = useGame.getState().frameIndex;
    expect(useGame.getState().advanceFrame()).toBe(false);
    expect(useGame.getState().frameIndex).toBe(finalIndex);
    useGame.getState().stepForward();
    expect(useGame.getState().playback).toBe('done');
  });

  it('records 3 stars and the block count on success', () => {
    const level = LEVELS[0];
    useGame.setState({ levelIndex: 0, programs: { [level.id]: solution(0) } });
    runToEnd();
    const state = useGame.getState();
    expect(state.playback).toBe('done');
    expect(state.showCompletion).toBe(true);
    expect(state.lastStars).toBe(3);
    expect(state.frames[state.frameIndex].kind).toBe('success');
    expect(state.progress[level.id]).toEqual({
      completed: true,
      stars: 3,
      bestBlocks: 4,
    });
    expect(totalStars(state.progress)).toBe(3);
  });

  it('keeps the best stars and the lowest block count across replays', () => {
    const level = LEVELS[0];
    useGame.setState({ levelIndex: 0, programs: { [level.id]: solution(0) } });
    runToEnd();
    expect(useGame.getState().lastStars).toBe(3);

    // Five blocks: same path plus a redundant (harmless) accendi() on the lit beacon.
    const verbose: Program = [...solution(0), { id: 'extra', kind: 'accendi' }];
    expect(countBlocks(verbose)).toBe(5);
    useGame.setState({ programs: { [level.id]: verbose } });
    runToEnd();
    const state = useGame.getState();
    expect(state.frames[state.frameIndex].kind).toBe('success');
    expect(state.lastStars).toBe(2);
    expect(state.progress[level.id]).toEqual({
      completed: true,
      stars: 3,
      bestBlocks: 4,
    });
  });

  it('does not record progress for an incomplete mission', () => {
    const level = LEVELS[0];
    useGame.setState({
      levelIndex: 0,
      programs: { [level.id]: [{ id: 'm', kind: 'avanti' }] },
    });
    runToEnd();
    const state = useGame.getState();
    expect(state.playback).toBe('done');
    expect(state.frames[state.frameIndex].kind).toBe('incomplete');
    expect(state.showCompletion).toBe(false);
    expect(state.lastStars).toBe(0);
    expect(state.progress[level.id]).toBeUndefined();
  });

  it('stops on a runtime error without recording progress', () => {
    const level = LEVELS[0];
    // Walking off the platform is an error.
    const offEdge: Program = [
      { id: 'm1', kind: 'avanti' },
      { id: 'm2', kind: 'avanti' },
      { id: 'm3', kind: 'avanti' },
      { id: 'm4', kind: 'avanti' },
    ];
    useGame.setState({ levelIndex: 0, programs: { [level.id]: offEdge } });
    runToEnd();
    const state = useGame.getState();
    expect(state.playback).toBe('done');
    expect(state.frames[state.frameIndex].kind).toBe('error');
    expect(state.showCompletion).toBe(false);
    expect(state.lastStars).toBe(0);
    expect(state.progress[level.id]).toBeUndefined();
  });

  it('resetRun returns to the initial idle state', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) } });
    useGame.getState().startRun();
    useGame.getState().advanceFrame();
    useGame.getState().resetRun();
    const state = useGame.getState();
    expect(state.playback).toBe('idle');
    expect(state.frames).toEqual([]);
    expect(state.frameIndex).toBe(0);
    expect(state.simulation).toBeNull();
    expect(state.showCompletion).toBe(false);
    // The program itself is preserved.
    expect(programOf(state)).toEqual(solution(0));
  });

  it('closeCompletion hides the overlay but keeps the result state', () => {
    useGame.setState({ levelIndex: 0, programs: { [LEVELS[0].id]: solution(0) } });
    runToEnd();
    useGame.getState().closeCompletion();
    expect(useGame.getState().showCompletion).toBe(false);
    expect(useGame.getState().playback).toBe('done');
    expect(useGame.getState().lastStars).toBe(3);
  });
});

describe('persistence', () => {
  it('saves programs, progress and settings under lumen-save-v1 (version 2)', () => {
    useGame.setState({ levelIndex: 0 });
    useGame.getState().addBlock('avanti');
    useGame.getState().togglePython(); // closed by default -> opened
    useGame.getState().setPanelWidth('left', 400);
    useGame.getState().setSpeed(2);
    useGame.getState().toggleTeacherMode();

    const raw = memory.get(SAVE_KEY);
    expect(raw).toBeTruthy();
    const saved = JSON.parse(raw as string);
    expect(saved.version).toBe(2);
    expect(saved.state.settings).toMatchObject({
      leftW: 400,
      pythonHidden: false,
      speed: 2,
    });
    expect(saved.state.programs[LEVELS[0].id]).toHaveLength(1);
    expect(saved.state.teacherMode).toBe(true);
    expect(saved.state.seenWorlds).toEqual([]);
    // Transient execution data is not persisted.
    expect(saved.state.frames).toBeUndefined();
    expect(saved.state.playback).toBeUndefined();
    expect(saved.state.modal).toBeUndefined();
    expect(saved.state.worldCard).toBeUndefined();
  });

  it('remembers the Python panel choice after a reload', async () => {
    useGame.setState({ settings: { ...DEFAULT_SETTINGS, pythonHidden: true } });
    useGame.getState().togglePython(); // user opens it
    await useGame.persist.rehydrate();
    expect(useGame.getState().settings.pythonHidden).toBe(false);

    useGame.getState().togglePython(); // user closes it
    await useGame.persist.rehydrate();
    expect(useGame.getState().settings.pythonHidden).toBe(true);
  });

  it('sanitizes corrupted saved data when hydrating', async () => {
    memory.set(
      SAVE_KEY,
      JSON.stringify({
        version: 1,
        state: {
          levelIndex: 99,
          unlockAll: 'yes',
          settings: {
            leftW: 9999,
            rightW: 5,
            pythonHidden: 1,
            textScale: 0.77,
            speed: 7,
          },
          progress: { [LEVELS[0].id]: { stars: 2, bestBlocks: 9, completed: true } },
          programs: null,
        },
      }),
    );

    await useGame.persist.rehydrate();
    const state = useGame.getState();
    expect(state.levelIndex).toBe(LEVELS.length - 1);
    expect(state.teacherMode).toBe(true);
    expect(state.programs).toEqual({});
    expect(state.settings).toEqual({
      leftW: 520,
      rightW: 350,
      pythonHidden: true,
      textScale: 1,
      speed: 1,
      language: 'it',
    });
    expect(state.progress[LEVELS[0].id]).toEqual({ stars: 2, bestBlocks: 9, completed: true });
    // Runtime fields are never taken from storage.
    expect(state.playback).toBe('idle');
    expect(state.frames).toEqual([]);
  });

  it('falls back to defaults when the saved payload is missing or partial', async () => {
    memory.set(SAVE_KEY, JSON.stringify({ version: 1, state: {} }));
    await useGame.persist.rehydrate();
    const state = useGame.getState();
    expect(state.levelIndex).toBe(0);
    expect(state.teacherMode).toBe(false);
    expect(state.seenWorlds).toEqual([]);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.settings.pythonHidden).toBe(true);
    expect(state.programs).toEqual({});
    expect(state.progress).toEqual({});
  });

  it('keeps an existing save at version 1 preferences (including Python open)', async () => {
    memory.set(
      SAVE_KEY,
      JSON.stringify({
        version: 1,
        state: {
          levelIndex: 2,
          unlockAll: false,
          settings: { ...DEFAULT_SETTINGS, pythonHidden: false },
          progress: {},
          programs: {},
        },
      }),
    );
    await useGame.persist.rehydrate();
    const state = useGame.getState();
    expect(state.levelIndex).toBe(2);
    expect(state.teacherMode).toBe(false);
    expect(state.settings.pythonHidden).toBe(false);
    expect(state.settings.leftW).toBe(DEFAULT_SETTINGS.leftW);
  });
});

/** Depth-first list of block ids, used to assert tree mutations. */
function workspaceIds(program: Program): string[] {
  const out: string[] = [];
  const visit = (blocks: Program) => {
    for (const block of blocks) {
      out.push(block.id);
      if (block.children) visit(block.children);
    }
  };
  visit(program);
  return out;
}

describe('insertion at a precise slot (drag from the palette)', () => {
  const repeatIdx = LEVELS.findIndex((level) => level.tools.includes('repeat'));
  const defIdx = LEVELS.findIndex((level) => level.tools.includes('def'));

  it('inserts at the top, in the middle and at the end of the root list', () => {
    useGame.getState().addBlock('avanti');
    useGame.getState().addBlock('avanti');
    const [a, b] = programOf(useGame.getState());

    useGame.getState().insertBlockAt('accendi', null, 0);
    let program = programOf(useGame.getState());
    expect(program.map((block) => block.kind)).toEqual(['accendi', 'avanti', 'avanti']);
    expect(program[1].id).toBe(a.id);
    expect(program[2].id).toBe(b.id);
    // The freshly inserted block becomes the selected one.
    expect(useGame.getState().selectedBlockId).toBe(program[0].id);

    useGame.getState().insertBlockAt('accendi', null, 2);
    program = programOf(useGame.getState());
    expect(program.map((block) => block.kind)).toEqual(['accendi', 'avanti', 'accendi', 'avanti']);
    expect(program[1].id).toBe(a.id);
    expect(program[3].id).toBe(b.id);
  });

  it('clamps out-of-range indexes inside the list', () => {
    useGame.getState().addBlock('avanti');
    useGame.getState().insertBlockAt('accendi', null, 99);
    expect(programOf(useGame.getState()).map((block) => block.kind)).toEqual(['avanti', 'accendi']);
    useGame.getState().insertBlockAt('accendi', null, -5);
    expect(programOf(useGame.getState()).map((block) => block.kind)).toEqual(['accendi', 'avanti', 'accendi']);
  });

  it('inserts inside a container, at a chosen position', () => {
    useGame.getState().loadLevel(repeatIdx);
    useGame.getState().addBlock('repeat');
    const container = programOf(useGame.getState())[0];
    expect(container.children).toEqual([]);

    useGame.getState().insertBlockAt('avanti', container.id, 0);
    useGame.getState().insertBlockAt('accendi', container.id, 0);
    const updated = programOf(useGame.getState())[0];
    expect(updated.children?.map((block) => block.kind)).toEqual(['accendi', 'avanti']);
    // Root still contains only the container.
    expect(programOf(useGame.getState())).toHaveLength(1);
  });

  it('accepts a default condition for condition blocks and respects repetitions', () => {
    useGame.getState().loadLevel(repeatIdx);
    useGame.getState().insertBlockAt('repeat', null, 0);
    useGame.getState().insertBlockAt('accendi', programOf(useGame.getState())[0].id, 0);
    const root = programOf(useGame.getState())[0];
    expect(root.times).toBe(3);
    expect(root.children?.[0].kind).toBe('accendi');
  });

  it('refuses a tool that the sector does not offer', () => {
    useGame.getState().insertBlockAt('repeat', null, 0);
    expect(programOf(useGame.getState())).toEqual([]);
  });

  it('refuses a parent that is not a container or does not exist', () => {
    useGame.getState().loadLevel(repeatIdx);
    useGame.getState().addBlock('avanti');
    useGame.getState().addBlock('repeat');
    const [leaf, container] = programOf(useGame.getState());
    useGame.getState().insertBlockAt('accendi', leaf.id, 0);
    useGame.getState().insertBlockAt('accendi', 'missing-id', 0);
    const program = programOf(useGame.getState());
    expect(program.map((block) => block.kind)).toEqual(['avanti', 'repeat']);
    expect(program[1].children).toEqual([]);
    expect(container.children).toEqual([]);
  });

  it('allows only one procedure per sector and never nests it', () => {
    useGame.getState().loadLevel(defIdx);
    useGame.getState().addBlock('def');
    useGame.getState().addBlock('def');
    expect(programOf(useGame.getState())).toHaveLength(1);
    expect(useGame.getState().toast?.tone).toBe('warn');

    const defBlock = programOf(useGame.getState())[0];
    useGame.getState().insertBlockAt('def', defBlock.id, 0);
    expect(programOf(useGame.getState())).toHaveLength(1);
    expect(defBlock.children).toEqual([]);
  });

  it('clears a previous run when inserting', () => {
    useGame.getState().addBlock('avanti');
    runToEnd();
    useGame.getState().insertBlockAt('accendi', null, 0);
    const state = useGame.getState();
    expect(state.playback).toBe('idle');
    expect(state.frames).toEqual([]);
    expect(state.showCompletion).toBe(false);
  });
});

describe('per-block delete with undo', () => {
  const repeatIdx = LEVELS.findIndex((level) => level.tools.includes('repeat'));

  it('removes a block, keeps a snapshot and offers the undo action', () => {
    useGame.getState().addBlock('avanti');
    useGame.getState().addBlock('accendi');
    const target = programOf(useGame.getState())[1];

    useGame.getState().deleteBlock(target.id);
    let state = useGame.getState();
    expect(programOf(state).map((block) => block.kind)).toEqual(['avanti']);
    expect(state.lastDeleted?.levelId).toBe(LEVELS[0].id);
    expect(state.lastDeleted?.label).toBe('Accendi');
    expect(state.toast).toMatchObject({ tone: 'info', action: 'undo' });
    expect(state.toast?.text).toContain('Accendi');

    state.undoDelete();
    state = useGame.getState();
    expect(programOf(state)).toEqual([expect.objectContaining({ kind: 'avanti' }), target]);
    expect(state.lastDeleted).toBeNull();
    expect(state.toast?.text).toBe('Blocco ripristinato.');
  });

  it('restores a whole container with its children', () => {
    useGame.getState().loadLevel(repeatIdx);
    useGame.getState().addBlock('repeat');
    const container = programOf(useGame.getState())[0];
    useGame.getState().insertBlockAt('avanti', container.id, 0);
    useGame.getState().insertBlockAt('accendi', container.id, 1);
    const before = programOf(useGame.getState());

    useGame.getState().deleteBlock(container.id);
    expect(programOf(useGame.getState())).toEqual([]);
    expect(useGame.getState().lastDeleted?.label).toBe('Ripeti 3');

    useGame.getState().undoDelete();
    expect(programOf(useGame.getState())).toEqual(before);
    expect(programOf(useGame.getState())[0].children?.map((block) => block.kind)).toEqual(['avanti', 'accendi']);
  });

  it('undoes clearing the whole program', () => {
    useGame.getState().addBlock('avanti');
    useGame.getState().addBlock('accendi');
    const before = programOf(useGame.getState());

    useGame.getState().clearProgram();
    expect(programOf(useGame.getState())).toEqual([]);
    expect(useGame.getState().toast).toMatchObject({ action: 'undo' });
    expect(useGame.getState().lastDeleted?.label).toBe('programma');

    useGame.getState().undoDelete();
    expect(programOf(useGame.getState())).toEqual(before);
    expect(useGame.getState().toast?.text).toBe('Programma ripristinato.');
  });

  it('any later edit invalidates the undo snapshot', () => {
    useGame.getState().addBlock('avanti');
    useGame.getState().addBlock('accendi');
    const target = programOf(useGame.getState())[0];

    useGame.getState().deleteBlock(target.id);
    useGame.getState().addBlock('avanti');
    expect(useGame.getState().lastDeleted).toBeNull();
    const afterEdit = programOf(useGame.getState());

    useGame.getState().undoDelete();
    expect(programOf(useGame.getState())).toEqual(afterEdit);
  });

  it('loadLevel clears the undo snapshot so it cannot leak across sectors', () => {
    useGame.getState().addBlock('avanti');
    const target = programOf(useGame.getState())[0];
    useGame.getState().deleteBlock(target.id);

    useGame.getState().loadLevel(1);
    useGame.getState().undoDelete();
    expect(programOf(useGame.getState())).toEqual([]);
    expect(useGame.getState().lastDeleted).toBeNull();
  });

  it('clears the snapshot on loadLevel and resetRun keeps deletion undo out of runtime state', () => {
    useGame.getState().addBlock('avanti');
    const target = programOf(useGame.getState())[0];
    useGame.getState().deleteBlock(target.id);
    useGame.getState().loadLevel(0);
    expect(useGame.getState().lastDeleted).toBeNull();
  });
});

describe('guided tutorial state', () => {
  it('starts active and is persisted once finished or skipped', async () => {
    expect(useGame.getState().tutorialDone).toBe(false);
    useGame.getState().finishTutorial();
    expect(useGame.getState().tutorialDone).toBe(true);
    const saved = JSON.parse(memory.get(SAVE_KEY) ?? '{}');
    expect(saved.state.tutorialDone).toBe(true);

    await useGame.persist.rehydrate();
    expect(useGame.getState().tutorialDone).toBe(true);
  });

  it('remembers that the celebration was shown, separately from the guide', async () => {
    useGame.getState().finishTutorial();
    useGame.getState().markTutorialCelebrated();
    expect(useGame.getState().tutorialCelebrated).toBe(true);
    const saved = JSON.parse(memory.get(SAVE_KEY) ?? '{}');
    expect(saved.state.tutorialCelebrated).toBe(true);
    await useGame.persist.rehydrate();
    expect(useGame.getState().tutorialCelebrated).toBe(true);
  });

  it('restartTutorial clears the first sector, closes dialogs and reopens the guide', () => {
    useGame.getState().finishTutorial();
    useGame.getState().markTutorialCelebrated();
    useGame.getState().loadLevel(3);
    useGame.getState().addBlock('avanti');
    useGame.getState().openModal('help');

    useGame.getState().restartTutorial();
    const state = useGame.getState();
    expect(state.levelIndex).toBe(0);
    expect(state.tutorialDone).toBe(false);
    expect(state.tutorialCelebrated).toBe(false);
    expect(state.modal).toBeNull();
    expect(state.worldCard).toBeNull();
    expect(state.showCompletion).toBe(false);
    expect(state.programs[LEVELS[0].id]).toEqual([]);
    expect(programOf(state)).toEqual([]);
  });

  it('keeps progress of other sectors when restarting the tutorial', () => {
    const other = LEVELS[1].id;
    useGame.setState({ progress: { [other]: { stars: 2, bestBlocks: 7, completed: true } } });
    useGame.getState().restartTutorial();
    expect(useGame.getState().progress[other]).toEqual({ stars: 2, bestBlocks: 7, completed: true });
  });
});

describe('defensive loading of saved games', () => {
  it('drops malformed blocks and repairs ids, repetitions and conditions', async () => {
    const first = LEVELS[0].id;
    const second = LEVELS[1].id;
    memory.set(
      SAVE_KEY,
      JSON.stringify({
        version: 2,
        state: {
          levelIndex: 0,
          programs: {
            [first]: [
              { id: 'dup', kind: 'boh' },
              null,
              'avanti',
              { id: 'dup', kind: 'avanti' },
              { id: 'dup', kind: 'repeat', times: 9999, children: 'no' },
              { id: 'if1', kind: 'if', cond: 'inventata', children: [{ id: 'x', kind: 'accendi' }, { id: 'y', kind: 'gira_a_destra' }] },
              { id: 'w1', kind: 'while', cond: 'davanti_libero', times: 3, children: [{ id: 'c', kind: 'avanti', children: [{ id: 'n', kind: 'accendi' }] }] },
            ],
            [second]: 'rotto',
            'sconosciuto': [{ id: 'k', kind: 'avanti' }],
          },
          progress: {
            [first]: { stars: 99, bestBlocks: 'tanti', completed: 'si' },
            [second]: { stars: -3, bestBlocks: 4.6, completed: false },
            'sconosciuto': { stars: 3, bestBlocks: 1, completed: true },
          },
          seenWorlds: [1, 1, 99, 'x', 2],
          tutorialDone: 'si',
          tutorialCelebrated: 1,
        },
      }),
    );
    await useGame.persist.rehydrate();
    const state = useGame.getState();
    expect(Object.keys(state.programs)).toEqual([first]);

    const firstProgram = state.programs[first];
    expect(firstProgram.map((block) => block.kind)).toEqual(['avanti', 'repeat', 'if', 'while']);
    const ids = workspaceIds(firstProgram);
    expect(new Set(ids).size).toBe(ids.length);
    const [, repeat, cond, loop] = firstProgram;
    expect(repeat.children).toEqual([]);
    expect(repeat.times).toBe(10);
    expect(cond.cond).toBe('su_faro');
    expect(cond.children?.map((block) => block.kind)).toEqual(['accendi', 'gira_a_destra']);
    expect(cond.children?.[0].id).toBe('x');
    expect(cond.children?.[1].id).toBe('y');
    expect(loop.cond).toBe('davanti_libero');
    expect(loop.times).toBeUndefined();
    // A leaf never keeps children read from a tampered save.
    expect(loop.children?.[0].children).toBeUndefined();
    expect(state.programs[second]).toBeUndefined();

    expect(state.progress[first]).toEqual({ stars: 3, bestBlocks: null, completed: true });
    expect(state.progress[second]).toEqual({ stars: 0, bestBlocks: 5, completed: false });
    expect(state.progress['sconosciuto']).toBeUndefined();
    expect(state.seenWorlds).toEqual([1, 2]);
    expect(state.tutorialDone).toBe(true);
    expect(state.tutorialCelebrated).toBe(true);
  });

  it('survives JSON garbage without throwing', async () => {
    memory.set(SAVE_KEY, '{non-json');
    await expect(useGame.persist.rehydrate()).resolves.not.toThrow();
    expect(programOf(useGame.getState())).toEqual([]);
    expect(useGame.getState().tutorialDone).toBe(false);
  });
});

describe('language switching', () => {
  it('keeps programs, stars and progress but clears the last run when switching language', () => {
    useGame.setState({ levelIndex: 0 });
    useGame.setState({ programs: { [LEVELS[0].id]: solution(0) } });
    runToEnd();
    const before = useGame.getState();
    expect(before.playback).toBe('done');
    expect(before.frames.length).toBeGreaterThan(0);
    expect(before.progress[LEVELS[0].id]?.stars).toBeGreaterThan(0);
    const progressBefore = structuredClone(before.progress);

    useGame.getState().setLanguage('en');
    const after = useGame.getState();
    expect(after.settings.language).toBe('en');
    expect(after.programs[LEVELS[0].id]).toEqual(before.programs[LEVELS[0].id]);
    expect(after.progress).toEqual(progressBefore);
    expect(after.levelIndex).toBe(0);
    expect(after.playback).toBe('idle');
    expect(after.frames).toEqual([]);
    expect(after.frameIndex).toBe(0);
    expect(after.simulation).toBeNull();
    expect(after.showCompletion).toBe(false);
    expect(after.lastStars).toBe(0);
    expect(after.selectedBlockId).toBeNull();
    expect(after.hoveredBlockId).toBeNull();
    // Switching to the language already active is a no-op.
    useGame.getState().startRun();
    expect(useGame.getState().playback).not.toBe('idle');
    useGame.getState().setLanguage('en');
    expect(useGame.getState().playback).not.toBe('idle');
  });

  it('persists the chosen language and restores it instead of re-detecting', async () => {
    useGame.getState().setLanguage('en');
    const saved = JSON.parse(memory.get(SAVE_KEY) as string);
    expect(saved.state.settings.language).toBe('en');
    // Simulate a reload: the store starts in Italian, then rehydrates the saved payload.
    const raw = memory.get(SAVE_KEY) as string;
    useGame.setState({ settings: { ...DEFAULT_SETTINGS, language: 'it' } });
    memory.set(SAVE_KEY, raw);
    await useGame.persist.rehydrate();
    expect(useGame.getState().settings.language).toBe('en');
    expect(useGame.getState().settings.speed).toBe(DEFAULT_SETTINGS.speed);
  });

  it('defaults old saves without a language to Italian and ignores invalid values', async () => {
    memory.set(SAVE_KEY, JSON.stringify({ version: 1, state: { settings: { leftW: 400 } } }));
    await useGame.persist.rehydrate();
    expect(useGame.getState().settings.language).toBe('it');

    memory.set(SAVE_KEY, JSON.stringify({ version: 2, state: { settings: { language: 'fr' } } }));
    await useGame.persist.rehydrate();
    expect(useGame.getState().settings.language).toBe('it');

    memory.set(SAVE_KEY, JSON.stringify({ version: 2, state: { settings: { language: 'en' } } }));
    await useGame.persist.rehydrate();
    expect(useGame.getState().settings.language).toBe('en');
  });

  it('updates html lang, title and description when changing language', async () => {
    const { applyDocumentLanguage } = await import('./store');
    const meta = {
      attrs: {} as Record<string, string>,
      setAttribute(key: string, value: string) {
        this.attrs[key] = value;
      },
    };
    const fakeDocument = {
      documentElement: { lang: 'it' },
      title: '',
      querySelector: (selector: string) => (selector === 'meta[name="description"]' ? meta : null),
    };
    Object.defineProperty(globalThis, 'document', { configurable: true, value: fakeDocument });
    try {
      applyDocumentLanguage('en');
      expect(fakeDocument.documentElement.lang).toBe('en');
      expect(fakeDocument.title).toBe('LUMEN');
      const enDescription = meta.attrs.content;
      expect(enDescription).toBeTruthy();
      applyDocumentLanguage('it');
      expect(fakeDocument.documentElement.lang).toBe('it');
      expect(fakeDocument.title).toBe('LUMEN');
      expect(meta.attrs.content).toBeTruthy();
      expect(meta.attrs.content).not.toBe(enDescription);
    } finally {
      delete (globalThis as { document?: unknown }).document;
    }
  });
});
