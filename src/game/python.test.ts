import { describe, expect, it } from 'vitest';
import { tree } from './blocks';
import { generatePython, tokenizePython } from './python';

describe('generatore Python', () => {
  it('traduce azioni e contenitori con indentazione a 4 spazi', () => {
    const program = [
      tree('repeat', { times: 3 }, [
        tree('avanti'),
        tree('if', { cond: 'su_faro' }, [tree('accendi')]),
      ]),
      tree('gira_a_destra'),
      tree('avanti'),
    ];
    const py = generatePython(program);
    expect(py.source).toBe(
      [
        'for _ in range(3):',
        '    avanti()',
        '    if su_faro():',
        '        accendi()',
        'gira_a_destra()',
        'avanti()',
      ].join('\n'),
    );
    expect(py.lines).toHaveLength(6);
    // repeat header = line 1, if header = line 3, accendi = line 4, last action = line 6.
    expect(py.lineOfBlock[program[0].id]).toBe(1);
    expect(py.lineOfBlock[program[0].children![1].id]).toBe(3);
    expect(py.lineOfBlock[program[0].children![1].children![0].id]).toBe(4);
    expect(py.lineOfBlock[program[2].id]).toBe(6);
    expect(py.blockSpan[program[0].id]).toEqual({ start: 1, end: 4 });
  });

  it('usa pass per i contenitori vuoti', () => {
    const repeat = tree('repeat', { times: 2 });
    const def = tree('def');
    const py = generatePython([def, repeat]);
    expect(py.source).toBe(
      ['def passo():', '    pass', '', 'for _ in range(2):', '    pass'].join('\n'),
    );
    expect(py.lines[1]).toMatchObject({ text: 'pass', indent: 1, synthetic: true, blockId: def.id, n: 2 });
    expect(py.lines[2]).toMatchObject({ blank: true, text: '', blockId: null });
    expect(py.lineOfBlock[repeat.id]).toBe(4);
  });

  it('non aggiunge una riga vuota finale dopo una def in fondo al programma', () => {
    const py = generatePython([tree('call'), tree('def', {}, [tree('avanti')])]);
    expect(py.source).toBe(['passo()', 'def passo():', '    avanti()'].join('\n'));
  });

  it('gestisce not, while, range e chiamate', () => {
    const program = [
      tree('def', {}, [tree('while', { cond: 'not_su_faro' }, [tree('avanti')]), tree('accendi')]),
      tree('call'),
      tree('gira_a_sinistra'),
      tree('repeat', { times: 4 }, [tree('call')]),
    ];
    const py = generatePython(program);
    expect(py.source).toBe(
      [
        'def passo():',
        '    while not su_faro():',
        '        avanti()',
        '    accendi()',
        '',
        'passo()',
        'gira_a_sinistra()',
        'for _ in range(4):',
        '    passo()',
      ].join('\n'),
    );
    expect(py.lineOfBlock[program[2].id]).toBe(7);
  });

  it('programma vuoto produce codice vuoto', () => {
    const py = generatePython([]);
    expect(py.lines).toEqual([]);
    expect(py.source).toBe('');
  });

  it('tokenizer colora keyword, sensori, azioni, numeri e procedure', () => {
    const tokens = tokenizePython('while not su_faro():');
    expect(tokens.filter((t) => t.cls !== 'ws')).toEqual([
      { text: 'while', cls: 'kw' },
      { text: 'not', cls: 'kw' },
      { text: 'su_faro', cls: 'fn' },
      { text: '(', cls: 'pun' },
      { text: ')', cls: 'pun' },
      { text: ':', cls: 'pun' },
    ]);
    expect(tokenizePython('for _ in range(4):').map((t) => t.cls)).toContain('bi');
    expect(tokenizePython('accendi()')[0]).toEqual({ text: 'accendi', cls: 'act' });
    expect(tokenizePython('passo()')[0]).toEqual({ text: 'passo', cls: 'proc' });
  });
});
