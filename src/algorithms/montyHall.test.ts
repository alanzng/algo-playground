import { describe, expect, it } from 'vitest';
import { montyHall } from './montyHall';
import type { DoorsView, Step } from '../core/types';

const run = (raw: Partial<Record<'doors' | 'games' | 'seed' | 'host', string>> = {}) =>
  montyHall.run(montyHall.parse({ doors: '3', games: '50', seed: '1', host: 'knows', ...raw }));
const view = (s: Step) => s.view as DoorsView;
const last = (steps: Step[]) => steps[steps.length - 1];
const presets = montyHall.presets!;

describe('monty hall', () => {
  it('same seed gives the same steps; a different seed gives a different run', () => {
    expect(run({ seed: '7' })).toEqual(run({ seed: '7' }));
    expect(run({ seed: '7' })).not.toEqual(run({ seed: '8' }));
  });

  it('steps through the first game line by line, then one step per game', () => {
    const steps = run({ games: '50' });
    expect(steps.slice(0, 2).map((s) => s.line)).toEqual([4, 5]);
    expect(steps.length).toBeLessThan(50 + 10);
    expect(last(steps).line).toBe(17);
  });

  it('a host who knows never opens the car', () => {
    for (const doors of ['3', '10', '100'])
      for (const s of run({ doors, games: '100' })) {
        const v = view(s);
        if (v.car !== undefined) expect(v.opened).not.toContain(v.car);
      }
  });

  it('the host opens every door except your pick and one other', () => {
    const opened = run({ doors: '100', games: '3' }).find((s) => s.line === 11)!;
    expect(view(opened).opened).toHaveLength(98);
    expect(view(opened).opened).not.toContain(view(opened).pick);
    expect(view(opened).opened).not.toContain(view(opened).keep);
  });

  it('in every counted game exactly one strategy wins', () => {
    for (const host of ['knows', 'random']) {
      const v = last(run({ host, games: '200' })).vars;
      expect(Number(v['stay wins']) + Number(v['switch wins'])).toBe(v.played);
    }
  });

  it('an ignorant host sometimes reveals the car, and those games do not count', () => {
    const steps = run({ host: 'random', games: '200' });
    const voided = steps.filter((s) => s.line === 13);
    expect(voided.length).toBeGreaterThan(0);
    for (const s of voided) expect(view(s).opened).toContain(view(s).car);
    expect(last(steps).vars.played).toBe(200 - voided.length);
  });

  it('the series ends at the final tallies', () => {
    const end = last(run({ games: '120' }));
    const v = view(end);
    const tail = v.series[v.series.length - 1];
    expect(tail.game).toBe(end.vars.played);
    expect(`${(tail.switch * 100).toFixed(1)}%`).toBe(end.vars['switch rate']);
    expect(`${(tail.stay * 100).toFixed(1)}%`).toBe(end.vars['stay rate']);
  });

  it('theory lines: 1/N vs (N−1)/N with a host who knows, 1/2 each with an ignorant one', () => {
    expect(view(run({ doors: '3' })[0]).theory).toEqual({ stay: 1 / 3, switch: 2 / 3 });
    expect(view(run({ doors: '100' })[0]).theory).toEqual({ stay: 1 / 100, switch: 99 / 100 });
    expect(view(run({ host: 'random' })[0]).theory).toEqual({ stay: 1 / 2, switch: 1 / 2 });
  });

  it('has three presets: 3 doors (the default), 100 doors, ignorant host', () => {
    expect(presets.map((p) => [p.values.doors, p.values.host])).toEqual([
      ['3', 'knows'],
      ['100', 'knows'],
      ['3', 'random'],
    ]);
    const defaults = Object.fromEntries(montyHall.fields.map((f) => [f.key, f.defaultValue]));
    expect(presets[0].values).toEqual(defaults);
  });

  it('each preset ends within 6 points of theory', () => {
    for (const p of presets) {
      const end = view(last(montyHall.run(montyHall.parse(p.values))));
      const tail = end.series[end.series.length - 1];
      expect(Math.abs(tail.switch - end.theory.switch)).toBeLessThanOrEqual(0.06);
    }
  });

  it('every caption starts with a capital letter', () => {
    for (const host of ['knows', 'random'])
      for (const s of run({ host })) expect(s.caption[0]).toBe(s.caption[0].toUpperCase());
  });

  it('accepts host words in any case and rejects bad input with the field named', () => {
    expect(montyHall.parse({ doors: '3', games: '10', seed: '1', host: 'Random' }).hostKnows).toBe(false);
    const bad: [string, Record<string, string>][] = [
      ['doors', { doors: '2' }],
      ['doors', { doors: '101' }],
      ['games', { games: '0' }],
      ['games', { games: '1001' }],
      ['host', { host: 'maybe' }],
      ['seed', { seed: '1e30' }],
    ];
    for (const [field, raw] of bad)
      expect(() => montyHall.parse({ doors: '3', games: '10', seed: '1', host: 'knows', ...raw })).toThrow(
        expect.objectContaining({ field }),
      );
  });
});
