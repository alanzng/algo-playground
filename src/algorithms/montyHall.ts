import type { Algorithm, CellState, DoorsView, Step } from '../core/types';
import { InputError, parseGrouped, parseInteger, parseSeed } from '../core/parse';
import { makeRng } from '../core/random';

interface Input {
  doors: number;
  games: number;
  seed: number;
  hostKnows: boolean;
}

export const MAX_DOORS = 100;
export const MAX_GAMES = 1000;

/** Seeds picked so each preset's run ends close to its long-run rates. */
const SEEDS = { three: '2', hundred: '3', ignorant: '25' };

interface Game {
  car: number;
  pick: number;
  keep: number;
  opened: number[];
  /** An ignorant host opened the car's door: the game doesn't count. */
  void: boolean;
}

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const oneIn = (n: number) => `1 in ${n}`;

export const montyHall: Algorithm<Input> = {
  id: 'monty-hall',
  name: 'Monty Hall',
  category: 'Probability',
  difficulty: 'Easy',
  complexity: { time: 'O(games · doors)', space: 'O(doors)' },
  summary: 'Pick a door, the host opens a goat, then stay or switch? Switching wins 2 games in 3.',
  idea: [
    'Your first pick is right only 1 time in 3. Nothing the host does later can change that.',
    'The host knows where the car is and never opens it. When your pick is wrong (2 times in 3), the one door he leaves closed must be the car.',
    'So staying wins 1 in 3 and switching wins 2 in 3. With 100 doors and 98 opened, it is 1 in 100 against 99 in 100.',
    'It is the host’s knowledge that does it: a host who opens doors at random (and happens to miss the car) leaves both doors at 50%.',
    'Each game here scores both strategies, so the two lines differ by the strategy alone, not by luck.',
  ],
  code: [
    'def monty_hall(doors, games, rng, host_knows):',
    '    stay = switch = played = 0',
    '    for _ in range(games):',
    '        car = rng.randint(1, doors)',
    '        pick = rng.randint(1, doors)',
    '        others = [d for d in range(1, doors + 1) if d != pick]',
    '        if host_knows and car != pick:',
    '            keep = car  # he never opens the car',
    '        else:',
    '            keep = rng.choice(others)',
    '        opened = [d for d in others if d != keep]',
    '        if car in opened:',
    "            continue  # the host showed the car: doesn't count",
    '        played += 1',
    '        stay += car == pick',
    '        switch += car == keep',
    '    return stay / played, switch / played',
  ],
  fields: [
    { key: 'doors', label: 'Doors', defaultValue: '3', hint: '3 to 100' },
    { key: 'games', label: 'Games', defaultValue: '300', hint: '1 to 1,000' },
    { key: 'host', label: 'Host', defaultValue: 'knows', hint: '"knows" or "random"', inputMode: 'text' },
    { key: 'seed', label: 'Random seed', defaultValue: SEEDS.three, hint: 'Change it for different luck', inputMode: 'text' },
  ],
  presets: [
    { label: '3 doors', values: { doors: '3', games: '300', host: 'knows', seed: SEEDS.three } },
    { label: '100 doors', values: { doors: '100', games: '300', host: 'knows', seed: SEEDS.hundred } },
    { label: 'Ignorant host', values: { doors: '3', games: '300', host: 'random', seed: SEEDS.ignorant } },
  ],
  legend: { active: 'Your pick', compare: 'Left closed: switch to it', dim: 'Opened by the host', found: 'Car' },
  parse: (raw) => {
    const doors = parseInteger(raw.doors, 'doors', 'Doors');
    if (doors < 3 || doors > MAX_DOORS) throw new InputError(`Doors must be from 3 to ${MAX_DOORS}.`, 'doors');
    const games = parseGrouped(raw.games, 'games', 'Games');
    if (games < 1 || games > MAX_GAMES) throw new InputError('Games must be from 1 to 1,000.', 'games');
    const host = raw.host.trim().toLowerCase();
    if (host !== 'knows' && host !== 'random')
      throw new InputError('Host must be "knows" (he never opens the car) or "random".', 'host');
    return { doors, games, seed: parseSeed(raw.seed), hostKnows: host === 'knows' };
  },
  run: ({ doors, games, seed, hostKnows }) => {
    // Play every game first, so one series of win rates serves every step.
    const rng = makeRng(seed);
    const randint = (lo: number, hi: number) => lo + rng.randrange(hi - lo + 1);
    const played: Game[] = [];
    for (let g = 0; g < games; g++) {
      const car = randint(1, doors);
      const pick = randint(1, doors);
      const others = Array.from({ length: doors }, (_, i) => i + 1).filter((d) => d !== pick);
      const keep = hostKnows && car !== pick ? car : others[rng.randrange(others.length)];
      const opened = others.filter((d) => d !== keep);
      played.push({ car, pick, keep, opened, void: opened.includes(car) });
    }

    const series: DoorsView['series'] = [];
    const after: { played: number; stay: number; switch: number }[] = []; // tallies after game g
    let stay = 0;
    let swap = 0;
    let n = 0;
    for (const g of played) {
      if (!g.void) {
        n++;
        if (g.car === g.pick) stay++;
        if (g.car === g.keep) swap++;
        series.push({ game: n, stay: stay / n, switch: swap / n });
      }
      after.push({ played: n, stay, switch: swap });
    }

    const theory = hostKnows ? { stay: 1 / doors, switch: (doors - 1) / doors } : { stay: 0.5, switch: 0.5 };
    const steps: Step[] = [];
    const push = (
      line: number,
      caption: string,
      gi: number,
      game: Partial<Game>,
      opts: { revealed?: boolean; tallyAfter?: boolean } = {},
    ) => {
      const t = opts.tallyAfter ? after[gi] : gi > 0 ? after[gi - 1] : { played: 0, stay: 0, switch: 0 };
      const states: Record<number, CellState> = {};
      for (const d of game.opened ?? []) states[d] = 'dim';
      if (game.keep !== undefined) states[game.keep] = 'compare';
      if (game.pick !== undefined) states[game.pick] = 'active';
      if (opts.revealed && game.car !== undefined) states[game.car] = 'found';
      const view: DoorsView = {
        kind: 'doors',
        doors,
        states,
        pick: game.pick,
        car: game.car,
        keep: game.keep,
        opened: game.opened ?? [],
        revealed: !!opts.revealed,
        series,
        played: t.played,
        theory,
      };
      steps.push({
        view,
        line,
        caption,
        vars: {
          game: `${gi + 1} of ${games}`,
          ...(game.pick !== undefined ? { pick: game.pick } : {}),
          ...(game.car !== undefined ? { car: game.car } : {}),
          ...(game.keep !== undefined ? { keep: game.keep } : {}),
          played: t.played,
          'stay wins': t.stay,
          'switch wins': t.switch,
          'stay rate': t.played ? pct(t.stay / t.played) : '—',
          'switch rate': t.played ? pct(t.switch / t.played) : '—',
        },
      });
    };

    // Game 1, line by line.
    const g0 = played[0];
    const k = doors - 2;
    push(4, `The car goes behind one of ${doors} doors at random. We can peek: it is door ${g0.car}, but you can't see that.`, 0, {
      car: g0.car,
    });
    push(5, `You pick door ${g0.pick}. With ${doors} doors that is a ${oneIn(doors)} chance of the car.`, 0, {
      car: g0.car,
      pick: g0.pick,
    });
    const keepCaption =
      hostKnows && g0.car !== g0.pick
        ? `Your pick is a goat, so the host has no choice: he must leave door ${g0.car}, the car, closed.`
        : hostKnows
          ? `Your pick has the car, so the host can leave any other door closed. He leaves door ${g0.keep}.`
          : `This host doesn't know where the car is. He leaves door ${g0.keep} closed at random.`;
    push(hostKnows && g0.car !== g0.pick ? 8 : 10, keepCaption, 0, { car: g0.car, pick: g0.pick, keep: g0.keep });
    push(
      11,
      g0.void
        ? `He opens the other ${k} door${k === 1 ? '' : 's'}, and one of them shows the car.`
        : `He opens the other ${k} door${k === 1 ? '' : 's'}: ${k === 1 ? 'a goat' : 'all goats'}. Two doors are left: yours and door ${g0.keep}.`,
      0,
      g0,
    );
    if (g0.void) {
      push(13, `The host showed the car, so this game is thrown out: it doesn't count.`, 0, g0, { revealed: true, tallyAfter: true });
    } else {
      const stayWon = g0.car === g0.pick;
      push(
        16,
        `Reveal: the car is behind door ${g0.car}. Staying with door ${g0.pick} ${stayWon ? 'wins' : 'loses'}; switching to door ${g0.keep} ${stayWon ? 'loses' : 'wins'}.`,
        0,
        g0,
        { revealed: true, tallyAfter: true },
      );
    }

    // Every later game in one step.
    for (let gi = 1; gi < games; gi++) {
      const g = played[gi];
      const t = after[gi];
      if (g.void) {
        push(13, `Game ${gi + 1}: the host opened the car's door, so it doesn't count.`, gi, g, { revealed: true, tallyAfter: true });
        continue;
      }
      const winner = g.car === g.pick ? 'staying' : 'switching';
      push(
        16,
        `Game ${gi + 1}: you picked door ${g.pick} and the car was behind door ${g.car}, so ${winner} wins. Switching has won ${t.switch} of ${t.played} (${pct(t.switch / t.played)}).`,
        gi,
        g,
        { revealed: true, tallyAfter: true },
      );
    }

    // The verdict.
    const end = after[games - 1];
    const lastGame = played[games - 1];
    const thrownOut = games - end.played;
    const long = hostKnows
      ? `in the long run it is ${doors - 1} in ${doors} against ${oneIn(doors)}`
      : `with a host who doesn't know, both settle at 50%`;
    const verdict = end.played
      ? `After ${end.played} counted game${end.played === 1 ? '' : 's'}, switching won ${pct(end.switch / end.played)} and staying ${pct(end.stay / end.played)}; ${long}.`
      : `No game counted: the host showed the car every time.`;
    push(17, thrownOut ? `${verdict} ${thrownOut} game${thrownOut === 1 ? ' was' : 's were'} thrown out.` : verdict, games - 1, lastGame, {
      revealed: true,
      tallyAfter: true,
    });
    return steps;
  },
};
