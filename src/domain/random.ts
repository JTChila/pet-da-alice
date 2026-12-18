// Gerador pseudoaleatório determinístico (Park-Miller). Guardar a semente no estado
// mantém a simulação reproduzível: mesmo estado, mesmo resultado.

export function nextRandom(seed: number): { value: number; seed: number } {
  const next = (Math.max(1, seed) * 16807) % 2147483647;
  return { value: (next - 1) / 2147483646, seed: next };
}

/** Hash simples de texto para sementes (por exemplo, a data do dia). */
export function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483646 || 1;
}
