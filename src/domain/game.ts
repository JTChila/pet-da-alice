// Estado completo do jogo e os casos de uso. Junta pet, aparência e progresso,
// e é a única porta de entrada para mudar o estado.

import {
  defaultAppearance,
  deserialize as deserializeV1,
  type CustomPart,
  type PetAppearance,
} from './appearance';
import { CURIOSITIES } from './curiosities';
import {
  HOUR,
  MINUTE,
  createPet,
  localMinuteOfDay,
  perform,
  rescue,
  rewardReunion,
  simulate,
  type CareAction,
  type PetEvent,
  type PetState,
  type TimeContext,
} from './pet';
import { BALANCE } from './balance';
import {
  advanceGoals,
  appendEvent,
  applyTrait,
  favoriteFood,
  freshDaily,
  freshPersonality,
  habitualHours,
  localDateKey,
  localDayNumber,
  markVisit,
  rollPersonality,
  type DailyState,
  type GameEvent,
  type GameEventType,
  type Personality,
} from './progress';
import { findAccessory, type AccessorySlot } from './shop';

export interface Settings {
  readonly sleepStart: number;
  readonly sleepEnd: number;
  readonly pin: string | null;
  readonly notifications: boolean;
  readonly testMode: boolean;
}

export interface GameState {
  readonly version: 2;
  readonly appearance: PetAppearance;
  readonly customParts: readonly CustomPart[];
  readonly pet: PetState;
  readonly coins: number;
  readonly daily: DailyState;
  readonly curiosityReadDay: string | null;
  readonly personality: Personality;
  readonly visitHours: readonly number[];
  readonly events: readonly GameEvent[];
  readonly owned: readonly string[];
  readonly equipped: Partial<Readonly<Record<AccessorySlot, string>>>;
  readonly settings: Settings;
  /** Adiantamento do relógio do jogo, usado pelo modo teste (tempo acelerado). */
  readonly clockOffset: number;
  readonly lastSeenAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sleepStart: 21 * 60 + 30,
  sleepEnd: 7 * 60,
  pin: null,
  notifications: true,
  testMode: false,
};

export const TEST_SPEED = 60;
export const PLAY_COINS_MAX = 15;

export function createGame(now: number, seed: number, appearance = defaultAppearance(), customParts: CustomPart[] = [], hatched = false): GameState {
  return {
    version: 2,
    appearance,
    customParts,
    pet: createPet(now, seed, hatched),
    coins: 0,
    daily: freshDaily(now),
    curiosityReadDay: null,
    personality: freshPersonality(now),
    visitHours: new Array<number>(24).fill(0),
    events: [],
    owned: [],
    equipped: {},
    settings: DEFAULT_SETTINGS,
    clockOffset: 0,
    lastSeenAt: now,
  };
}

export function timeContext(game: GameState): TimeContext {
  return { sleepStart: game.settings.sleepStart, sleepEnd: game.settings.sleepEnd, minuteOfDay: localMinuteOfDay };
}

/** Avança o jogo até `now`: pet, virada do dia e personalidade. */
export function advance(game: GameState, now: number): { game: GameState; events: PetEvent[] } {
  const simulated = simulate(game.pet, now, timeContext(game));
  const daily = localDateKey(now) === game.daily.day ? game.daily : freshDaily(now);
  return {
    game: { ...game, pet: simulated.pet, daily, personality: rollPersonality(game.personality, now) },
    events: simulated.events,
  };
}

/** Chamado ao abrir o app ou voltar a ele. Devolve uma saudação quando há motivo para uma. */
export function resumeSession(game: GameState, now: number): { game: GameState; events: PetEvent[]; greeting: string | null } {
  const gap = now - game.lastSeenAt;
  const advanced = advance(game, now);
  let next = advanced.game;
  let greeting: string | null = null;

  const pet = next.pet;
  const active = pet.hatchedAt !== null && pet.fledAt === null;
  if (gap >= 30 * MINUTE) {
    const visitHours = markVisit(next.visitHours, now);
    next = { ...next, visitHours, events: appendEvent(next.events, { t: now, type: 'abriu' }) };
    const habitual = habitualHours(next.visitHours);
    if (active && habitual.includes(new Date(now).getHours())) greeting = 'Eu sabia que você vinha agora!';
  }
  if (active && gap >= BALANCE.reunionMinHours * HOUR && gap < BALANCE.reunionMaxHours * HOUR) {
    next = { ...next, pet: rewardReunion(next.pet) };
    greeting = 'Você voltou! Que saudade!';
  }
  return { game: { ...next, lastSeenAt: now }, events: advanced.events, greeting };
}

export function touch(game: GameState, now: number): GameState {
  return { ...game, lastSeenAt: now };
}

function eventTypeFor(action: CareAction, pet: PetState, now: number): GameEventType {
  switch (action.type) {
    case 'comer':
      return action.kind;
    case 'luz':
      return pet.lightsOff ? 'luz-acesa' : 'luz-apagada';
    case 'bronca':
      return pet.misbehavingUntil !== null && now < pet.misbehavingUntil ? 'bronca-certa' : 'bronca-errada';
    default:
      return action.type;
  }
}

