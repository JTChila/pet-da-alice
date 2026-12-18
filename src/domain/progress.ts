// Progresso da Alice fora dos indicadores: metas do dia, personalidade (RN12),
// rotina (RN13) e favoritos (RN14). Tudo derivado de eventos, determinístico.

import { hashString, nextRandom } from './random';

// ---------- Eventos (log só de acréscimo, RF12) ----------

export type GameEventType =
  | 'refeicao'
  | 'lanche'
  | 'banho'
  | 'limpar'
  | 'carinho'
  | 'luz-apagada'
  | 'luz-acesa'
  | 'remedio'
  | 'bronca-certa'
  | 'bronca-errada'
  | 'brincar'
  | 'curiosidade'
  | 'abriu';

export interface GameEvent {
  readonly t: number;
  readonly type: GameEventType;
  readonly detail?: string;
  readonly value?: number;
}

export const MAX_EVENTS = 800;

export function appendEvent(events: readonly GameEvent[], event: GameEvent): GameEvent[] {
  const next = [...events, event];
  return next.length > MAX_EVENTS ? next.slice(next.length - MAX_EVENTS) : next;
}

export function localDateKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Número do dia local desde 1970, usado para escolher a curiosidade em sequência. */
export function localDayNumber(ms: number): number {
  const d = new Date(ms);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

// ---------- Metas diárias ----------

export interface GoalDefinition {
  readonly id: string;
  readonly label: string;
  readonly counts: GameEventType;
  readonly target: number;
  /** Quando verdadeiro, soma o `value` do evento (pontos) em vez de contar eventos. */
  readonly sumsValue?: boolean;
}

export const GOAL_POOL: readonly GoalDefinition[] = [
  { id: 'refeicoes', label: 'Dar 2 refeições', counts: 'refeicao', target: 2 },
  { id: 'banho', label: 'Dar um banho', counts: 'banho', target: 1 },
  { id: 'brincar', label: 'Brincar 2 vezes', counts: 'brincar', target: 2 },
  { id: 'carinho', label: 'Fazer 3 carinhos', counts: 'carinho', target: 3 },
  { id: 'limpar', label: 'Limpar o cocô', counts: 'limpar', target: 1 },
  { id: 'pontos', label: 'Fazer 15 pontos na Chuva de Frutas', counts: 'brincar', target: 15, sumsValue: true },
  { id: 'curiosidade', label: 'Ler a curiosidade do dia', counts: 'curiosidade', target: 1 },
  { id: 'lanche', label: 'Dar um lanchinho', counts: 'lanche', target: 1 },
];

export const GOAL_REWARD = 10;
export const ALL_GOALS_BONUS = 10;

export interface GoalProgress {
  readonly id: string;
  readonly progress: number;
  readonly done: boolean;
}

export interface DailyState {
  readonly day: string;
  readonly goals: readonly GoalProgress[];
  readonly bonusPaid: boolean;
}

export function goalsForDay(day: string): GoalProgress[] {
  let seed = hashString(day);
  const pool = [...GOAL_POOL];
  const picked: GoalProgress[] = [];
  while (picked.length < 3 && pool.length > 0) {
    const r = nextRandom(seed);
    seed = r.seed;
    const [goal] = pool.splice(Math.floor(r.value * pool.length), 1);
    if (goal) picked.push({ id: goal.id, progress: 0, done: false });
  }
  return picked;
}

export function freshDaily(now: number): DailyState {
  const day = localDateKey(now);
  return { day, goals: goalsForDay(day), bonusPaid: false };
}

/** Atualiza as metas com um evento e devolve quantas moedas foram ganhas. */
export function advanceGoals(daily: DailyState, event: GameEvent): { daily: DailyState; coins: number } {
  let coins = 0;
  const goals = daily.goals.map((goal) => {
    const definition = GOAL_POOL.find((item) => item.id === goal.id);
    if (!definition || goal.done || definition.counts !== event.type) return goal;
    const progress = goal.progress + (definition.sumsValue ? (event.value ?? 0) : 1);
    const done = progress >= definition.target;
    if (done) coins += GOAL_REWARD;
    return { ...goal, progress: Math.min(progress, definition.target), done };
  });
  let bonusPaid = daily.bonusPaid;
  if (!bonusPaid && goals.every((goal) => goal.done)) {
    coins += ALL_GOALS_BONUS;
    bonusPaid = true;
  }
  return { daily: { ...daily, goals, bonusPaid }, coins };
}

// ---------- Personalidade (RN12) ----------

export const TRAITS = ['brincalhao', 'guloso', 'dorminhoco', 'carinhoso', 'arrumado', 'comportado'] as const;
export type Trait = (typeof TRAITS)[number];

export const TRAIT_LABELS: Readonly<Record<Trait, string>> = {
  brincalhao: 'Brincalhão',
  guloso: 'Guloso',
  dorminhoco: 'Dorminhoco',
  carinhoso: 'Carinhoso',
  arrumado: 'Arrumadinho',
  comportado: 'Comportado',
};

const TRAIT_OF: Partial<Readonly<Record<GameEventType, Trait>>> = {
  brincar: 'brincalhao',
  refeicao: 'guloso',
  lanche: 'guloso',
  'luz-apagada': 'dorminhoco',
  carinho: 'carinhoso',
  banho: 'arrumado',
  limpar: 'arrumado',
  'bronca-certa': 'comportado',
};

export const MAX_TRAIT_GAIN_PER_DAY = 5;

export interface Personality {
  readonly values: Readonly<Record<Trait, number>>;
  readonly day: string;
  readonly gainedToday: Readonly<Record<Trait, number>>;
}

const zeroTraits = (): Record<Trait, number> =>
  Object.fromEntries(TRAITS.map((trait) => [trait, 0])) as Record<Trait, number>;

export function freshPersonality(now: number): Personality {
  return {
    values: Object.fromEntries(TRAITS.map((trait) => [trait, 50])) as Record<Trait, number>,
    day: localDateKey(now),
    gainedToday: zeroTraits(),
  };
}

/** Na virada do dia, traços que não foram estimulados voltam 1 ponto em direção a 50. */
export function rollPersonality(personality: Personality, now: number): Personality {
  const day = localDateKey(now);
  if (day === personality.day) return personality;
  const values = { ...personality.values };
  for (const trait of TRAITS) {
    if (personality.gainedToday[trait] === 0 && values[trait] !== 50) {
      values[trait] += values[trait] > 50 ? -1 : 1;
    }
  }
  return { values, day, gainedToday: zeroTraits() };
}

export function applyTrait(personality: Personality, event: GameEvent): Personality {
  const trait = TRAIT_OF[event.type];
  if (!trait || personality.gainedToday[trait] >= MAX_TRAIT_GAIN_PER_DAY) return personality;
  return {
    ...personality,
    values: { ...personality.values, [trait]: Math.min(100, personality.values[trait] + 1) },
    gainedToday: { ...personality.gainedToday, [trait]: personality.gainedToday[trait] + 1 },
  };
}

export function dominantTrait(personality: Personality): Trait | null {
  let best: Trait | null = null;
  let bestValue = 55;
  for (const trait of TRAITS) {
    if (personality.values[trait] > bestValue) {
      best = trait;
      bestValue = personality.values[trait];
    }
  }
  return best;
}

export const TRAIT_SPEECH: Readonly<Record<Trait, readonly string[]>> = {
  brincalhao: ['Bora jogar Chuva de Frutas?', 'Aposto que eu pego mais frutas que você!'],
  guloso: ['Já está na hora do lanche?', 'Sonhei com um sorvete gigante...'],
  dorminhoco: ['Uma sonequinha cairia bem...', 'Eu adoro a hora de dormir.'],
  carinhoso: ['Você é minha pessoa favorita!', 'Me dá um abraço?'],
  arrumado: ['Gosto de tudo limpinho!', 'Hoje eu tô cheiroso, viu?'],
  comportado: ['Eu me comportei direitinho hoje!', 'Prometo não fazer manha.'],
};

// ---------- Rotina (RN13) ----------

export const ROUTINE_MIN_VISITS = 3;

export function markVisit(hours: readonly number[], now: number): number[] {
  const next = hours.length === 24 ? [...hours] : new Array<number>(24).fill(0);
  const hour = new Date(now).getHours();
  next[hour] = (next[hour] ?? 0) + 1;
  return next;
}

/** As duas horas em que a Alice mais aparece, se já houver visitas suficientes. */
export function habitualHours(hours: readonly number[]): number[] {
  return hours
    .map((count, hour) => ({ count, hour }))
    .filter((item) => item.count >= ROUTINE_MIN_VISITS)
    .sort((a, b) => b.count - a.count)
    .slice(0, 2)
    .map((item) => item.hour);
}

// ---------- Favoritos (RN14) ----------

export const FAVORITE_MIN_TIMES = 3;

export function favoriteFood(events: readonly GameEvent[], now: number): string | null {
  const weekAgo = now - 7 * 86_400_000;
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.t < weekAgo || (event.type !== 'refeicao' && event.type !== 'lanche') || !event.detail) continue;
    counts.set(event.detail, (counts.get(event.detail) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = FAVORITE_MIN_TIMES - 1;
  for (const [food, count] of counts) {
    if (count > bestCount) {
      best = food;
      bestCount = count;
    }
  }
  return best;
}
