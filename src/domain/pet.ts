// Regras do pet: indicadores, passagem do tempo e ações de cuidado.
// Tudo é função pura de (estado, tempo): o mesmo estado e o mesmo tempo dão sempre o mesmo resultado (RN06).

import { BALANCE as B } from './balance';
import { nextRandom } from './random';

export interface Stats {
  readonly hunger: number;
  readonly happiness: number;
  readonly energy: number;
  readonly hygiene: number;
  readonly health: number;
}

export interface PetState {
  readonly createdAt: number;
  readonly hatchedAt: number | null;
  readonly stats: Stats;
  readonly poops: number;
  readonly sick: boolean;
  readonly lightsOff: boolean;
  readonly misbehavingUntil: number | null;
  readonly angryUntil: number | null;
  readonly nextPoopAt: number | null;
  readonly lastCareAt: number;
  readonly fledAt: number | null;
  readonly lastSimulatedAt: number;
  readonly rng: number;
  readonly recentSnacks: readonly number[];
}

export interface TimeContext {
  /** Início e fim do horário de sono, em minutos desde a meia-noite (hora local). */
  readonly sleepStart: number;
  readonly sleepEnd: number;
  /** Converte um instante em minutos desde a meia-noite, na hora local. */
  readonly minuteOfDay: (ms: number) => number;
}

export type Stage = 'ovo' | 'bebe' | 'crianca' | 'adulto';

export type PetEvent = 'chocou' | 'coco' | 'ficou-doente' | 'fugiu' | 'manha' | 'acordou';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function localMinuteOfDay(ms: number): number {
  const date = new Date(ms);
  return date.getHours() * 60 + date.getMinutes();
}

export function createPet(now: number, seed: number, hatched = false): PetState {
  return {
    createdAt: now,
    hatchedAt: hatched ? now : null,
    stats: { hunger: 80, happiness: 80, energy: 80, hygiene: 90, health: 100 },
    poops: 0,
    sick: false,
    lightsOff: false,
    misbehavingUntil: null,
    angryUntil: null,
    nextPoopAt: null,
    lastCareAt: now,
    fledAt: null,
    lastSimulatedAt: now,
    rng: seed >>> 0 || 1,
    recentSnacks: [],
  };
}

const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));

export function inSleepWindow(minute: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start > end ? minute >= start || minute < end : minute >= start && minute < end;
}

export function stageOf(pet: PetState, now: number): Stage {
  if (pet.hatchedAt === null) return 'ovo';
  const age = now - pet.hatchedAt;
  if (age < B.stages.babyHours * HOUR) return 'bebe';
  if (age < B.stages.childHours * HOUR) return 'crianca';
  return 'adulto';
}

export function isAsleep(pet: PetState, now: number, ctx: TimeContext): boolean {
  return pet.lightsOff || inSleepWindow(ctx.minuteOfDay(now), ctx.sleepStart, ctx.sleepEnd);
}

/** Dormindo fora do horário com a luz acesa não existe; dentro do horário com luz acesa é sono agitado. */
export function isRestless(pet: PetState, now: number, ctx: TimeContext): boolean {
  return !pet.lightsOff && inSleepWindow(ctx.minuteOfDay(now), ctx.sleepStart, ctx.sleepEnd);
}

/** Avança o pet até `to`, minuto a minuto. Tempo negativo é ignorado; ausências longas são limitadas (RN10). */
export function simulate(pet: PetState, to: number, ctx: TimeContext): { pet: PetState; events: PetEvent[] } {
  const events: PetEvent[] = [];
  if (to <= pet.lastSimulatedAt) return { pet, events };

  const start = Math.max(pet.lastSimulatedAt, to - B.maxCatchUpDays * DAY);
  const steps = Math.floor((to - start) / MINUTE);
  let state: PetState = { ...pet, lastSimulatedAt: start };

  for (let i = 1; i <= steps; i++) {
    state = step(state, start + i * MINUTE, ctx, events);
  }
  return { pet: state, events };
}

