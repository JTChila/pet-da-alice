import type { Category } from '../domain/catalog';

/**
 * Como uma parte desenhada pela Alice encaixa no esqueleto.
 * `base` é o lado do desenho que gruda no corpo; o editor mostra essa borda como guia.
 */
export interface CustomSlot {
  readonly label: string;
  readonly size: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly base: 'bottom' | 'left' | 'right';
  readonly hint: string;
}

export const CUSTOM_SLOTS: Partial<Readonly<Record<Category, CustomSlot>>> = {
  ears: {
    label: 'Orelha',
    size: 100,
    anchorX: 0.5,
    anchorY: 1,
    base: 'bottom',
    hint: 'Desenhe a orelha esquerda. A base encosta na linha de baixo.',
  },
  horns: {
    label: 'Chifre',
    size: 116,
    anchorX: 0.5,
    anchorY: 1,
    base: 'bottom',
    hint: 'Desenhe o que fica no topo da cabeça. A base encosta na linha de baixo.',
  },
  wings: {
    label: 'Asa',
    size: 150,
    anchorX: 0,
    anchorY: 0.5,
    base: 'left',
    hint: 'Desenhe a asa direita. A base encosta na linha da esquerda.',
  },
  tail: {
    label: 'Rabo',
    size: 140,
    anchorX: 1,
    anchorY: 0.5,
    base: 'right',
    hint: 'Desenhe o rabo saindo para a esquerda. A base encosta na linha da direita.',
  },
};
