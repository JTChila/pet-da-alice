// Painéis da parte de baixo da tela: Montar, Desenhar e Humor.
// Só desenham a interface e avisam a intenção; quem muda o estado é o main.

import { CATALOG, CATEGORIES, NONE, PALETTE, type Category } from '../domain/catalog';
import type { CustomPart, PetAppearance } from '../domain/appearance';
import { MOODS, MOOD_LABELS, type Mood } from '../domain/mood';
import { CUSTOM_SLOTS } from '../render/customSlots';

export interface PanelState {
  readonly appearance: PetAppearance;
  readonly customParts: readonly CustomPart[];
  readonly mood: Mood;
  readonly category: Category;
}

export interface PanelActions {
  selectCategory(category: Category): void;
  selectPart(category: Category, partId: string): void;
  setBodyColor(color: string): void;
  setDetailColor(color: string): void;
  surprise(): void;
  openDrawPad(category: Category): void;
  setMood(mood: Mood): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, selected: boolean, onClick: () => void, className = 'option'): HTMLButtonElement {
  const node = el('button', selected ? `${className} selected` : className, label);
  node.addEventListener('click', onClick);
  return node;
}

function swatchRow(title: string, current: string, onPick: (color: string) => void): HTMLElement {
  const row = el('div', 'color-row');
  row.append(el('span', 'row-title', title));
  const swatches = el('div', 'swatches');
  for (const color of PALETTE) {
    const swatch = el('button', color === current ? 'swatch selected' : 'swatch');
    swatch.style.background = color;
    swatch.setAttribute('aria-label', `${title} ${color}`);
    swatch.addEventListener('click', () => onPick(color));
    swatches.append(swatch);
  }
  row.append(swatches);
  return row;
}

export function renderBuildPanel(container: HTMLElement, state: PanelState, actions: PanelActions): void {
  const chips = el('div', 'chips');
  for (const category of CATEGORIES) {
    chips.append(
      button(CATALOG[category].label, category === state.category, () => actions.selectCategory(category), 'chip'),
    );
  }

  const definition = CATALOG[state.category];
  const current = state.appearance.parts[state.category];
  const options = el('div', 'options');
  if (!definition.required) {
    options.append(button('Nenhum', current === NONE, () => actions.selectPart(state.category, NONE)));
  }
  for (const option of definition.options) {
    options.append(button(option.label, current === option.id, () => actions.selectPart(state.category, option.id)));
  }
  for (const part of state.customParts.filter((item) => item.category === state.category)) {
    const thumb = el('button', current === part.id ? 'option thumb selected' : 'option thumb');
    const image = el('img');
    image.src = part.imageDataUrl;
    image.alt = 'Parte desenhada';
    thumb.append(image);
    thumb.addEventListener('click', () => actions.selectPart(state.category, part.id));
    options.append(thumb);
  }
  if (definition.drawable) {
    options.append(button('+ Desenhar', false, () => actions.openDrawPad(state.category), 'option draw'));
  }

  const surprise = button('Surpresa!', false, () => actions.surprise(), 'surprise');

  container.replaceChildren(
    chips,
    options,
    swatchRow('Corpo', state.appearance.bodyColor, (color) => actions.setBodyColor(color)),
    swatchRow('Detalhes', state.appearance.detailColor, (color) => actions.setDetailColor(color)),
    surprise,
  );
}

export function renderDrawPanel(container: HTMLElement, state: PanelState, actions: PanelActions): void {
  const intro = el('p', 'panel-text', 'Desenhe uma parte com o dedo e ela entra no seu pet, animada.');
  const buttons = el('div', 'options');
  for (const category of Object.keys(CUSTOM_SLOTS) as Category[]) {
    const slot = CUSTOM_SLOTS[category];
    if (!slot) continue;
    buttons.append(button(`Desenhar ${slot.label.toLowerCase()}`, false, () => actions.openDrawPad(category), 'option draw'));
  }
  const count = state.customParts.length;
  const gallery = el(
    'p',
    'panel-text muted',
    count === 0 ? 'Você ainda não desenhou nenhuma parte.' : `Você já desenhou ${count} ${count === 1 ? 'parte' : 'partes'}.`,
  );
  container.replaceChildren(intro, buttons, gallery);
}

export function renderMoodPanel(container: HTMLElement, state: PanelState, actions: PanelActions): void {
  const intro = el('p', 'panel-text', 'Veja como o pet reage. Toque nele para ele pular.');
  const buttons = el('div', 'options moods');
  for (const mood of MOODS) {
    buttons.append(button(MOOD_LABELS[mood], mood === state.mood, () => actions.setMood(mood), 'option mood'));
  }
  container.replaceChildren(intro, buttons);
}
