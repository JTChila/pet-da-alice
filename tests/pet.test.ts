import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/domain/balance';
import {
  HOUR,
  MINUTE,
  createPet,
  inSleepWindow,
  perform,
  rescue,
  simulate,
  stageOf,
  type PetState,
  type TimeContext,
} from '../src/domain/pet';
import { deriveMood } from '../src/domain/mood';

// Relógio em UTC para os testes serem iguais em qualquer máquina.
const ctx: TimeContext = {
  sleepStart: 21 * 60 + 30,
  sleepEnd: 7 * 60,
  minuteOfDay: (ms) => Math.floor(ms / MINUTE) % 1440,
};
const DAY0_10H = Date.UTC(2026, 11, 18, 10, 0);

const hatched = (): PetState => createPet(DAY0_10H, 7, true);

describe('passagem do tempo', () => {
  it('ovo choca depois de 2 minutos', () => {
    const egg = createPet(DAY0_10H, 7);
    expect(stageOf(egg, DAY0_10H)).toBe('ovo');
    const { pet, events } = simulate(egg, DAY0_10H + 3 * MINUTE, ctx);
    expect(events).toContain('chocou');
    expect(stageOf(pet, DAY0_10H + 3 * MINUTE)).toBe('bebe');
  });

  it('fome cai cerca de 8 pontos por hora acordado', () => {
    const { pet } = simulate(hatched(), DAY0_10H + 2 * HOUR, ctx);
    expect(pet.stats.hunger).toBeCloseTo(80 - 16, 0);
  });

  it('mesma entrada, mesmo resultado (determinístico)', () => {
    const a = simulate(hatched(), DAY0_10H + 30 * HOUR, ctx);
    const b = simulate(hatched(), DAY0_10H + 30 * HOUR, ctx);
    expect(a).toEqual(b);
  });

  it('simular em partes dá o mesmo que simular de uma vez', () => {
    const once = simulate(hatched(), DAY0_10H + 10 * HOUR, ctx).pet;
    const half = simulate(hatched(), DAY0_10H + 5 * HOUR, ctx).pet;
    const twice = simulate(half, DAY0_10H + 10 * HOUR, ctx).pet;
    expect(twice).toEqual(once);
  });

  it('relógio voltando no tempo é ignorado', () => {
    const pet = hatched();
    expect(simulate(pet, DAY0_10H - HOUR, ctx).pet).toBe(pet);
  });

  it('ir à escola não pune: fome e felicidade não caem abaixo do piso', () => {
    const { pet } = simulate(hatched(), DAY0_10H + 40 * HOUR, ctx);
    expect(pet.stats.hunger).toBeGreaterThanOrEqual(BALANCE.absenceFloor);
    expect(pet.stats.happiness).toBeGreaterThanOrEqual(BALANCE.absenceFloor);
  });

  it('dormindo com a luz apagada a fome cai bem mais devagar', () => {
    const night = Date.UTC(2026, 11, 18, 22, 0);
    const pet = { ...createPet(night, 7, true), lightsOff: true };
    const awake = simulate({ ...createPet(DAY0_10H, 7, true) }, DAY0_10H + 4 * HOUR, ctx).pet;
    const asleep = simulate(pet, night + 4 * HOUR, ctx).pet;
    expect(80 - asleep.stats.hunger).toBeLessThan((80 - awake.stats.hunger) / 2);
    expect(asleep.stats.energy).toBeGreaterThan(80);
  });

  it('janela de sono atravessa a meia-noite', () => {
    expect(inSleepWindow(23 * 60, ctx.sleepStart, ctx.sleepEnd)).toBe(true);
    expect(inSleepWindow(3 * 60, ctx.sleepStart, ctx.sleepEnd)).toBe(true);
    expect(inSleepWindow(12 * 60, ctx.sleepStart, ctx.sleepEnd)).toBe(false);
  });

  it('cocô aparece duas horas depois da refeição', () => {
    let pet = { ...hatched(), stats: { ...hatched().stats, hunger: 40 } };
    pet = perform(pet, { type: 'comer', kind: 'refeicao', food: 'sopa' }, DAY0_10H, ctx).pet;
    const before = simulate(pet, DAY0_10H + 119 * MINUTE, ctx);
    expect(before.pet.poops).toBe(0);
    const after = simulate(pet, DAY0_10H + 121 * MINUTE, ctx);
    expect(after.pet.poops).toBe(1);
    expect(after.events).toContain('coco');
  });

  it('foge depois de 72 horas sem cuidado e o resgate traz de volta', () => {
    const { pet, events } = simulate(hatched(), DAY0_10H + 73 * HOUR, ctx);
    expect(events).toContain('fugiu');
    expect(pet.fledAt).not.toBeNull();
    const back = rescue(pet, DAY0_10H + 74 * HOUR);
    expect(back.fledAt).toBeNull();
    expect(back.stats.hunger).toBe(BALANCE.rescue.stats);
  });

  it('cuidar zera o relógio da fuga', () => {
    let pet = simulate(hatched(), DAY0_10H + 60 * HOUR, ctx).pet;
    pet = perform(pet, { type: 'carinho' }, DAY0_10H + 60 * HOUR, ctx).pet;
    const later = simulate(pet, DAY0_10H + 100 * HOUR, ctx).pet;
    expect(later.fledAt).toBeNull();
  });

  it('abandono deixa doente, e só remédio cura', () => {
    const neglected = { ...hatched(), stats: { hunger: 15, happiness: 15, energy: 50, hygiene: 5, health: 35 } };
    const { pet, events } = simulate(neglected, DAY0_10H + 2 * HOUR, ctx);
    expect(events).toContain('ficou-doente');
    expect(deriveMood(pet, DAY0_10H + 2 * HOUR, ctx)).toBe('doente');
    const cured = perform(pet, { type: 'remedio' }, DAY0_10H + 2 * HOUR, ctx).pet;
    expect(cured.sick).toBe(false);
  });
});

