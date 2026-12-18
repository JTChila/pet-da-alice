import {
  CATALOG,
  CATEGORIES,
  CUSTOM_PREFIX,
  NONE,
  PALETTE,
  isValidPartId,
  type Category,
} from './catalog';

export interface CustomPart {
  readonly id: string;
  readonly category: Category;
  readonly imageDataUrl: string;
}

export interface PetAppearance {
  readonly name: string;
  readonly parts: Readonly<Record<Category, string>>;
  readonly bodyColor: string;
  readonly detailColor: string;
}

export const NAME_MAX_LENGTH = 20;
export const DEFAULT_NAME = 'Bichinho';

export function defaultAppearance(): PetAppearance {
  return {
    name: DEFAULT_NAME,
    parts: {
      body: 'redondo',
      head: 'redonda',
      ears: 'gato',
      horns: NONE,
      wings: NONE,
      eyes: 'brilhante',
      mouth: 'sorriso',
      tail: 'gato',
      feet: 'patinhas',
      pattern: NONE,
    },
    bodyColor: PALETTE[0],
    detailColor: PALETTE[1],
  };
}

export function normalizeName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX_LENGTH);
  return cleaned.length > 0 ? cleaned : DEFAULT_NAME;
}

export function withName(appearance: PetAppearance, raw: string): PetAppearance {
  return { ...appearance, name: normalizeName(raw) };
}

export function withPart(
  appearance: PetAppearance,
  category: Category,
  partId: string,
  customIds: ReadonlySet<string>,
): PetAppearance {
  if (!isValidPartId(category, partId, customIds)) {
    throw new Error(`Parte inválida para ${category}: ${partId}`);
  }
  return { ...appearance, parts: { ...appearance.parts, [category]: partId } };
}

export function withColors(
  appearance: PetAppearance,
  colors: { bodyColor?: string; detailColor?: string },
): PetAppearance {
  return {
    ...appearance,
    bodyColor: colors.bodyColor ?? appearance.bodyColor,
    detailColor: colors.detailColor ?? appearance.detailColor,
  };
}

/** Sorteio de aparência. Recebe o gerador para ser testável e reproduzível. */
export function randomAppearance(current: PetAppearance, random: () => number): PetAppearance {
  const pick = <T>(items: readonly T[]): T => {
    const item = items[Math.floor(random() * items.length)];
    if (item === undefined) throw new Error('Lista vazia no sorteio');
    return item;
  };
  const parts = {} as Record<Category, string>;
  for (const category of CATEGORIES) {
    const definition = CATALOG[category];
    const ids = definition.options.map((option) => option.id);
    // Opcionais têm 1 chance em 3 de ficar sem a parte.
    parts[category] = !definition.required && random() < 0.33 ? NONE : pick(ids);
  }
  return { ...current, parts, bodyColor: pick(PALETTE), detailColor: pick(PALETTE) };
}

export function newCustomPartId(random: () => number): string {
  return `${CUSTOM_PREFIX}${Date.now().toString(36)}${Math.floor(random() * 1e6).toString(36)}`;
}

// Persistência com versão, para atualizações não apagarem o pet (RNF05).
export const SAVE_VERSION = 1;

export interface SaveData {
  readonly version: number;
  readonly appearance: PetAppearance;
  readonly customParts: readonly CustomPart[];
}

export function serialize(appearance: PetAppearance, customParts: readonly CustomPart[]): string {
  const data: SaveData = { version: SAVE_VERSION, appearance, customParts };
  return JSON.stringify(data);
}

/** Lê o save; qualquer dado inválido cai para o padrão em vez de quebrar o app. */
export function deserialize(raw: string | null): { appearance: PetAppearance; customParts: CustomPart[] } {
  const fallback = { appearance: defaultAppearance(), customParts: [] as CustomPart[] };
  if (!raw) return fallback;
  try {
    const data = JSON.parse(raw) as Partial<SaveData>;
    if (data.version !== SAVE_VERSION || !data.appearance) return fallback;
    const customParts = (data.customParts ?? []).filter(
      (part): part is CustomPart =>
        typeof part?.id === 'string' &&
        typeof part.imageDataUrl === 'string' &&
        (CATEGORIES as readonly string[]).includes(part.category),
    );
    const customIds = new Set(customParts.map((part) => part.id));
    let appearance = withName(defaultAppearance(), data.appearance.name ?? DEFAULT_NAME);
    appearance = withColors(appearance, {
      bodyColor: data.appearance.bodyColor ?? appearance.bodyColor,
      detailColor: data.appearance.detailColor ?? appearance.detailColor,
    });
    for (const category of CATEGORIES) {
      const id = data.appearance.parts?.[category];
      if (typeof id === 'string' && isValidPartId(category, id, customIds)) {
        appearance = withPart(appearance, category, id, customIds);
      }
    }
    return { appearance, customParts };
  } catch {
    return fallback;
  }
}
