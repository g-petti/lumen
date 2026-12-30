import { describe, expect, it } from 'vitest';
import {
  COND_LABEL,
  TOOL_LABEL,
  TOOL_TITLE,
  blockShortLabel,
  cloneProgram,
  condContextsFor,
  condForSelection,
  condIdFor,
  condOutcomesFor,
  condParts,
  conditionDotLabel,
  containsBlock,
  countBlocks,
  createBlock,
  findBlock,
  insertBlock,
  isSameSlot,
  isTargetInside,
  moveBlock,
  removeBlock,
  shiftBlock,
  tree,
  updateBlock,
} from './blocks';

function sample() {
  const avanti = tree('avanti', { id: 'a' });
  const accendi = tree('accendi', { id: 'b' });
  const gira = tree('gira_a_destra', { id: 'c' });
  const repeat = tree('repeat', { id: 'r', times: 3 }, [avanti, accendi]);
  const fine = tree('avanti', { id: 'd' });
  return { program: [repeat, gira, fine], repeat, avanti, accendi, gira, fine };
}

describe('albero dei blocchi', () => {
  it('conta e trova blocchi anche annidati', () => {
    const { program, avanti, accendi } = sample();
    expect(countBlocks(program)).toBe(5);
    expect(findBlock(program, 'a')?.parentId).toBe('r');
    expect(findBlock(program, 'a')?.block).toBe(avanti);
    expect(findBlock(program, 'b')?.block).toBe(accendi);
    expect(findBlock(program, 'nope')).toBeNull();
    expect(containsBlock(program[0], 'a')).toBe(true);
    expect(containsBlock(program[0], 'd')).toBe(false);
  });

  it('createBlock inizializza contenitori vuoti e parametri di default', () => {
    const r = createBlock('repeat');
    expect(r).toMatchObject({ kind: 'repeat', times: 3, children: [] });
    const w = createBlock('while');
    expect(w).toMatchObject({ kind: 'while', cond: 'su_faro', children: [] });
    const a = createBlock('avanti');
    expect(a.children).toBeUndefined();
    expect(createBlock('accendi').id).not.toBe(a.id);
  });

  it('cloneProgram con freshIds genera nuovi id e non condivide riferimenti', () => {
    const { program } = sample();
    const copy = cloneProgram(program, true);
    expect(copy).not.toBe(program);
    expect(copy[0].id).not.toBe(program[0].id);
    expect(copy[0].children![0].id).not.toBe(program[0].children![0].id);
    expect(copy[0].children![0].id).not.toBe(copy[0].children![1].id);
    expect(cloneProgram(program)[0].children![0].id).toBe('a');
  });

  it('insertBlock aggiunge in coda, in testa o dentro un contenitore', () => {
    const { program } = sample();
    const nuovo = tree('accendi', { id: 'n' });
    const inRoot = insertBlock(program, nuovo, null, 99);
    expect(inRoot.map((b) => b.id)).toEqual(['r', 'c', 'd', 'n']);
    const inCoda = insertBlock(program, nuovo, null, 0);
    expect(inCoda.map((b) => b.id)).toEqual(['n', 'r', 'c', 'd']);
    const inside = insertBlock(program, nuovo, 'r', 1);
    expect(inside[0].children!.map((b) => b.id)).toEqual(['a', 'n', 'b']);
    // Original program is not mutated.
    expect(program[0].children!.map((b) => b.id)).toEqual(['a', 'b']);
    // Inserting into a non-container is ignored.
    const noop = insertBlock(program, nuovo, 'a', 0);
    expect(countBlocks(noop)).toBe(5);
  });

  it('removeBlock elimina e restituisce il blocco con il suo sottoalbero', () => {
    const { program } = sample();
    const { program: next, removed } = removeBlock(program, 'a');
    expect(removed?.id).toBe('a');
    expect(next[0].children!.map((b) => b.id)).toEqual(['b']);
    expect(next[1].id).toBe('c');
    expect(program[0].children).toHaveLength(2);
    expect(removeBlock(program, 'zzz').removed).toBeNull();
  });

  it('moveBlock riordina nella stessa lista (su e giù)', () => {
    const { program } = sample();
    // Root [r, c, d]: move d to slot 0 => [d, r, c]
    const top = moveBlock(program, 'd', null, 0)!;
    expect(top.map((b) => b.id)).toEqual(['d', 'r', 'c']);
    // Move d to slot 3 (end) => stays [r, c, d] (no-op position)
    const bottom = moveBlock(program, 'd', null, 3)!;
    expect(bottom.map((b) => b.id)).toEqual(['r', 'c', 'd']);
    // Within repeat [a, b]: menu "sposta giù" su a => [b, a]
    expect(shiftBlock(program, 'a', 1)![0].children!.map((b) => b.id)).toEqual(['b', 'a']);
    expect(shiftBlock(program, 'a', -1)).toBeNull();
    expect(shiftBlock(program, 'b', 1)).toBeNull();
  });

  it('moveBlock sposta dentro e fuori dai contenitori', () => {
    const { program } = sample();
    // Move root 'c' into repeat at the end.
    const inside = moveBlock(program, 'c', 'r', 2)!;
    expect(inside.map((b) => b.id)).toEqual(['r', 'd']);
    expect(inside[0].children!.map((b) => b.id)).toEqual(['a', 'b', 'c']);
    // Move nested 'a' to root end.
    const outside = moveBlock(program, 'a', null, 3)!;
    expect(outside.map((b) => b.id)).toEqual(['r', 'c', 'd', 'a']);
    expect(outside[0].children!.map((b) => b.id)).toEqual(['b']);
  });

  it('moveBlock rifiuta di spostare un contenitore dentro se stesso', () => {
    const { program } = sample();
    expect(isTargetInside(program, 'r', 'r')).toBe(true);
    expect(isTargetInside(program, 'r', 'a')).toBe(true);
    expect(isTargetInside(program, 'r', null)).toBe(false);
    expect(moveBlock(program, 'r', 'r', 0)).toBeNull();
    expect(moveBlock(program, 'r', 'a', 0)).toBeNull();
    expect(moveBlock(program, 'a', 'a', 0)).toBeNull();
  });

  it('moveBlock non permette di annidare una procedura dentro un contenitore', () => {
    const def = tree('def', { id: 'def' }, [tree('avanti', { id: 'x' })]);
    const repeat = tree('repeat', { id: 'r', times: 2 }, []);
    const program = [repeat, def];
    expect(moveBlock(program, 'def', 'r', 0)).toBeNull();
    expect(moveBlock(program, 'def', null, 0)!.map((b) => b.id)).toEqual(['def', 'r']);
  });

  it('isSameSlot riconosce i rilasci che non cambiano nulla', () => {
    const { program } = sample();
    expect(isSameSlot(program, 'c', null, 1)).toBe(true);
    expect(isSameSlot(program, 'c', null, 2)).toBe(true);
    expect(isSameSlot(program, 'c', null, 0)).toBe(false);
    expect(isSameSlot(program, 'a', 'r', 0)).toBe(true);
    expect(isSameSlot(program, 'a', 'r', 1)).toBe(true);
    expect(isSameSlot(program, 'a', null, 0)).toBe(false);
  });

  it('updateBlock aggiorna volte e condizione senza mutare l’originale', () => {
    const { program } = sample();
    const updated = updateBlock(program, 'r', { times: 9 });
    expect(updated[0].times).toBe(9);
    expect(program[0].times).toBe(3);
    const w = tree('while', { id: 'w', cond: 'su_faro' }, []);
    const changed = updateBlock([w], 'w', { cond: 'not_su_faro' });
    expect(changed[0].cond).toBe('not_su_faro');
    expect(updateBlock([w], 'w', { times: 0 })[0].times).toBe(1);
    expect(updateBlock([w], 'w', { times: 99 })[0].times).toBe(10);
  });
});

