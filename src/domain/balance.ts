// Balanceamento do jogo num lugar só, para calibrar no playtest sem mexer nas regras.
// Taxas em pontos por hora de jogo.

export const BALANCE = {
  decayAwake: { hunger: 8, happiness: 6, energy: 4, hygiene: 5 },
  /** Felicidade cai mais rápido quando o pet está com fome ou sujo. */
  extraSadnessWhenNeglected: 4,
  sleepFactor: 0.25,
  energyGainSleeping: 15,
  energyGainRestless: 5,
  hygieneLossPerPoop: 4,
  healthLossWhenNeglected: 6,
  healthLossPerPoopAbove2: 3,
  healthRecovery: 2,
  sickEnergyFactor: 2,

  absenceFloor: 15,
  sickBelowHealth: 30,
  neglectThreshold: 20,

  poopAfterMealMinutes: 120,
  maxPoops: 4,
  fleeAfterHours: 72,
  reunionMinHours: 4,
  reunionMaxHours: 24,
  maxCatchUpDays: 30,

  misbehaveChancePerMinute: 1 / 200,
  misbehaveDurationMinutes: 30,
  angryMinutes: 2,

  stages: { eggMinutes: 2, babyHours: 24, childHours: 96 },

  meal: { hunger: 40, refuseAbove: 90 },
  snack: { hunger: 10, happiness: 10, tooManyInTwoHours: 3, healthPenalty: 10 },
  bath: { happiness: 5 },
  clean: { hygiene: 10 },
  cuddle: { happiness: 8 },
  medicine: { minHealth: 60, unneededHappinessPenalty: 10 },
  scold: { unfairHappinessPenalty: 15 },
  play: { energyCost: 15, minEnergy: 15, baseHappiness: 5, maxHappiness: 25 },
  rescue: { stats: 50 },
  favoriteBonus: 5,
} as const;
