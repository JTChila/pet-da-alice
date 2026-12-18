// Loja de acessórios: comprados com moedas ganhas jogando, nunca com dinheiro (RN11).

export type AccessorySlot = 'cabeca' | 'rosto' | 'pescoco';

export interface Accessory {
  readonly id: string;
  readonly label: string;
  readonly slot: AccessorySlot;
  readonly price: number;
}

export const ACCESSORIES: readonly Accessory[] = [
  { id: 'laco', label: 'Laço', slot: 'cabeca', price: 30 },
  { id: 'chapeu', label: 'Chapéu de festa', slot: 'cabeca', price: 40 },
  { id: 'bone', label: 'Boné', slot: 'cabeca', price: 45 },
  { id: 'coroa', label: 'Coroa', slot: 'cabeca', price: 80 },
  { id: 'oculos', label: 'Óculos', slot: 'rosto', price: 35 },
  { id: 'oculos-sol', label: 'Óculos de sol', slot: 'rosto', price: 50 },
  { id: 'gravata', label: 'Gravatinha', slot: 'pescoco', price: 25 },
  { id: 'cachecol', label: 'Cachecol', slot: 'pescoco', price: 45 },
];

export const SLOT_LABELS: Readonly<Record<AccessorySlot, string>> = {
  cabeca: 'Cabeça',
  rosto: 'Rosto',
  pescoco: 'Pescoço',
};

export function findAccessory(id: string): Accessory | undefined {
  return ACCESSORIES.find((item) => item.id === id);
}

export const FOODS = {
  refeicao: [
    { id: 'arroz-feijao', label: 'Arroz e feijão' },
    { id: 'sopa', label: 'Sopinha' },
    { id: 'peixe', label: 'Peixinho' },
  ],
  lanche: [
    { id: 'maca', label: 'Maçã' },
    { id: 'biscoito', label: 'Biscoito' },
    { id: 'sorvete', label: 'Sorvete' },
  ],
} as const;

export function foodLabel(id: string): string {
  return [...FOODS.refeicao, ...FOODS.lanche].find((food) => food.id === id)?.label ?? id;
}