describe('ações', () => {
  it('recusa comida quando está cheio', () => {
    const full = { ...hatched(), stats: { ...hatched().stats, hunger: 95 } };
    expect(perform(full, { type: 'comer', kind: 'refeicao', food: 'sopa' }, DAY0_10H, ctx).accepted).toBe(false);
  });

  it('doce demais dá dor de barriga', () => {
    let pet = hatched();
    for (let i = 0; i < 3; i++) pet = perform(pet, { type: 'comer', kind: 'lanche', food: 'sorvete' }, DAY0_10H + i * MINUTE, ctx).pet;
    expect(pet.stats.health).toBe(100 - BALANCE.snack.healthPenalty);
  });

  it('bronca sem motivo deixa o pet bravo', () => {
    const result = perform(hatched(), { type: 'bronca' }, DAY0_10H, ctx);
    expect(deriveMood(result.pet, DAY0_10H + MINUTE, ctx)).toBe('bravo');
  });

  it('bronca na hora da manha resolve a manha', () => {
    const pet = { ...hatched(), misbehavingUntil: DAY0_10H + 10 * MINUTE };
    const result = perform(pet, { type: 'bronca' }, DAY0_10H, ctx);
    expect(result.pet.misbehavingUntil).toBeNull();
    expect(result.pet.stats.happiness).toBe(pet.stats.happiness);
  });

  it('fazendo manha, recusa comida', () => {
    const pet = { ...hatched(), misbehavingUntil: DAY0_10H + 10 * MINUTE };
    expect(perform(pet, { type: 'comer', kind: 'refeicao', food: 'sopa' }, DAY0_10H, ctx).accepted).toBe(false);
  });

  it('doente não brinca', () => {
    const sick = { ...hatched(), sick: true };
    expect(perform(sick, { type: 'brincar', score: 10 }, DAY0_10H, ctx).accepted).toBe(false);
  });

  it('comida favorita rende felicidade extra', () => {
    const pet = { ...hatched(), stats: { ...hatched().stats, hunger: 30, happiness: 50 } };
    const normal = perform(pet, { type: 'comer', kind: 'refeicao', food: 'sopa' }, DAY0_10H, ctx).pet;
    const favorite = perform(pet, { type: 'comer', kind: 'refeicao', food: 'sopa' }, DAY0_10H, ctx, { favoriteFood: 'sopa' }).pet;
    expect(favorite.stats.happiness - normal.stats.happiness).toBe(BALANCE.favoriteBonus);
  });

  it('ovo e pet fugido não aceitam ações', () => {
    const egg = createPet(DAY0_10H, 7);
    expect(perform(egg, { type: 'carinho' }, DAY0_10H, ctx).accepted).toBe(false);
    const fled = { ...hatched(), fledAt: DAY0_10H };
    expect(perform(fled, { type: 'carinho' }, DAY0_10H, ctx).accepted).toBe(false);
  });
});
