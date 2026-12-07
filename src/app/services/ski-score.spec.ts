import { describe, expect, it } from 'vitest';
import { crowdTerm, fallbackTravelMinutes, queueTerm, skiScore, snowTerm } from './ski-score';

describe('SkiScore', () => {
  it('folosește valoarea neutră 0,5 când nu există rapoarte', () => {
    expect(crowdTerm([])).toBe(0.5);
    expect(queueTerm([])).toBe(0.5);
  });

  it('dă mai multă greutate rapoartelor recente', () => {
    const a = crowdTerm([
      { crowdLevel: 5, ageMin: 0 },
      { crowdLevel: 1, ageMin: 170 },
    ]);
    expect(a).toBeGreaterThan(0.5);
  });

  it('plafonează zăpada la 1', () => {
    expect(snowTerm(200, 50)).toBe(1);
    expect(snowTerm(40, 0)).toBeCloseTo(0.5);
  });

  it('o stațiune cu pârtii, fără aglomerație și aproape are scor mare', () => {
    const good = skiScore({
      suitableOpenLengthM: 10000, maxSuitableOpenLengthM: 10000,
      reports: [{ crowdLevel: 1, waitMinutes: 0, ageMin: 10 }],
      snowDepthCm: 90, snowfall24hCm: 10, travelMinutes: 30,
    });
    const bad = skiScore({
      suitableOpenLengthM: 1000, maxSuitableOpenLengthM: 10000,
      reports: [{ crowdLevel: 5, waitMinutes: 45, ageMin: 10 }],
      snowDepthCm: 10, snowfall24hCm: 0, travelMinutes: 240,
    });
    expect(good.score).toBeGreaterThan(85);
    expect(bad.score).toBeLessThan(25);
  });

  it('estimează ~2h de la București la Poiana Brașov în fallback', () => {
    const m = fallbackTravelMinutes(44.4268, 26.1025, 45.5937, 25.5536);
    expect(m).toBeGreaterThan(120);
    expect(m).toBeLessThan(220);
  });
});