function step(pet: PetState, t: number, ctx: TimeContext, events: PetEvent[]): PetState {
  let s = { ...pet, lastSimulatedAt: t };
  if (s.fledAt !== null) return s;

  if (s.hatchedAt === null) {
    if (t >= s.createdAt + B.stages.eggMinutes * MINUTE) {
      events.push('chocou');
      return { ...s, hatchedAt: t, lastCareAt: t };
    }
    return s;
  }

  if (t - s.lastCareAt >= B.fleeAfterHours * HOUR) {
    events.push('fugiu');
    return { ...s, fledAt: t, lightsOff: false, misbehavingUntil: null, angryUntil: null };
  }

  const inWindow = inSleepWindow(ctx.minuteOfDay(t), ctx.sleepStart, ctx.sleepEnd);
  if (!inWindow && s.lightsOff && s.stats.energy >= 95) {
    events.push('acordou');
    s = { ...s, lightsOff: false };
  }
  const asleep = s.lightsOff || inWindow;
  const restless = inWindow && !s.lightsOff;
  const perMinute = 1 / 60;
  const factor = asleep ? (restless ? 0.5 : B.sleepFactor) : 1;

  const { hunger, happiness, energy, hygiene, health } = s.stats;
  const neglected = hunger < 30 || hygiene < 30;

  let nextHunger = hunger - B.decayAwake.hunger * factor * perMinute;
  let nextHygiene = hygiene - (B.decayAwake.hygiene * factor + s.poops * B.hygieneLossPerPoop) * perMinute;
  let nextHappiness = asleep
    ? happiness
    : happiness - (B.decayAwake.happiness + (neglected ? B.extraSadnessWhenNeglected : 0)) * perMinute;
  let nextEnergy = asleep
    ? energy + (restless ? B.energyGainRestless : B.energyGainSleeping) * perMinute
    : energy - B.decayAwake.energy * (s.sick ? B.sickEnergyFactor : 1) * perMinute;

  const low = B.neglectThreshold;
  let healthDelta = 0;
  if (hunger < low || hygiene < low || happiness < low) healthDelta -= B.healthLossWhenNeglected;
  if (s.poops > 2) healthDelta -= B.healthLossPerPoopAbove2 * (s.poops - 2);
  if (healthDelta === 0 && !s.sick) healthDelta = B.healthRecovery;
  let nextHealth = health + healthDelta * perMinute;

  nextHunger = clamp(nextHunger, B.absenceFloor);
  nextHappiness = clamp(nextHappiness, B.absenceFloor);
  nextEnergy = clamp(nextEnergy);
  nextHygiene = clamp(nextHygiene);
  nextHealth = clamp(nextHealth);

  s = {
    ...s,
    stats: { hunger: nextHunger, happiness: nextHappiness, energy: nextEnergy, hygiene: nextHygiene, health: nextHealth },
  };

  if (!s.sick && nextHealth < B.sickBelowHealth) {
    events.push('ficou-doente');
    s = { ...s, sick: true };
  }

  if (s.nextPoopAt !== null && t >= s.nextPoopAt) {
    events.push('coco');
    s = { ...s, poops: Math.min(B.maxPoops, s.poops + 1), nextPoopAt: null };
  }

  if (s.misbehavingUntil !== null && t >= s.misbehavingUntil) s = { ...s, misbehavingUntil: null };
  if (s.angryUntil !== null && t >= s.angryUntil) s = { ...s, angryUntil: null };

  if (!asleep && !s.sick && s.misbehavingUntil === null && nextHunger >= 30) {
    const { value, seed } = nextRandom(s.rng);
    s = { ...s, rng: seed };
    if (value < B.misbehaveChancePerMinute) {
      events.push('manha');
      s = { ...s, misbehavingUntil: t + B.misbehaveDurationMinutes * MINUTE };
    }
  }
  return s;
}

// ---------- Ações de cuidado ----------

export type FoodKind = 'refeicao' | 'lanche';

export type CareAction =
  | { readonly type: 'comer'; readonly kind: FoodKind; readonly food: string }
  | { readonly type: 'banho' }
  | { readonly type: 'limpar' }
  | { readonly type: 'carinho' }
  | { readonly type: 'luz' }
  | { readonly type: 'remedio' }
  | { readonly type: 'bronca' }
  | { readonly type: 'brincar'; readonly score: number };

/** Resultado de uma ação: `said` é a fala do pet; `accepted` diz se a ação valeu como cuidado. */
export interface ActionResult {
  readonly pet: PetState;
  readonly accepted: boolean;
  readonly said: string;
}

const withStats = (pet: PetState, change: Partial<Record<keyof Stats, number>>): PetState => {
  const s = pet.stats;
  return {
    ...pet,
    stats: {
      hunger: clamp(s.hunger + (change.hunger ?? 0)),
      happiness: clamp(s.happiness + (change.happiness ?? 0)),
      energy: clamp(s.energy + (change.energy ?? 0)),
      hygiene: clamp(s.hygiene + (change.hygiene ?? 0)),
      health: clamp(s.health + (change.health ?? 0)),
    },
  };
};

const reject = (pet: PetState, said: string): ActionResult => ({ pet, accepted: false, said });
const accept = (pet: PetState, now: number, said: string): ActionResult => ({
  pet: { ...pet, lastCareAt: now },
  accepted: true,
  said,
});