describe('etichette dei blocchi e capsula condizione', () => {
  it('usa le nuove etichette senza simboli ripetuti', () => {
    expect(TOOL_LABEL.gira_a_destra).toBe('Gira a destra');
    expect(TOOL_LABEL.gira_a_sinistra).toBe('Gira a sinistra');
    expect(TOOL_LABEL.while).toBe('Finché');
    expect(TOOL_TITLE.gira_a_destra).not.toMatch(/[↻↺]/);
    expect(TOOL_TITLE.gira_a_sinistra).not.toMatch(/[↻↺]/);
    expect(blockShortLabel(tree('while', { cond: 'not_su_faro' }))).toBe('Finché il faro non c’è');
    expect(blockShortLabel(tree('if', { cond: 'davanti_libero' }))).toBe('Se davanti libero');
  });

  it('scompone e ricompone le condizioni in due parole brevi', () => {
    expect(condParts('su_faro')).toEqual({ context: 'faro', outcome: 'presente' });
    expect(condParts('not_su_faro')).toEqual({ context: 'faro', outcome: 'assente' });
    expect(condParts('davanti_libero')).toEqual({ context: 'davanti', outcome: 'libero' });
    expect(condParts('not_davanti_libero')).toEqual({ context: 'davanti', outcome: 'bloccato' });
    expect(condIdFor('faro', 'presente')).toBe('su_faro');
    expect(condIdFor('faro', 'assente')).toBe('not_su_faro');
    expect(condIdFor('davanti', 'libero')).toBe('davanti_libero');
    expect(condIdFor('davanti', 'bloccato')).toBe('not_davanti_libero');
    expect(condIdFor('faro', 'libero')).toBeNull();
    expect(COND_LABEL.su_faro).toBe('il faro c’è');
    expect(COND_LABEL.not_davanti_libero).toBe('davanti bloccato');
    expect(conditionDotLabel('not_su_faro')).toBe('il faro · non c’è');
  });

  it('offre solo i pezzi ammessi dal settore, tenendo valida la condizione corrente', () => {
    expect(condContextsFor(['su_faro'], 'su_faro')).toEqual(['faro']);
    expect(condOutcomesFor(['su_faro'], 'faro')).toEqual(['presente']);
    expect(condContextsFor(['davanti_libero', 'su_faro'], 'davanti_libero')).toEqual(['davanti', 'faro']);
    expect(condOutcomesFor(['davanti_libero', 'su_faro'], 'davanti')).toEqual(['libero']);
    expect(condOutcomesFor(['davanti_libero', 'su_faro'], 'faro')).toEqual(['presente']);
    // Full set (s11/s12/s19): both parts become menus.
    const all = ['su_faro', 'not_su_faro', 'davanti_libero', 'not_davanti_libero'] as const;
    expect(condOutcomesFor(all, 'faro')).toEqual(['presente', 'assente']);
    expect(condOutcomesFor(all, 'davanti')).toEqual(['libero', 'bloccato']);
    // A stale condition from an old save stays selectable instead of disappearing.
    expect(condContextsFor(['su_faro'], 'davanti_libero')).toEqual(['davanti', 'faro']);
    expect(condOutcomesFor(['su_faro'], 'davanti', 'davanti_libero')).toEqual(['libero']);
    // Empty level condition list still falls back to the current condition.
    expect(condContextsFor([], 'not_su_faro')).toEqual(['faro']);
    expect(condOutcomesFor([], 'faro', 'not_su_faro')).toEqual(['assente']);
  });

  it('cambiando il primo pezzo conserva il secondo solo se resta valido', () => {
    const all = ['su_faro', 'not_su_faro', 'davanti_libero', 'not_davanti_libero'] as const;
    expect(condForSelection(all, 'faro', 'assente', 'not_su_faro')).toBe('not_su_faro');
    expect(condForSelection(all, 'faro', 'libero', 'davanti_libero')).toBe('su_faro');
    expect(condForSelection(all, 'davanti', 'presente', 'su_faro')).toBe('davanti_libero');
    expect(condForSelection(['davanti_libero', 'su_faro'], 'faro', 'libero', 'davanti_libero')).toBe('su_faro');
  });
});
