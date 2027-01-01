import { describe, expect, it } from 'vitest';
import { edgeScrollVelocity } from './scroll';

describe('auto-scroll ai bordi', () => {
  it('non scorre nella zona centrale né fuori dall’area', () => {
    expect(edgeScrollVelocity(300, 0, 600)).toBe(0);
    expect(edgeScrollVelocity(-50, 0, 600)).toBe(0);
    expect(edgeScrollVelocity(650, 0, 600)).toBe(0);
  });

  it('scorre verso l’alto vicino al bordo superiore e verso il basso vicino a quello inferiore', () => {
    expect(edgeScrollVelocity(10, 0, 600, { edge: 60, max: 12 })).toBeLessThan(0);
    expect(edgeScrollVelocity(590, 0, 600, { edge: 60, max: 12 })).toBeGreaterThan(0);
  });

  it('accelera avvicinandosi al bordo e si ferma al limite della zona', () => {
    const almost = Math.abs(edgeScrollVelocity(2, 0, 600, { edge: 60, max: 12 }));
    const midZone = Math.abs(edgeScrollVelocity(30, 0, 600, { edge: 60, max: 12 }));
    const atEdgeOfZone = edgeScrollVelocity(60, 0, 600, { edge: 60, max: 12 });
    expect(almost).toBeGreaterThan(midZone);
    expect(midZone).toBeGreaterThan(0);
    expect(atEdgeOfZone).toBe(0);
    expect(almost).toBeLessThanOrEqual(12);
  });

  it('limita la zona di attivazione nelle aree molto basse', () => {
    // Con un’area di 80px la zona non può superare metà altezza: il centro resta neutro.
    expect(edgeScrollVelocity(40, 0, 80, { edge: 64 })).toBe(0);
    expect(edgeScrollVelocity(39, 0, 80, { edge: 64 })).toBeLessThan(0);
    expect(edgeScrollVelocity(41, 0, 80, { edge: 64 })).toBeGreaterThan(0);
  });
});
