import { describe, expect, it } from 'vitest';
import { tree } from './blocks';
import { simulate } from './engine';
import { diagnoseRun } from './hints';
import { getLevel, indexOfLevel } from './levels';
import type { BlockNode, Level, Program } from './types';

const byId = (id: string): Level => getLevel(indexOfLevel(id));

const customLevel = (): Level => ({
  ...byId('s01-primo-contatto'),
  id: 'custom-prova',
  tiles: [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ],
  start: { x: 0, y: 0, dir: 'E' },
  beacons: [
    [1, 0],
    [2, 1],
  ],
});

describe('suggerimenti dopo un’esecuzione senza successo', () => {
  it('non produce suggerimenti quando la missione è compiuta', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [
      tree('avanti', { id: 'a' }),
      tree('accendi', { id: 'b' }),
      tree('avanti', { id: 'c' }),
      tree('accendi', { id: 'd' }),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis).toBeNull();
  });

  it('non considera errore riaccendere un faro già acceso', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [
      tree('avanti', { id: 'a' }),
      tree('accendi', { id: 'b' }),
      tree('accendi', { id: 'c' }),
      tree('avanti', { id: 'd' }),
      tree('accendi', { id: 'e' }),
    ];
    expect(diagnoseRun(level, program, simulate(level, program))).toBeNull();
  });

  it('indica il blocco e la direzione quando la sonda esce dalla piattaforma', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [
      tree('avanti', { id: 'a' }),
      tree('avanti', { id: 'b' }),
      tree('avanti', { id: 'c' }),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.summary).toContain('bordo della piattaforma');
    expect(diagnosis?.hint).toContain('fuori dalla piattaforma');
    expect(diagnosis?.hint).toContain('da (2,0) verso est');
    expect(diagnosis?.hint).toContain('Avanti');
    expect(diagnosis?.hint).toContain('riga');
  });

  it('tratta come errore Accendi dove non c’è un faro e spiega dove si trova la sonda', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [
      tree('accendi', { id: 'a' }),
      tree('avanti', { id: 'b' }),
      tree('accendi', { id: 'c' }),
      tree('avanti', { id: 'd' }),
      tree('accendi', { id: 'e' }),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.summary).toContain('nessun faro sotto la sonda');
    expect(diagnosis?.hint).toContain('Il blocco Accendi (riga 1)');
    expect(diagnosis?.hint).toContain('in (0,0) verso est');
    expect(diagnosis?.hint).toContain('non c’è nessun faro');
    expect(diagnosis?.hint).toContain('toglilo');
  });

  it('dentro un ciclo consiglia di proteggere Accendi con Se su_faro', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [
      tree('repeat', { id: 'r', times: 2 }, [tree('accendi', { id: 'a' })]),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.hint).toContain('Se su_faro');
  });

  it('spiega che senza Accendi i fari restano spenti', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [tree('avanti', { id: 'a' }), tree('avanti', { id: 'b' })];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('incomplete');
    expect(diagnosis?.summary).toContain('Obiettivo non raggiunto');
    expect(diagnosis?.summary).toContain('mancano 2 fari');
    expect(diagnosis?.hint).toContain('non c’è nessun blocco Accendi');
  });

  it('segnala il faro attraversato senza accenderlo', () => {
    const level = byId('s01-primo-contatto');
    const program: Program = [
      tree('avanti', { id: 'a' }),
      tree('avanti', { id: 'b' }),
      tree('accendi', { id: 'c' }),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('incomplete');
    expect(diagnosis?.hint).toContain('passa sul faro spento (1,0) senza accenderlo');
  });

  it('suggerisce Accendi alla fine quando la sonda finisce su un faro spento', () => {
    const level = byId('s01-primo-contatto');
    const custom: Level = {
      ...level,
      beacons: [
        [0, 0],
        [2, 0],
      ],
    };
    const program: Program = [
      tree('accendi', { id: 'a' }),
      tree('avanti', { id: 'b' }),
      tree('avanti', { id: 'c' }),
    ];
    const diagnosis = diagnoseRun(custom, program, simulate(custom, program));
    expect(diagnosis?.reason).toBe('incomplete');
    expect(diagnosis?.summary).toContain('manca 1 faro');
    expect(diagnosis?.summary).toContain('1 su 2 accesi');
    expect(diagnosis?.hint).toContain('finisce sul faro spento (2,0)');
    expect(diagnosis?.hint).toContain('Accendi alla fine');
  });

  it('ricorda che la Procedura va prima della chiamata', () => {
    const level = byId('s08-modulo-orbitale');
    const program: Program = [tree('call', { id: 'c' })];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.summary).toContain('passo() non è ancora definita');
    expect(diagnosis?.hint).toContain('sposta il blocco Procedura sopra la chiamata');
  });

  it('spiega la ricorsione infinita di passo()', () => {
    const level = byId('s08-modulo-orbitale');
    const program: Program = [
      tree('def', { id: 'd' }, [tree('call', { id: 'c1' })]),
      tree('call', { id: 'c2' }),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.summary).toContain('troppi richiami annidati');
    expect(diagnosis?.hint).toContain('richiama se stessa');
    expect(diagnosis?.hint).toContain('diventi falso');
  });

  it('spiega il ciclo Finché che non termina', () => {
    const level = byId('s06-bordo-instabile');
    const loop: BlockNode = tree('while', { id: 'w', cond: 'davanti_libero' }, []);
    const program: Program = [loop];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.summary).toContain('non termina');
    expect(diagnosis?.hint).toContain('Finché continua a ripetersi');
  });

  it('spiega il programma che supera il numero massimo di passi', () => {
    const level = byId('s06-bordo-instabile');
    const turn = tree('gira_a_destra', {});
    const program: Program = [
      tree('repeat', { times: 10 }, [tree('repeat', { times: 10 }, [tree('repeat', { times: 10 }, [turn])])]),
    ];
    const diagnosis = diagnoseRun(level, program, simulate(level, program));
    expect(diagnosis?.reason).toBe('error');
    expect(diagnosis?.summary).toContain('troppi passi');
    expect(diagnosis?.hint).toContain('400 passi');
    expect(diagnosis?.hint).toContain('Ripeti');
  });

  it('funziona anche su un settore personalizzato con fari e piattaforma diversi', () => {
    const custom = customLevel();

    const outOfBounds: Program = [
      tree('avanti', { id: 'a' }),
      tree('avanti', { id: 'b' }),
      tree('avanti', { id: 'c' }),
    ];
    const error = diagnoseRun(custom, outOfBounds, simulate(custom, outOfBounds));
    expect(error?.reason).toBe('error');
    expect(error?.hint).toContain('da (2,0) verso est');
    expect(error?.hint).toContain('riga 3');

    const wrongPlace: Program = [tree('accendi', { id: 'a' }), tree('avanti', { id: 'b' })];
    const misplaced = diagnoseRun(custom, wrongPlace, simulate(custom, wrongPlace));
    expect(misplaced?.reason).toBe('error');
    expect(misplaced?.hint).toContain('in (0,0) verso est');

    const wrongTurn: Program = [
      tree('avanti', { id: 'a' }),
      tree('accendi', { id: 'b' }),
      tree('avanti', { id: 'c' }),
    ];
    const missed = diagnoseRun(custom, wrongTurn, simulate(custom, wrongTurn));
    expect(missed?.reason).toBe('incomplete');
    expect(missed?.summary).toContain('manca 1 faro');
    expect(missed?.hint).toContain('a 1 casella');
    expect(missed?.hint).toContain('guarda verso est');
  });
});
