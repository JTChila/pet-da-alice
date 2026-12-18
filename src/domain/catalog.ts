// Catálogo de partes do pet. Partes são dados, não código (RN17):
// adicionar uma opção nova é incluir uma entrada aqui e o desenho correspondente.

export const CATEGORIES = [
  'body',
  'head',
  'ears',
  'horns',
  'wings',
  'eyes',
  'mouth',
  'tail',
  'feet',
  'pattern',
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface PartOption {
  readonly id: string;
  readonly label: string;
}

export interface CategoryDefinition {
  readonly category: Category;
  readonly label: string;
  readonly required: boolean;
  readonly options: readonly PartOption[];
  /** Se a Alice pode desenhar uma parte própria nesta categoria. */
  readonly drawable: boolean;
}

export const NONE = 'nenhum';
export const CUSTOM_PREFIX = 'custom:';

export const CATALOG: Readonly<Record<Category, CategoryDefinition>> = {
  body: {
    category: 'body',
    label: 'Corpo',
    required: true,
    drawable: false,
    options: [
      { id: 'redondo', label: 'Redondo' },
      { id: 'gota', label: 'Gota' },
      { id: 'fofo', label: 'Fofinho' },
    ],
  },
  head: {
    category: 'head',
    label: 'Cabeça',
    required: true,
    drawable: false,
    options: [
      { id: 'redonda', label: 'Redonda' },
      { id: 'larga', label: 'Larga' },
      { id: 'quadradinha', label: 'Quadradinha' },
    ],
  },
  ears: {
    category: 'ears',
    label: 'Orelhas',
    required: false,
    drawable: true,
    options: [
      { id: 'gato', label: 'Gato' },
      { id: 'coelho', label: 'Coelho' },
      { id: 'urso', label: 'Urso' },
    ],
  },
  horns: {
    category: 'horns',
    label: 'Chifres',
    required: false,
    drawable: true,
    options: [
      { id: 'unicornio', label: 'Unicórnio' },
      { id: 'chifrinhos', label: 'Chifrinhos' },
      { id: 'antenas', label: 'Antenas' },
    ],
  },
  wings: {
    category: 'wings',
    label: 'Asas',
    required: false,
    drawable: true,
    options: [
      { id: 'anjo', label: 'Anjo' },
      { id: 'morcego', label: 'Morcego' },
      { id: 'borboleta', label: 'Borboleta' },
    ],
  },
  eyes: {
    category: 'eyes',
    label: 'Olhos',
    required: true,
    drawable: false,
    options: [
      { id: 'bolinha', label: 'Bolinha' },
      { id: 'brilhante', label: 'Brilhante' },
      { id: 'sonolento', label: 'Preguiça' },
    ],
  },
  mouth: {
    category: 'mouth',
    label: 'Boca',
    required: true,
    drawable: false,
    options: [
      { id: 'sorriso', label: 'Sorriso' },
      { id: 'dentinho', label: 'Dentinho' },
      { id: 'gatinho', label: 'Gatinho' },
    ],
  },
  tail: {
    category: 'tail',
    label: 'Rabo',
    required: false,
    drawable: true,
    options: [
      { id: 'gato', label: 'Gato' },
      { id: 'pompom', label: 'Pompom' },
      { id: 'raposa', label: 'Raposa' },
    ],
  },
  feet: {
    category: 'feet',
    label: 'Patas',
    required: true,
    drawable: false,
    options: [
      { id: 'patinhas', label: 'Patinhas' },
      { id: 'compridas', label: 'Compridas' },
      { id: 'cascos', label: 'Casquinhos' },
    ],
  },
  pattern: {
    category: 'pattern',
    label: 'Padrão',
    required: false,
    drawable: false,
    options: [
      { id: 'manchas', label: 'Manchas' },
      { id: 'listras', label: 'Listras' },
      { id: 'bolinhas', label: 'Bolinhas' },
    ],
  },
};

export const PALETTE = [
  '#f6c445',
  '#f28c8c',
  '#8fd18b',
  '#7fb8f0',
  '#c49bf2',
  '#f5a25d',
  '#ffffff',
  '#b8865b',
  '#8a8f98',
] as const;

export function isCustomPartId(id: string): boolean {
  return id.startsWith(CUSTOM_PREFIX);
}

export function isValidPartId(category: Category, id: string, customIds: ReadonlySet<string>): boolean {
  const definition = CATALOG[category];
  if (id === NONE) return !definition.required;
  if (isCustomPartId(id)) return definition.drawable && customIds.has(id);
  return definition.options.some((option) => option.id === id);
}