function record(game: GameState, event: GameEvent): { game: GameState; coins: number } {
  const goals = advanceGoals(game.daily, event);
  return {
    game: {
      ...game,
      events: appendEvent(game.events, event),
      daily: goals.daily,
      personality: applyTrait(game.personality, event),
      coins: game.coins + goals.coins,
    },
    coins: goals.coins,
  };
}

export interface ActOutcome {
  readonly game: GameState;
  readonly said: string;
  readonly accepted: boolean;
  readonly coinsEarned: number;
}

export function act(game: GameState, action: CareAction, now: number): ActOutcome {
  const current = advance(game, now).game;
  const favorite = favoriteFood(current.events, now);
  const type = eventTypeFor(action, current.pet, now);
  const result = perform(current.pet, action, now, timeContext(current), { favoriteFood: favorite });
  if (!result.accepted) return { game: current, said: result.said, accepted: false, coinsEarned: 0 };

  const detail = action.type === 'comer' ? action.food : undefined;
  const value = action.type === 'brincar' ? action.score : undefined;
  const event: GameEvent = { t: now, type, ...(detail ? { detail } : {}), ...(value !== undefined ? { value } : {}) };
  const recorded = record({ ...current, pet: result.pet }, event);
  let coinsEarned = recorded.coins;
  let next = recorded.game;
  if (action.type === 'brincar') {
    const playCoins = Math.min(PLAY_COINS_MAX, Math.floor(action.score / 2));
    coinsEarned += playCoins;
    next = { ...next, coins: next.coins + playCoins };
  }
  return { game: next, said: result.said, accepted: true, coinsEarned };
}

export function curiosityOfDay(now: number): string {
  const index = localDayNumber(now) % CURIOSITIES.length;
  return CURIOSITIES[index] ?? CURIOSITIES[0] ?? '';
}

export function readCuriosity(game: GameState, now: number): { game: GameState; coinsEarned: number } {
  const day = localDateKey(now);
  if (game.curiosityReadDay === day) return { game, coinsEarned: 0 };
  const recorded = record({ ...game, curiosityReadDay: day }, { t: now, type: 'curiosidade' });
  return { game: recorded.game, coinsEarned: recorded.coins };
}

export function rescuePet(game: GameState, now: number): GameState {
  return { ...game, pet: rescue(game.pet, now), lastSeenAt: now };
}

export type ShopResult = { ok: true; game: GameState } | { ok: false; reason: string };

export function buy(game: GameState, id: string): ShopResult {
  const item = findAccessory(id);
  if (!item) return { ok: false, reason: 'Item não encontrado.' };
  if (game.owned.includes(id)) return { ok: false, reason: 'Você já tem esse item.' };
  if (game.coins < item.price) return { ok: false, reason: `Faltam ${item.price - game.coins} moedas.` };
  const bought = { ...game, coins: game.coins - item.price, owned: [...game.owned, id] };
  return { ok: true, game: equip(bought, id) };
}

export function equip(game: GameState, id: string): GameState {
  const item = findAccessory(id);
  if (!item || !game.owned.includes(id)) return game;
  return { ...game, equipped: { ...game.equipped, [item.slot]: id } };
}

export function unequip(game: GameState, slot: AccessorySlot): GameState {
  const equipped = { ...game.equipped };
  delete equipped[slot];
  return { ...game, equipped };
}

export function updateSettings(game: GameState, settings: Partial<Settings>): GameState {
  return { ...game, settings: { ...game.settings, ...settings } };
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

// ---------- Persistência (RNF05: com versão e migração) ----------

export function serializeGame(game: GameState): string {
  return JSON.stringify(game);
}

export function deserializeGame(raw: string | null, now: number, seed: number): GameState {
  if (!raw) return createGame(now, seed);
  try {
    const data = JSON.parse(raw) as { version?: number };
    if (data.version === 1) {
      // Versão da prova de conceito: mantém o pet que a Alice montou e já nasce chocado.
      const v1 = deserializeV1(raw);
      return createGame(now, seed, v1.appearance, v1.customParts, true);
    }
    if (data.version === 2) return reviveV2(data as GameState, now, seed);
  } catch {
    // Save ilegível: começa de novo em vez de travar o app.
  }
  return createGame(now, seed);
}

function reviveV2(data: GameState, now: number, seed: number): GameState {
  const base = createGame(now, seed);
  const appearanceCheck = deserializeV1(
    JSON.stringify({ version: 1, appearance: data.appearance, customParts: data.customParts }),
  );
  return {
    ...base,
    ...data,
    appearance: appearanceCheck.appearance,
    customParts: appearanceCheck.customParts,
    settings: { ...DEFAULT_SETTINGS, ...data.settings },
    visitHours: Array.isArray(data.visitHours) && data.visitHours.length === 24 ? data.visitHours : base.visitHours,
    events: Array.isArray(data.events) ? data.events : [],
    owned: Array.isArray(data.owned) ? data.owned : [],
    equipped: data.equipped ?? {},
    version: 2,
  };
}
