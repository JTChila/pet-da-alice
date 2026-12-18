// Humor do pet, derivado do estado, e a expressão que ele produz no rosto.

import { isAsleep, type PetState, type TimeContext } from './pet';

export const MOODS = ['feliz', 'fome', 'sono', 'bravo', 'doente', 'sujo', 'cansado', 'triste', 'manha'] as const;
export type Mood = (typeof MOODS)[number];

export type EyeState = 'aberto' | 'fechado' | 'feliz' | 'bravo' | 'cansado';
export type MouthState = 'sorriso' | 'aberta' | 'triste' | 'neutra';

export interface Expression {
  readonly eyes: EyeState;
  readonly mouth: MouthState;
  /** Velocidade relativa da animação: 1 = normal. */
  readonly energy: number;
}

export const MOOD_LABELS: Readonly<Record<Mood, string>> = {
  feliz: 'Feliz',
  fome: 'Com fome',
  sono: 'Dormindo',
  bravo: 'Bravo',
  doente: 'Doente',
  sujo: 'Sujinho',
  cansado: 'Cansado',
  triste: 'Triste',
  manha: 'Fazendo manha',
};

/** Ordem de prioridade: o que mais precisa de atenção aparece primeiro. */
export function deriveMood(pet: PetState, now: number, ctx: TimeContext): Mood {
  if (pet.hatchedAt === null || pet.fledAt !== null) return 'feliz';
  if (isAsleep(pet, now, ctx)) return 'sono';
  if (pet.sick) return 'doente';
  if (pet.angryUntil !== null && now < pet.angryUntil) return 'bravo';
  if (pet.misbehavingUntil !== null && now < pet.misbehavingUntil) return 'manha';
  const s = pet.stats;
  if (s.hunger < 30) return 'fome';
  if (s.hygiene < 30 || pet.poops >= 2) return 'sujo';
  if (s.energy < 20) return 'cansado';
  if (s.happiness < 30) return 'triste';
  return 'feliz';
}

export function expressionFor(mood: Mood): Expression {
  switch (mood) {
    case 'feliz':
      return { eyes: 'aberto', mouth: 'sorriso', energy: 1 };
    case 'fome':
      return { eyes: 'aberto', mouth: 'aberta', energy: 0.7 };
    case 'sono':
      return { eyes: 'fechado', mouth: 'neutra', energy: 0.35 };
    case 'bravo':
      return { eyes: 'bravo', mouth: 'triste', energy: 1.3 };
    case 'manha':
      return { eyes: 'bravo', mouth: 'neutra', energy: 1.1 };
    case 'doente':
      return { eyes: 'cansado', mouth: 'triste', energy: 0.4 };
    case 'sujo':
      return { eyes: 'aberto', mouth: 'neutra', energy: 0.8 };
    case 'cansado':
      return { eyes: 'cansado', mouth: 'neutra', energy: 0.5 };
    case 'triste':
      return { eyes: 'aberto', mouth: 'triste', energy: 0.6 };
  }
}

/** Fala espontânea para cada humor, para a criança entender o que o pet precisa. */
export const MOOD_SPEECH: Readonly<Record<Mood, readonly string[]>> = {
  feliz: ['Oi! Bora brincar?', 'Eu gosto muito de você!', 'Que dia legal!', 'Me faz um carinho?'],
  fome: ['Tô com fome...', 'Minha barriga tá roncando!', 'Tem comida aí?'],
  sono: ['Zzz...', 'Zzz... apaga a luz pra mim?'],
  bravo: ['Hunf!', 'Tô bravo!'],
  manha: ['Não quero nada!', 'Hunf! Tô de manha.'],
  doente: ['Tô dodói...', 'Preciso de remédio...'],
  sujo: ['Eca, tô sujinho!', 'Hora do banho?', 'Tem cocô aqui!'],
  cansado: ['Tô cansadinho...', 'Bocejo... apaga a luz?'],
  triste: ['Tô tristinho...', 'Brinca comigo?'],
};

/**
 * Piscar: dado o tempo em segundos, diz se o olho está fechado agora.
 * Pisca por 0,12 s a cada ciclo de 3,7 s, com uma piscada dupla de vez em quando.
 */
export function isBlinking(seconds: number): boolean {
  const cycle = 3.7;
  const phase = seconds % cycle;
  const cycleIndex = Math.floor(seconds / cycle);
  const blink = phase < 0.12;
  const doubleBlink = cycleIndex % 3 === 2 && phase > 0.24 && phase < 0.36;
  return blink || doubleBlink;
}
