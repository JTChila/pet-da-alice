// Atualização pelo próprio app. Consulta só a versão publicada no GitHub (nenhum dado do
// jogo sai do celular) e, no Android, baixa o APK e abre o instalador.

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNewer } from '../domain/version';

const REPO = 'JTChila/pet-da-alice';
const LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`;
export const APK_URL = `https://github.com/${REPO}/releases/latest/download/pet-da-alice.apk`;

interface UpdaterPlugin {
  downloadAndInstall(options: { url: string }): Promise<void>;
  addListener(event: 'progress', listener: (data: { percent: number }) => void): Promise<PluginListenerHandle>;
}

const Native = registerPlugin<UpdaterPlugin>('Updater');

export interface UpdateInfo {
  readonly tag: string;
}

export async function checkForUpdate(currentBuild: number): Promise<UpdateInfo | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(LATEST_API, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { tag_name?: unknown };
    const tag = typeof data.tag_name === 'string' ? data.tag_name : '';
    return isNewer(tag, currentBuild) ? { tag } : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export type InstallResult = { ok: true } | { ok: false; needsPermission: boolean; message: string };

export async function installUpdate(onProgress: (percent: number) => void): Promise<InstallResult> {
  if (!Capacitor.isNativePlatform()) {
    window.open(APK_URL, '_blank');
    return { ok: true };
  }
  const listener = await Native.addListener('progress', (data) => onProgress(data.percent));
  try {
    await Native.downloadAndInstall({ url: APK_URL });
    return { ok: true };
  } catch (error: unknown) {
    const code = (error as { code?: string }).code;
    const message = error instanceof Error ? error.message : 'Não consegui atualizar agora.';
    return { ok: false, needsPermission: code === 'PERMISSION', message };
  } finally {
    await listener.remove();
  }
}
