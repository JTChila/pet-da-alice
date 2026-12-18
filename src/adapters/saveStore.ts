// Porta de persistência e o adaptador de armazenamento local.
// No jogo final o adaptador troca para o plugin Preferences do Capacitor sem mexer no resto.

export interface SaveStore {
  load(): string | null;
  save(raw: string): boolean;
}

const KEY = 'pet-da-alice:save';

export class LocalSaveStore implements SaveStore {
  load(): string | null {
    try {
      return window.localStorage.getItem(KEY);
    } catch {
      return null;
    }
  }

  save(raw: string): boolean {
    try {
      window.localStorage.setItem(KEY, raw);
      return true;
    } catch {
      return false;
    }
  }
}
