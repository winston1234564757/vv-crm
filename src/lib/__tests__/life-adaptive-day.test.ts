import { it, expect } from 'vitest';
import { adaptiveScenarios } from '../life/domain/adaptive-day';

const m = 60_000;
it('counts overlapping commitments once and protects strategic time', () => {
  const preview = adaptiveScenarios(60*m,180*m,[
    {from:30*m,to:90*m},{from:85*m,to:105*m},{from:150*m,to:220*m},
  ],30);
  expect(preview.freeMinutes).toBe(45);
  expect(preview.conflict).toBe(false);
  expect(preview.scenarios.every(s => s.strategyMinutes >= 30
    && s.strategyMinutes + s.flexibleMinutes === 45)).toBe(true);
});

it('reports an impossible strategic minimum without extending the day', () => {
  expect(adaptiveScenarios(60*m,59*m,[],30)).toMatchObject({
    freeMinutes:0,strategicMinutes:0,conflict:true,
  });
});
