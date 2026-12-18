import { describe, expect, it } from 'vitest';
import { serialize as serializeV1, withPart, defaultAppearance } from '../src/domain/appearance';
import {
  act,
  buy,
  createGame,
  curiosityOfDay,
  deserializeGame,
  readCuriosity,
  resumeSession,
  serializeGame,
  type GameState,
} from '../src/domain/game';
import { HOUR, MINUTE } from '../src/domain/pet';
import {
  advanceGoals,
  applyTrait,
  favoriteFood,
  freshDaily,
  freshPersonality,
  goalsForDay,
  habitualHours,
  MAX_TRAIT_GAIN_PER_DAY,
  rollPersonality,
} from '../src/domain/progress';

// TZ=UTC no script de teste: hora local = UTC.
const T0 = Date.UTC(2026, 11, 18, 10, 0);
const started = (): GameState => createGame(T0, 3, defaultAppearance(), [], true);

describe('metas do dia', () => {
  it('sorteia 3 metas diferentes, iguais para o mesmo dia', () => {
    const a = goalsForDay('2026-12-18');
    expect(a).toHaveLength(3);
    expect(new Set(a.map((goal) => goal.id)).size).toBe(3);
    expect(goalsForDay('2026-12-18')).toEqual(a);
  });

  it('meta cumprida paga moedas uma vez só', () => {
    const daily = { ...freshDaily(T0), goals: [{ id: 'banho', progress: 0, done: false }] };
    const first = advanceGoals(daily, { t: T0, type: 'banho' });
    expect(first.coins).toBeGreaterThan(0);
    const second = advanceGoals(first.daily, { t: T0, type: 'banho' });
    expect(second.coins).toBe(0);
  });

  it('meta de pontos soma a pontuação do jogo', () => {
    const daily = { ...freshDaily(T0), goals: [{ id: 'pontos', progress: 0, done: false }] };
    const r = advanceGoals(advanceGoals(daily, { t: T0, type: 'brincar', value: 8 }).daily, { t: T0, type: 'brincar', value: 8 });
    expect(r.daily.goals[0]?.done).toBe(true);
  });
});

describe('personalidade, rotina e favoritos', () => {
  it('traço sobe no máximo 5 pontos por dia', () => {
    let p = freshPersonality(T0);
    for (let i = 0; i < 20; i++) p = applyTrait(p, { t: T0, type: 'carinho' });
    expect(p.values.carinhoso).toBe(50 + MAX_TRAIT_GAIN_PER_DAY);
    const nextDay = rollPersonality(p, T0 + 24 * HOUR);
    expect(nextDay.gainedToday.carinhoso).toBe(0);
  });

  it('hora habitual só aparece com visitas suficientes', () => {
    const hours = new Array<number>(24).fill(0);
    hours[13] = 5;
    hours[19] = 2;
    expect(habitualHours(hours)).toEqual([13]);
  });

  it('favorita é a mais oferecida na semana, com pelo menos 3 vezes', () => {
    const events = [1, 2, 3].map((i) => ({ t: T0 + i, type: 'refeicao' as const, detail: 'peixe' }));
    expect(favoriteFood(events, T0 + 10)).toBe('peixe');
    expect(favoriteFood(events.slice(0, 2), T0 + 10)).toBeNull();
  });
});

describe('jogo', () => {
  it('ação aceita vira evento e conta para as metas', () => {
    const outcome = act(started(), { type: 'carinho' }, T0 + MINUTE);
    expect(outcome.accepted).toBe(true);
    expect(outcome.game.events.at(-1)?.type).toBe('carinho');
  });

  it('jogar rende moedas limitadas', () => {
    const outcome = act(started(), { type: 'brincar', score: 100 }, T0 + MINUTE);
    expect(outcome.game.coins).toBeGreaterThanOrEqual(15);
    expect(outcome.game.coins).toBeLessThanOrEqual(15 + 30);
  });

  it('curiosidade lida uma vez por dia', () => {
    const once = readCuriosity(started(), T0);
    const twice = readCuriosity(once.game, T0 + HOUR);
    expect(twice.game).toBe(once.game);
    expect(curiosityOfDay(T0)).not.toBe(curiosityOfDay(T0 + 24 * HOUR));
  });

  it('volta depois de algumas horas ganha festa; depois de minutos, não', () => {
    const quick = resumeSession(started(), T0 + 10 * MINUTE);
    expect(quick.greeting).toBeNull();
    const later = resumeSession(started(), T0 + 6 * HOUR);
    expect(later.greeting).toBe('Você voltou! Que saudade!');
  });

  it('loja: sem moedas não compra; com moedas compra e já veste', () => {
    expect(buy(started(), 'laco').ok).toBe(false);
    const rich = { ...started(), coins: 100 };
    const result = buy(rich, 'laco');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.game.coins).toBe(70);
      expect(result.game.equipped.cabeca).toBe('laco');
      expect(buy(result.game, 'laco').ok).toBe(false);
    }
  });

  it('salvar e carregar preserva o jogo', () => {
    const game = act(started(), { type: 'carinho' }, T0 + MINUTE).game;
    expect(deserializeGame(serializeGame(game), T0, 1)).toEqual(game);
  });

  it('migra o save da prova de conceito mantendo o pet montado', () => {
    const appearance = withPart(defaultAppearance(), 'ears', 'coelho', new Set());
    const migrated = deserializeGame(serializeV1(appearance, []), T0, 1);
    expect(migrated.version).toBe(2);
    expect(migrated.appearance.parts.ears).toBe('coelho');
    expect(migrated.pet.hatchedAt).not.toBeNull();
  });

  it('save corrompido começa um jogo novo sem quebrar', () => {
    expect(deserializeGame('{lixo', T0, 1).version).toBe(2);
  });
});

import { buildFromTag, isNewer } from '../src/domain/version';

describe('versão', () => {
  it('lê o número do build da tag', () => {
    expect(buildFromTag('v0.1.7')).toBe(7);
    expect(buildFromTag('qualquer')).toBeNull();
  });

  it('só oferece atualização para build maior e fora do desenvolvimento', () => {
    expect(isNewer('v0.1.5', 4)).toBe(true);
    expect(isNewer('v0.1.4', 4)).toBe(false);
    expect(isNewer('v0.1.9', 0)).toBe(false);
  });
});
