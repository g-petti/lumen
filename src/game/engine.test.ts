import { describe, expect, it } from 'vitest';
import { countBlocks, tree } from './blocks';
import { MAX_OPS, initialState, litCount, simulate, starsFor } from './engine';
import { getLevel, indexOfLevel } from './levels';
import type { Level, Program } from './types';

const byId = (id: string): Level => getLevel(indexOfLevel(id));

describe('motore di gioco', () => {
  it('simula la soluzione del settore 1 e produce una traccia con highlight', () => {
    const lvl = byId('s01-primo-contatto');
    const program: Program = [tree('avanti', { id: 'a' }), tree('accendi', { id: 'b' }), tree('avanti', { id: 'c' }), tree('accendi', { id: 'd' })];
    const sim = simulate(lvl, program);
    expect(sim.outcome).toBe('success');
    expect(sim.totalSteps).toBe(4);
    expect(sim.success).toBe(true);
    // start + 4 actions + success
    expect(sim.frames).toHaveLength(6);
    expect(sim.frames[0].kind).toBe('start');
    expect(sim.frames[1]).toMatchObject({ kind: 'move', blockId: 'a', line: 1, step: 1, probe: { x: 1, y: 0 } });
    expect(sim.frames[2]).toMatchObject({ kind: 'light', blockId: 'b', line: 2, step: 2, lit: [true, false] });
    expect(sim.frames.at(-1)?.kind).toBe('success');
  });

  it('segnala un errore se la sonda esce dalla piattaforma', () => {
    const lvl = byId('s01-primo-contatto');
    const sim = simulate(lvl, [tree('gira_a_destra'), tree('avanti')]);
    expect(sim.outcome).toBe('error');
    expect(sim.frames.at(-1)?.kind).toBe('error');
    expect(sim.frames.at(-1)?.message).toMatch(/bordo della piattaforma/);
    // start + turn + error
    expect(sim.frames).toHaveLength(3);
    expect(sim.totalSteps).toBe(1);
  });

  it('considera incompleta una missione senza tutti i fari accesi', () => {
    const sim = simulate(byId('s01-primo-contatto'), [tree('avanti')]);
    expect(sim.outcome).toBe('incomplete');
    expect(sim.frames.at(-1)?.message).toMatch(/mancano 2 fari/);
    expect(sim.success).toBe(false);
  });

  it('accendi() dove non c’è un faro è un errore e ferma il programma', () => {
    const lvl = byId('s01-primo-contatto');
    const sim = simulate(lvl, [tree('accendi'), tree('avanti'), tree('accendi'), tree('avanti'), tree('accendi')]);
    expect(sim.outcome).toBe('error');
    expect(sim.success).toBe(false);
    const last = sim.frames.at(-1);
    expect(last?.kind).toBe('error');
    expect(last?.tone).toBe('error');
    expect(last?.errorCode).toBe('no_beacon');
    expect(last?.message).toMatch(/nessun faro sotto la sonda/);
    // The run stops on the very first block: nothing was lit and no step was counted.
    expect(sim.frames).toHaveLength(2);
    expect(sim.totalSteps).toBe(0);
    expect(last?.lit).toEqual([false, false]);
  });

  it('accendi() su un faro già acceso resta innocuo', () => {
    const lvl = byId('s01-primo-contatto');
    const sim = simulate(lvl, [tree('avanti'), tree('accendi'), tree('accendi'), tree('avanti'), tree('accendi')]);
    expect(sim.outcome).toBe('success');
    expect(sim.frames[3].message).toMatch(/già acceso/);
    expect(sim.frames[3].tone).toBe('info');
  });

  it('il blocco Ripeti esegue il corpo il numero di volte richiesto', () => {
    const lvl = byId('s03-pioggia-di-meteore');
    const sim = simulate(lvl, byId('s03-pioggia-di-meteore').solution);
    expect(sim.outcome).toBe('success');
    // repeat 2 × (avanti, accendi, avanti) = 6 actions
    expect(sim.totalSteps).toBe(6);
    expect(sim.frames.filter((frame) => frame.kind === 'light')).toHaveLength(2);
    expect(lvl.par).toBe(4);
  });

  it('if valuta su_faro() e salta il corpo quando è falso', () => {
    const lvl = byId('s05-fari-a-sorpresa');
    const sim = simulate(lvl, [
      tree('avanti', { id: 'm1' }),
      tree('if', { id: 'i1', cond: 'su_faro' }, [tree('accendi', { id: 'l1' })]),
      tree('avanti', { id: 'm2' }),
      tree('if', { id: 'i2', cond: 'su_faro' }, [tree('accendi')]),
    ]);
    const checks = sim.frames.filter((frame) => frame.kind === 'check');
    expect(checks[0]).toMatchObject({ blockId: 'i1', message: 'su_faro() → vero', line: 2 });
    expect(checks[1]).toMatchObject({ blockId: 'i2', message: 'su_faro() → falso', line: 5 });
    expect(sim.outcome).toBe('incomplete');
    expect(litCount(sim.frames.at(-1)!.lit)).toBe(1);
  });

  it('while not su_faro() si ferma sul faro e riprende dopo la svolta', () => {
    const lvl = byId('s07-fermati-al-faro');
    const sim = simulate(lvl, lvl.solution);
    expect(sim.outcome).toBe('success');
    expect(sim.totalSteps).toBe(7); // 2 moves + light + turn + 2 moves + light
    expect(sim.frames.at(-1)?.probe).toMatchObject({ x: 2, y: 2, dir: 'S' });
    const checks = sim.frames.filter((frame) => frame.kind === 'check');
    expect(checks[0].message).toBe('not su_faro() → vero');
    // 4 checks for segment 1 (true,true,false) + 3 for segment 2 (true,true,false).
    expect(checks).toHaveLength(6);
    expect(checks.map((frame) => frame.message.split(' → ')[1])).toEqual(['vero', 'vero', 'falso', 'vero', 'vero', 'falso']);
  });

  it('while davanti_libero() si ferma sul bordo', () => {
    const lvl = byId('s06-bordo-instabile');
    const sim = simulate(lvl, lvl.solution);
    expect(sim.outcome).toBe('success');
    expect(sim.frames.at(-1)?.probe).toMatchObject({ x: 5, y: 0, dir: 'E' });
    // 5 moves + 3 lights = 8
    expect(sim.totalSteps).toBe(8);
    expect(sim.frames.filter((frame) => frame.kind === 'check').length).toBeGreaterThan(5);
  });

  it('procedure: passo() non definita prima di def produce un errore', () => {
    const lvl = byId('s08-modulo-orbitale');
    const sim = simulate(lvl, [tree('call'), tree('def', {}, [tree('accendi')])]);
    expect(sim.outcome).toBe('error');
    expect(sim.frames.at(-1)?.message).toMatch(/non è ancora definita/);
  });

  it('procedure: una definizione può essere chiamata più volte', () => {
    const lvl = byId('s08-modulo-orbitale');
    const sim = simulate(lvl, lvl.solution);
    expect(sim.outcome).toBe('success');
    expect(sim.totalSteps).toBe(12);
    expect(sim.frames.filter((frame) => frame.kind === 'call')).toHaveLength(4);
    const calls = sim.frames.filter((frame) => frame.kind === 'call');
    // The call frames point at the top-level call blocks, not at the body.
    expect(new Set(calls.map((frame) => frame.line)).size).toBe(4);
  });

  it('procedure con sensori: rastrello orbitale', () => {
    const lvl = byId('s09-rastrello-orbitale');
    const sim = simulate(lvl, lvl.solution);
    expect(sim.outcome).toBe('success');
    expect(sim.totalSteps).toBe(10); // 3+2 lights in corridor 1, 3+1 in corridor 2, 1 turn
    expect(sim.frames.at(-1)?.probe).toMatchObject({ x: 3, y: 3, dir: 'S' });
  });

  it('procedure dentro un ciclo: giostra di luce', () => {
    const sim = simulate(byId('s10-giostra-di-luce'), byId('s10-giostra-di-luce').solution);
    expect(sim.outcome).toBe('success');
    expect(sim.totalSteps).toBe(21);
    expect(litCount(sim.frames.at(-1)!.lit)).toBe(8);
  });

  it('cicli annidati: spirale e anello finale', () => {
    const spiral = simulate(byId('s11-spirale'), byId('s11-spirale').solution);
    expect(spiral.outcome).toBe('success');
    expect(spiral.totalSteps).toBe(21); // 13 moves + 4 lights + 4 turns
    expect(spiral.frames.at(-1)?.probe).toMatchObject({ x: 1, y: 0, dir: 'E' });

    const ring = simulate(byId('s12-anello-finale'), byId('s12-anello-finale').solution);
    expect(ring.outcome).toBe('success');
    expect(ring.totalSteps).toBe(17); // 8 moves + 5 lights + 4 turns
    expect(litCount(ring.frames.at(-1)!.lit)).toBe(5);
  });

  it('un ciclo infinito viene interrotto senza bloccare il gioco', () => {
    const lvl = byId('s04-anello-di-luce');
    const program: Program = [tree('while', { cond: 'su_faro' }, [])];
    // At start there is an unlit beacon under the probe => condition stays true forever.
    const sim = simulate(lvl, program);
    expect(sim.outcome).toBe('error');
    expect(sim.frames.at(-1)?.message).toMatch(/troppi passi/i);
    expect(sim.frames.length).toBeLessThanOrEqual(MAX_OPS + 3);
  });

  it('un while con corpo vuoto ma condizione falsa termina subito', () => {
    const lvl = byId('s06-bordo-instabile');
    // Start has no beacon, so su_faro() is false and the while body never runs.
    const sim = simulate(lvl, [tree('while', { cond: 'su_faro' }, []), tree('avanti')]);
    expect(sim.outcome).toBe('incomplete');
    expect(sim.totalSteps).toBe(1);
  });

  it('ricorsione infinita: passo() che chiama passo() viene fermata', () => {
    const rec = tree('def', {}, [tree('call')]);
    const sim = simulate(byId('s08-modulo-orbitale'), [rec, tree('call')]);
    expect(sim.outcome).toBe('error');
    expect(sim.frames.at(-1)?.message).toMatch(/richiami annidati/);
  });

  it('starsFor rispetta le soglie par / par2', () => {
    const lvl = getLevel(0);
    const four: Program = [tree('avanti'), tree('accendi'), tree('avanti'), tree('accendi')];
    expect(countBlocks(four)).toBe(4);
    expect(starsFor(lvl, four)).toBe(3);
    const six: Program = [...four, tree('avanti'), tree('gira_a_destra')];
    expect(starsFor(lvl, six)).toBe(2);
    const seven: Program = [...six, tree('avanti')];
    expect(starsFor(lvl, seven)).toBe(1);
  });

  it('initialState parte con tutti i fari spenti', () => {
    const state = initialState(byId('s04-anello-di-luce'));
    expect(state.lit).toEqual([false, false, false, false]);
    expect(state.probe).toEqual({ x: 0, y: 0, dir: 'E' });
  });
});
