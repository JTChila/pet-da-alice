// Humor do pet e a expressão que ele produz. Na prova de conceito o humor é
// escolhido manualmente; no jogo ele virá dos indicadores (fome, energia...).

export const MOODS = ['feliz', 'fome', 'sono', 'bravo'] as const;
export type Mood = (typeof MOODS)[number];

export type EyeState = 'aberto' | 'fechado' | 'feliz' | 'bravo';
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
};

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
  }
}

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
