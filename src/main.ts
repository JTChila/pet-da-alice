import { Application, Texture } from 'pixi.js';
import './style.css';
import type { Category } from './domain/catalog';
import {
  deserialize,
  newCustomPartId,
  randomAppearance,
  serialize,
  withColors,
  withName,
  withPart,
  type CustomPart,
  type PetAppearance,
} from './domain/appearance';
import type { Mood } from './domain/mood';
import { LocalSaveStore } from './adapters/saveStore';
import { PetRig } from './render/petRig';
import { DrawPad } from './ui/drawPad';
import { renderBuildPanel, renderDrawPanel, renderMoodPanel, type PanelActions } from './ui/panels';
import { FpsMeter } from './ui/fpsMeter';

type Tab = 'montar' | 'desenhar' | 'humor';

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemento #${id} não encontrado`);
  return node as T;
}

async function loadTexture(dataUrl: string): Promise<Texture> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  return Texture.from(image);
}

async function start(): Promise<void> {
  const stage = byId<HTMLDivElement>('stage');
  const panel = byId<HTMLElement>('panel');
  const nameInput = byId<HTMLInputElement>('pet-name');
  const fpsBadge = byId<HTMLButtonElement>('fps');
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tab]'));

  const store = new LocalSaveStore();
  const loaded = deserialize(store.load());
  let appearance: PetAppearance = loaded.appearance;
  let customParts: CustomPart[] = loaded.customParts;
  let mood: Mood = 'feliz';
  let category: Category = 'body';
  let tab: Tab = 'montar';
  const textures = new Map<string, Texture>();

  const app = new Application();
  await app.init({
    resizeTo: stage,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  stage.append(app.canvas);

  const rig = new PetRig();
  app.stage.addChild(rig.view);

  const layout = () => {
    const width = app.screen.width;
    const height = app.screen.height;
    const scale = Math.min(width / 420, height / 470, 1.4);
    rig.view.scale.set(scale);
    rig.view.position.set(width / 2, height * 0.62);
  };
  app.renderer.on('resize', layout);
  // O resizeTo do Pixi só escuta a janela; o palco muda de tamanho com o painel.
  new ResizeObserver(() => app.resize()).observe(stage);
  layout();

  const customIds = () => new Set(customParts.map((part) => part.id));
  const persist = () => store.save(serialize(appearance, customParts));
  const rebuild = () => rig.rebuild(appearance, textures);

  for (const part of customParts) {
    try {
      textures.set(part.id, await loadTexture(part.imageDataUrl));
    } catch {
      // Imagem corrompida: a parte é ignorada e o pet usa a parte padrão.
    }
  }

  const drawPad = new DrawPad(document.body);

  const actions: PanelActions = {
    selectCategory(next) {
      category = next;
      renderPanel();
    },
    selectPart(target, partId) {
      appearance = withPart(appearance, target, partId, customIds());
      persist();
      rebuild();
      renderPanel();
    },
    setBodyColor(color) {
      appearance = withColors(appearance, { bodyColor: color });
      persist();
      rebuild();
      renderPanel();
    },
    setDetailColor(color) {
      appearance = withColors(appearance, { detailColor: color });
      persist();
      rebuild();
      renderPanel();
    },
    surprise() {
      appearance = randomAppearance(appearance, Math.random);
      persist();
      rebuild();
      rig.jump();
      renderPanel();
    },
    openDrawPad(target) {
      drawPad.open(target, async (drawnCategory, imageDataUrl) => {
        const part: CustomPart = { id: newCustomPartId(Math.random), category: drawnCategory, imageDataUrl };
        textures.set(part.id, await loadTexture(imageDataUrl));
        customParts = [...customParts, part];
        appearance = withPart(appearance, drawnCategory, part.id, customIds());
        category = drawnCategory;
        tab = 'montar';
        persist();
        rebuild();
        rig.jump();
        renderPanel();
      });
    },
    setMood(next) {
      mood = next;
      rig.setMood(next);
      renderPanel();
    },
  };

  function renderPanel(): void {
    for (const button of tabs) button.classList.toggle('selected', button.dataset.tab === tab);
    const state = { appearance, customParts, mood, category };
    if (tab === 'montar') renderBuildPanel(panel, state, actions);
    else if (tab === 'desenhar') renderDrawPanel(panel, state, actions);
    else renderMoodPanel(panel, state, actions);
  }

  for (const button of tabs) {
    button.addEventListener('click', () => {
      tab = (button.dataset.tab as Tab | undefined) ?? 'montar';
      renderPanel();
    });
  }

  nameInput.value = appearance.name;
  const commitName = () => {
    appearance = withName(appearance, nameInput.value);
    nameInput.value = appearance.name;
    persist();
  };
  nameInput.addEventListener('change', commitName);
  nameInput.addEventListener('blur', commitName);
  nameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') nameInput.blur();
  });

  const fps = new FpsMeter(fpsBadge);
  app.ticker.add((ticker) => {
    const deltaSeconds = Math.min(ticker.deltaMS / 1000, 0.1);
    rig.update(deltaSeconds);
    fps.sample(ticker.deltaMS);
  });

  rebuild();
  renderPanel();
}

start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  document.body.innerHTML = `<p class="fatal">Não consegui abrir o jogo: ${message}</p>`;
});
