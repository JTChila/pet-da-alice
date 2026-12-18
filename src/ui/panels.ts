// Painéis da parte de baixo da tela. Só desenham e avisam a intenção; quem muda o estado é o main.

import { CATALOG, CATEGORIES, NONE, PALETTE, type Category } from '../domain/catalog';
import type { GameState } from '../domain/game';
import { curiosityOfDay } from '../domain/game';
import { GOAL_POOL, TRAITS, TRAIT_LABELS, dominantTrait, localDateKey } from '../domain/progress';
import { ACCESSORIES, SLOT_LABELS, type AccessorySlot } from '../domain/shop';
import { MOOD_LABELS, type Mood } from '../domain/mood';
import { button, el } from './dom';

export type CareKey = 'comer' | 'banho' | 'limpar' | 'carinho' | 'brincar' | 'luz' | 'remedio' | 'bronca';

export interface PanelView {
  readonly game: GameState;
  readonly now: number;
  readonly mood: Mood;
  readonly category: Category;
  readonly canAct: boolean;
  readonly canPlay: boolean;
}

export interface PanelActions {
  care(key: CareKey): void;
  selectCategory(category: Category): void;
  selectPart(category: Category, partId: string): void;
  setBodyColor(color: string): void;
  setDetailColor(color: string): void;
  surprise(): void;
  openDrawPad(category: Category): void;
  buy(id: string): void;
  equip(id: string): void;
  unequip(slot: AccessorySlot): void;
  readCuriosity(): void;
}

const CARE_BUTTONS: readonly { key: CareKey; icon: string; label: string }[] = [
  { key: 'comer', icon: '🍽️', label: 'Comer' },
  { key: 'banho', icon: '🛁', label: 'Banho' },
  { key: 'limpar', icon: '🧹', label: 'Limpar' },
  { key: 'carinho', icon: '💕', label: 'Carinho' },
  { key: 'brincar', icon: '🎮', label: 'Brincar' },
  { key: 'luz', icon: '💡', label: 'Luz' },
  { key: 'remedio', icon: '💊', label: 'Remédio' },
  { key: 'bronca', icon: '☝️', label: 'Bronca' },
];

