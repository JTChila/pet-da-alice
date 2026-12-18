// Janelas sobre o jogo: cardápio, resgate, resultado do mini-jogo e área dos pais.

import { FOODS, foodLabel } from '../domain/shop';
import type { FoodKind } from '../domain/pet';
import { isValidPin, type Settings } from '../domain/game';
import { button, byId, el } from './dom';

function open(title: string, ...content: HTMLElement[]): () => void {
  const layer = byId<HTMLDivElement>('modal');
  const card = el('div', 'modal-card');
  card.append(el('h2', 'modal-title', title), ...content);
  layer.replaceChildren(card);
  layer.classList.remove('hidden');
  return () => {
    layer.classList.add('hidden');
    layer.replaceChildren();
  };
}

export function openFoodMenu(favorite: string | null, onPick: (kind: FoodKind, food: string) => void): void {
  let close = () => {};
  const section = (title: string, kind: FoodKind) => {
    const wrap = el('div', 'food-group');
    wrap.append(el('span', 'row-title', title));
    const row = el('div', 'options');
    for (const food of FOODS[kind]) {
      const label = `${food.label}${food.id === favorite ? ' ⭐' : ''}`;
      row.append(
        button(label, () => {
          close();
          onPick(kind, food.id);
        }),
      );
    }
    wrap.append(row);
    return wrap;
  };
  const hint = el(
    'p',
    'panel-text muted',
    favorite ? `⭐ é a favorita: ${foodLabel(favorite)}.` : 'Refeição mata a fome. Lanche alegra, mas doce demais dá dor de barriga.',
  );
  close = open(
    'O que vamos comer?',
    section('Refeição', 'refeicao'),
    section('Lanche', 'lanche'),
    hint,
    button('Voltar', () => close(), 'ghost'),
  );
}

export function openRescue(name: string, onFound: () => void): void {
  let close = () => {};
  const spots = ['🌳 Árvore', '🪨 Pedra', '🌸 Arbusto', '🏠 Casinha'];
  const hidden = Math.floor(Math.random() * spots.length);
  const feedback = el('p', 'panel-text', 'Onde será que ele está?');
  const grid = el('div', 'care-grid two');
  spots.forEach((spot, index) => {
    const node = button(spot, () => {
      if (index === hidden) {
        close();
        onFound();
      } else {
        node.disabled = true;
        feedback.textContent = 'Não está aqui... tenta outro lugar!';
      }
    }, 'option big');
    grid.append(node);
  });
  const note = el(
    'p',
    'note',
    `Bilhete: "Fiquei muito tempo sozinho e fui dar uma volta. Vem me procurar? Assinado: ${name}"`,
  );
  close = open(`${name} fugiu!`, note, feedback, grid);
}

export function openResult(score: number, coins: number, said: string, onClose: () => void): void {
  let close = () => {};
  close = open(
    score >= 15 ? 'Mandou bem!' : 'Fim de jogo!',
    el('p', 'big-number', `${score} pontos`),
    el('p', 'panel-text', coins > 0 ? `Você ganhou 🪙 ${coins}.` : said),
    button('Voltar', () => {
      close();
      onClose();
    }, 'primary'),
  );
}

export function openInfo(title: string, text: string): void {
  let close = () => {};
  close = open(title, el('p', 'panel-text', text), button('Ok', () => close(), 'primary'));
}

// ---------- Área dos pais ----------

export interface ParentHandlers {
  readonly settings: Settings;
  readonly soundOn: boolean;
  readonly version: string;
  checkUpdate(): void;
  setPin(pin: string): void;
  save(settings: Partial<Settings>, soundOn: boolean): void;
  reset(): void;
}

const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const fromTime = (value: string, fallback: number) => {
  const [h, m] = value.split(':').map(Number);
  return h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m) ? fallback : h * 60 + m;
};

function pinInput(placeholder: string): HTMLInputElement {
  const input = el('input', 'pin-input');
  input.type = 'password';
  input.inputMode = 'numeric';
  input.maxLength = 4;
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  return input;
}

export function openParents(handlers: ParentHandlers): void {
  let close = () => {};
  const error = el('p', 'error');

  if (!handlers.settings.pin) {
    const first = pinInput('Novo PIN (4 números)');
    const second = pinInput('Repita o PIN');
    close = open(
      'Área dos pais',
      el('p', 'panel-text', 'Crie um PIN para proteger as configurações.'),
      first,
      second,
      error,
      button('Criar PIN', () => {
        if (!isValidPin(first.value)) error.textContent = 'O PIN precisa ter 4 números.';
        else if (first.value !== second.value) error.textContent = 'Os dois PINs não são iguais.';
        else {
          handlers.setPin(first.value);
          close();
          openSettings(handlers);
        }
      }, 'primary'),
      button('Cancelar', () => close(), 'ghost'),
    );
    return;
  }

  const input = pinInput('PIN');
  close = open(
    'Área dos pais',
    input,
    error,
    button('Entrar', () => {
      if (input.value === handlers.settings.pin) {
        close();
        openSettings(handlers);
      } else {
        error.textContent = 'PIN incorreto.';
        input.value = '';
      }
    }, 'primary'),
    button('Cancelar', () => close(), 'ghost'),
  );
}

function toggle(label: string, checked: boolean): { row: HTMLElement; input: HTMLInputElement } {
  const row = el('label', 'toggle-row');
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  row.append(el('span', undefined, label), input);
  return { row, input };
}

function openSettings(handlers: ParentHandlers): void {
  let close = () => {};
  const s = handlers.settings;
  const start = el('input', 'time-input');
  start.type = 'time';
  start.value = toTime(s.sleepStart);
  const end = el('input', 'time-input');
  end.type = 'time';
  end.value = toTime(s.sleepEnd);
  const sleepRow = el('div', 'time-row');
  sleepRow.append(el('span', undefined, 'Dorme às'), start, el('span', undefined, 'acorda às'), end);

  const notifications = toggle('Notificações', s.notifications);
  const sound = toggle('Sons', handlers.soundOn);
  const testMode = toggle('Modo teste (tempo 60x mais rápido)', s.testMode);

  const confirmReset = button('Toque de novo para apagar tudo', () => {
    handlers.reset();
    close();
  }, 'danger hidden');
  const reset = button('Recomeçar do zero', () => {
    reset.classList.add('hidden');
    confirmReset.classList.remove('hidden');
  }, 'ghost');

  close = open(
    'Configurações',
    el('span', 'row-title', 'Horário de sono'),
    sleepRow,
    notifications.row,
    sound.row,
    testMode.row,
    el(
      'p',
      'panel-text muted',
      'Nenhum dado do jogo sai do celular. A internet só é usada para ver se existe versão nova. Sem anúncios e sem compras.',
    ),
    button(`Versão ${handlers.version} · procurar atualização`, () => {
      close();
      handlers.checkUpdate();
    }, 'ghost'),
    button('Salvar', () => {
      handlers.save(
        {
          sleepStart: fromTime(start.value, s.sleepStart),
          sleepEnd: fromTime(end.value, s.sleepEnd),
          notifications: notifications.input.checked,
          testMode: testMode.input.checked,
        },
        sound.input.checked,
      );
      close();
    }, 'primary'),
    reset,
    confirmReset,
  );
}
