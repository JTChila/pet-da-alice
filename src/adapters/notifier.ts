// Adaptador de notificações locais. No navegador não faz nada; no Android usa o plugin oficial.
// Notificação é bônus: qualquer falha é ignorada e o jogo segue funcionando.

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder } from '../domain/reminders';

export class Notifier {
  private readonly native = Capacitor.isNativePlatform();

  async requestPermission(): Promise<void> {
    if (!this.native) return;
    try {
      await LocalNotifications.requestPermissions();
    } catch {
      // Sem permissão, o jogo funciona igual.
    }
  }

  async replace(reminders: readonly Reminder[]): Promise<void> {
    if (!this.native) return;
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({ notifications: pending.notifications.map((item) => ({ id: item.id })) });
      }
      if (reminders.length === 0) return;
      await LocalNotifications.schedule({
        notifications: reminders.map((reminder, index) => ({
          id: index + 1,
          title: reminder.title,
          body: reminder.body,
          schedule: { at: new Date(reminder.at) },
        })),
      });
    } catch {
      // Ignorado de propósito (RNF: notificação nunca é obrigatória).
    }
  }
}