export function perform(
  pet: PetState,
  action: CareAction,
  now: number,
  ctx: TimeContext,
  options: { favoriteFood?: string | null } = {},
): ActionResult {
  if (pet.hatchedAt === null) return reject(pet, 'Ainda sou um ovo! Falta pouquinho.');
  if (pet.fledAt !== null) return reject(pet, '');
  const asleep = isAsleep(pet, now, ctx);
  const misbehaving = pet.misbehavingUntil !== null && now < pet.misbehavingUntil;

  switch (action.type) {
    case 'luz': {
      const lightsOff = !pet.lightsOff;
      return accept({ ...pet, lightsOff }, now, lightsOff ? 'Boa noite...' : 'Bom dia!');
    }
    case 'carinho':
      if (asleep && pet.lightsOff) return reject(pet, 'Zzz...');
      return accept(withStats(pet, { happiness: B.cuddle.happiness }), now, 'Hihi, que bom!');
    default:
      break;
  }

  if (asleep && pet.lightsOff) return reject(pet, 'Zzz... estou dormindo.');

  switch (action.type) {
    case 'comer': {
      if (misbehaving) return reject(pet, 'Não quero! Hunf!');
      const favorite = options.favoriteFood === action.food;
      const bonus = favorite ? B.favoriteBonus : 0;
      if (action.kind === 'refeicao') {
        if (pet.stats.hunger > B.meal.refuseAbove) return reject(pet, 'Estou cheio, obrigado!');
        const fed = withStats(pet, { hunger: B.meal.hunger, happiness: bonus });
        return accept(
          { ...fed, nextPoopAt: now + B.poopAfterMealMinutes * MINUTE },
          now,
          favorite ? 'Minha comida favorita!' : 'Nhac nhac! Delícia!',
        );
      }
      const recent = [...pet.recentSnacks.filter((time) => now - time < 2 * HOUR), now];
      let snacked = withStats(pet, { hunger: B.snack.hunger, happiness: B.snack.happiness + bonus });
      snacked = { ...snacked, recentSnacks: recent };
      if (recent.length >= B.snack.tooManyInTwoHours) {
        snacked = withStats(snacked, { health: -B.snack.healthPenalty });
        return accept(snacked, now, 'Ai, comi doce demais... dor de barriga.');
      }
      return accept(snacked, now, favorite ? 'Meu lanche favorito!' : 'Hmm, que gostoso!');
    }
    case 'banho':
      return accept(withStats({ ...pet, stats: { ...pet.stats, hygiene: 100 } }, { happiness: B.bath.happiness }), now, 'Cheirosinho!');
    case 'limpar':
      if (pet.poops === 0) return reject(pet, 'Já está tudo limpinho!');
      return accept(withStats({ ...pet, poops: 0 }, { hygiene: B.clean.hygiene }), now, 'Ufa, bem melhor!');
    case 'remedio':
      if (!pet.sick) {
        return accept(withStats(pet, { happiness: -B.medicine.unneededHappinessPenalty }), now, 'Eca! Eu não estou doente!');
      }
      return accept(
        { ...pet, sick: false, stats: { ...pet.stats, health: Math.max(pet.stats.health, B.medicine.minHealth) } },
        now,
        'Já estou me sentindo melhor!',
      );
    case 'bronca':
      if (misbehaving) return accept({ ...pet, misbehavingUntil: null }, now, 'Tá bom... desculpa.');
      return accept(
        withStats({ ...pet, angryUntil: now + B.angryMinutes * MINUTE }, { happiness: -B.scold.unfairHappinessPenalty }),
        now,
        'Ei! Eu não fiz nada!',
      );
    case 'brincar': {
      if (pet.sick) return reject(pet, 'Estou dodói, não consigo brincar.');
      if (pet.stats.energy < B.play.minEnergy) return reject(pet, 'Estou cansado demais...');
      const happiness = Math.min(B.play.maxHappiness, B.play.baseHappiness + action.score);
      return accept(withStats(pet, { happiness, energy: -B.play.energyCost }), now, 'Que divertido!');
    }
  }
}

export function canPlay(pet: PetState, now: number, ctx: TimeContext): boolean {
  return (
    pet.hatchedAt !== null &&
    pet.fledAt === null &&
    !pet.sick &&
    pet.stats.energy >= B.play.minEnergy &&
    !(isAsleep(pet, now, ctx) && pet.lightsOff)
  );
}

export function rescue(pet: PetState, now: number): PetState {
  const v = B.rescue.stats;
  return {
    ...pet,
    fledAt: null,
    stats: { hunger: v, happiness: v, energy: v, hygiene: v, health: Math.max(v, pet.stats.health) },
    poops: 0,
    sick: false,
    lastCareAt: now,
    lastSimulatedAt: now,
  };
}

export function rewardReunion(pet: PetState): PetState {
  return withStats(pet, { happiness: 10 });
}