export function renderCarePanel(container: HTMLElement, view: PanelView, actions: PanelActions): void {
  const status = el('p', 'panel-text status-line');
  const trait = dominantTrait(view.game.personality);
  status.textContent = `${MOOD_LABELS[view.mood]}${trait ? ` · jeitinho ${TRAIT_LABELS[trait].toLowerCase()}` : ''}`;

  const grid = el('div', 'care-grid');
  for (const item of CARE_BUTTONS) {
    const disabled = !view.canAct || (item.key === 'brincar' && !view.canPlay);
    const label = item.key === 'luz' ? (view.game.pet.lightsOff ? 'Acender' : 'Apagar') : item.label;
    const icon = item.key === 'luz' ? (view.game.pet.lightsOff ? '☀️' : '🌙') : item.icon;
    const node = button('', () => actions.care(item.key), 'care-button', disabled);
    node.append(el('span', 'care-icon', icon), el('span', 'care-label', label));
    if (item.key === 'limpar' && view.game.pet.poops > 0) node.classList.add('attention');
    if (item.key === 'remedio' && view.game.pet.sick) node.classList.add('attention');
    if (item.key === 'bronca' && view.mood === 'manha') node.classList.add('attention');
    if (item.key === 'luz' && view.mood === 'sono' && !view.game.pet.lightsOff) node.classList.add('attention');
    if (item.key === 'comer' && view.mood === 'fome') node.classList.add('attention');
    if (item.key === 'banho' && view.game.pet.stats.hygiene < 30) node.classList.add('attention');
    grid.append(node);
  }
  container.replaceChildren(status, grid);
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

export function renderBuildPanel(container: HTMLElement, view: PanelView, actions: PanelActions): void {
  const { appearance, customParts } = view.game;
  const chips = el('div', 'chips');
  for (const category of CATEGORIES) {
    chips.append(
      button(CATALOG[category].label, () => actions.selectCategory(category), category === view.category ? 'chip selected' : 'chip'),
    );
  }

  const definition = CATALOG[view.category];
  const current = appearance.parts[view.category];
  const options = el('div', 'options');
  if (!definition.required) {
    options.append(button('Nenhum', () => actions.selectPart(view.category, NONE), current === NONE ? 'option selected' : 'option'));
  }
  for (const option of definition.options) {
    options.append(
      button(option.label, () => actions.selectPart(view.category, option.id), current === option.id ? 'option selected' : 'option'),
    );
  }
  for (const part of customParts.filter((item) => item.category === view.category)) {
    const thumb = el('button', current === part.id ? 'option thumb selected' : 'option thumb');
    const image = el('img');
    image.src = part.imageDataUrl;
    image.alt = 'Parte desenhada';
    thumb.append(image);
    thumb.addEventListener('click', () => actions.selectPart(view.category, part.id));
    options.append(thumb);
  }
  if (definition.drawable) options.append(button('+ Desenhar', () => actions.openDrawPad(view.category), 'option draw'));

  container.replaceChildren(
    chips,
    options,
    swatchRow('Corpo', appearance.bodyColor, (color) => actions.setBodyColor(color)),
    swatchRow('Detalhes', appearance.detailColor, (color) => actions.setDetailColor(color)),
    button('Surpresa!', () => actions.surprise(), 'surprise'),
  );
}

export function renderShopPanel(container: HTMLElement, view: PanelView, actions: PanelActions): void {
  const { coins, owned, equipped } = view.game;
  const intro = el('p', 'panel-text', `Você tem 🪙 ${coins}. Ganhe moedas cumprindo as metas do dia e jogando.`);
  const list = el('div', 'shop-list');
  for (const item of ACCESSORIES) {
    const row = el('div', 'shop-item');
    const info = el('div', 'shop-info');
    info.append(el('strong', undefined, item.label), el('span', 'muted', `${SLOT_LABELS[item.slot]} · 🪙 ${item.price}`));
    row.append(info);
    if (!owned.includes(item.id)) {
      row.append(button('Comprar', () => actions.buy(item.id), 'option small', coins < item.price));
    } else if (equipped[item.slot] === item.id) {
      row.append(button('Tirar', () => actions.unequip(item.slot), 'option small selected'));
    } else {
      row.append(button('Usar', () => actions.equip(item.id), 'option small'));
    }
    list.append(row);
  }
  container.replaceChildren(intro, list);
}

export function renderDayPanel(container: HTMLElement, view: PanelView, actions: PanelActions): void {
  const { daily, curiosityReadDay, personality } = view.game;
  const goalsTitle = el('h3', 'section-title', 'Metas de hoje');
  const goals = el('div', 'goal-list');
  for (const goal of daily.goals) {
    const definition = GOAL_POOL.find((item) => item.id === goal.id);
    if (!definition) continue;
    const row = el('div', goal.done ? 'goal done' : 'goal');
    const label = el('span', 'goal-label', `${goal.done ? '✅' : '⬜'} ${definition.label}`);
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${Math.round((goal.progress / definition.target) * 100)}%`;
    bar.append(fill);
    row.append(label, bar);
    goals.append(row);
  }
  const reward = el('p', 'panel-text muted', 'Cada meta vale 🪙 10. Cumprindo as três, ganha mais 🪙 10.');

  const curiosityTitle = el('h3', 'section-title', 'Curiosidade do dia');
  const read = curiosityReadDay === localDateKey(view.now);
  const curiosity = read
    ? el('p', 'curiosity', curiosityOfDay(view.now))
    : button('Descobrir a curiosidade de hoje', () => actions.readCuriosity(), 'option draw wide');

  const traitTitle = el('h3', 'section-title', 'Jeitinho do seu pet');
  const traits = el('div', 'trait-list');
  for (const trait of TRAITS) {
    const row = el('div', 'trait');
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill trait-fill');
    fill.style.width = `${personality.values[trait]}%`;
    bar.append(fill);
    row.append(el('span', 'trait-label', TRAIT_LABELS[trait]), bar);
    traits.append(row);
  }
  const traitNote = el('p', 'panel-text muted', 'O jeitinho muda devagar, conforme você cuida dele.');

  container.replaceChildren(goalsTitle, goals, reward, curiosityTitle, curiosity, traitTitle, traits, traitNote);
}
