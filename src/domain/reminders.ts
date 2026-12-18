// Planejamento das notificações (RN09): no máximo 3 por dia, nunca no horário de sono,
// só quando o pet vai precisar de algo. Puro e testável; quem agenda é o adaptador.

import { BALANCE } from './balance';
import { HOUR, MINUTE, inSleepWindow, type PetState, type TimeContext } from './pet';

export interface Reminder {
  readonly at: number;
  readonly title: string;
  readonly body: string;
}

export const MAX_REMINDERS = 3;

/** Empurra um horário que cairia no sono para 30 minutos depois do fim do sono. */
function outsideSleep(at: number, ctx: TimeContext): number {
  let t = at;
  for (let guard = 0; guard < 24 * 4 && inSleepWindow(ctx.minuteOfDay(t), ctx.sleepStart, ctx.sleepEnd); guard++) {
    t += 15 * MINUTE;
  }
  return t === at ? t : t + 30 * MINUTE;
}

export function planReminders(pet: PetState, name: string, now: number, ctx: TimeContext): Reminder[] {
  if (pet.hatchedAt === null || pet.fledAt !== null) return [];
  const plan: Reminder[] = [];

  const hungerHours = Math.max(0, (pet.stats.hunger - 30) / BALANCE.decayAwake.hunger);
  plan.push({
    at: outsideSleep(now + Math.max(hungerHours * HOUR, 30 * MINUTE), ctx),
    title: `${name} está com fome!`,
    body: 'Vem me dar uma comidinha?',
  });

  const funHours = Math.max(0, (pet.stats.happiness - 30) / BALANCE.decayAwake.happiness);
  plan.push({
    at: outsideSleep(now + Math.max(funHours * HOUR, HOUR), ctx),
    title: `${name} quer brincar`,
    body: 'Tô entediado... bora jogar Chuva de Frutas?',
  });

  plan.push({
    at: outsideSleep(pet.lastCareAt + 48 * HOUR, ctx),
    title: `${name} está com saudade`,
    body: 'Faz tempo que você não aparece. Vem me ver!',
  });

  return plan
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .filter((reminder, index, list) => index === 0 || reminder.at - list[index - 1]!.at >= HOUR)
    .slice(0, MAX_REMINDERS);
}
