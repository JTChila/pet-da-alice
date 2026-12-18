import { Application, Texture } from 'pixi.js';
import './style.css';
import type { Category } from './domain/catalog';
import { newCustomPartId, randomAppearance, withColors, withName, withPart, type CustomPart } from './domain/appearance';
import {
  TEST_SPEED,
  act,
  advance,
  buy,
  createGame,
  deserializeGame,
  equip,
  readCuriosity,
  rescuePet,
  resumeSession,
  serializeGame,
  timeContext,
  touch,
  unequip,
  updateSettings,
  type GameState,
} from './domain/game';
import { canPlay, isAsleep, isRestless, stageOf, MINUTE, type CareAction, type PetEvent, type Stage } from './domain/pet';
import { BALANCE } from './domain/balance';
import { deriveMood, MOOD_SPEECH, type Mood } from './domain/mood';
import { TRAIT_SPEECH, dominantTrait, favoriteFood } from './domain/progress';
import { planReminders } from './domain/reminders';
import { LocalSaveStore } from './adapters/saveStore';
import { Notifier } from './adapters/notifier';
import { Sound, type SoundName } from './adapters/sound';
import { checkForUpdate, installUpdate } from './adapters/updater';
import { versionLabel } from './domain/version';
import { PetRig, type Reaction } from './render/petRig';
import { FruitRain } from './render/fruitRain';
import { DrawPad } from './ui/drawPad';
import { FpsMeter } from './ui/fpsMeter';
import { byId, el } from './ui/dom';
import { openFoodMenu, openInfo, openParents, openRescue, openResult } from './ui/modals';
import {
  renderBuildPanel,
  renderCarePanel,
  renderDayPanel,
  renderShopPanel,
  type CareKey,
  type PanelActions,
  type PanelView,
} from './ui/panels';

type Tab = 'cuidar' | 'montar' | 'loja' | 'dia';

const STAGE_LABELS: Readonly<Record<Stage, string>> = { ovo: 'Ovo', bebe: 'Bebê', crianca: 'Criança', adulto: 'Adulto' };
const SOUND_KEY = 'pet-da-alice:som';

async function loadTexture(dataUrl: string): Promise<Texture> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  return Texture.from(image);
}

async function start(): Promise<void> {
  const stage = byId<HTMLDivElement>('stage');
  const panel = byId<HTMLElement>('panel');
  const statsBar = byId<HTMLDivElement>('stats');
  const bubble = byId<HTMLDivElement>('bubble');
  const nameInput = byId<HTMLInputElement>('pet-name');
  const stageChip = byId<HTMLSpanElement>('stage-chip');
  const coinsLabel = byId<HTMLSpanElement>('coins');
  const fpsBadge = byId<HTMLButtonElement>('fps');
  const parentsButton = byId<HTMLButtonElement>('parents');
  const exitGame = byId<HTMLButtonElement>('exit-game');
  const updateButton = byId<HTMLButtonElement>('update');
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tab]'));

  const store = new LocalSaveStore();
  const notifier = new Notifier();
  const sound = new Sound();
  try {
    sound.enabled = window.localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    sound.enabled = true;
  }

  const seed = () => Math.floor(Math.random() * 2_000_000_000) + 1;
  let game: GameState = deserializeGame(store.load(), Date.now(), seed());
  let tab: Tab = 'cuidar';
  let category: Category = 'body';
  let playing = false;
  let rescueOpen = false;
  let panelKey = '';
  let speechTimer = 12;
  const textures = new Map<string, Texture>();

  const now = () => Date.now() + game.clockOffset;
  const ctx = () => timeContext(game);
  const persist = () => store.save(serializeGame(game));

  for (const part of game.customParts) {
    try {
      textures.set(part.id, await loadTexture(part.imageDataUrl));
    } catch {
      // Imagem corrompida: a parte é ignorada e o pet usa a parte padrão.
    }
  }

  // ---------- Cena ----------
  const app = new Application();
  await app.init({
    resizeTo: stage,
    backgroundAlpha: 0,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  stage.prepend(app.canvas);

  const rig = new PetRig();
  const fruitRain = new FruitRain(game.appearance.detailColor);
  fruitRain.view.visible = false;
  app.stage.addChild(rig.view, fruitRain.view);

  const layout = () => {
    const width = app.screen.width;
    const height = app.screen.height;
    const scale = Math.min(width / 440, height / 470, 1.3);
    rig.view.scale.set(scale);
    rig.view.position.set(width / 2, height * 0.6);
    fruitRain.resize(width, height);
  };
  app.renderer.on('resize', layout);
  new ResizeObserver(() => app.resize()).observe(stage);
  layout();

  const rebuildRig = () => rig.rebuild(game.appearance, textures, game.equipped);

  // ---------- Fala ----------
  let bubbleTimeout = 0;
  const say = (text: string, ms = 3500) => {
    if (!text) return;
    bubble.textContent = text;
    bubble.classList.remove('hidden');
    window.clearTimeout(bubbleTimeout);
    bubbleTimeout = window.setTimeout(() => bubble.classList.add('hidden'), ms);
    speechTimer = 18 + Math.random() * 12;
  };
  const play = (name: SoundName) => sound.play(name);

  // ---------- Estado na tela ----------
  const currentMood = (): Mood => deriveMood(game.pet, now(), ctx());

  const renderStats = () => {
    const s = game.pet.stats;
    const items: [string, string, number][] = [
      ['🍗', 'Barriga', s.hunger],
      ['😊', 'Alegria', s.happiness],
      ['⚡', 'Energia', s.energy],
      ['🧼', 'Higiene', s.hygiene],
      ['❤️', 'Saúde', s.health],
    ];
    statsBar.replaceChildren(
      ...items.map(([icon, label, value]) => {
        const item = el('div', value < 30 ? 'stat low' : 'stat');
        item.setAttribute('aria-label', `${label}: ${Math.round(value)}`);
        const bar = el('div', 'stat-bar');
        const fill = el('div', 'stat-fill');
        fill.style.width = `${Math.round(value)}%`;
        bar.append(fill);
        item.append(el('span', 'stat-icon', icon), bar);
        return item;
      }),
    );
  };

  const panelActions: PanelActions = {
    care: (key) => care(key),
    selectCategory(next) {
      category = next;
      renderPanel(true);
    },
    selectPart(target, partId) {
      const customIds = new Set(game.customParts.map((part) => part.id));
      game = { ...game, appearance: withPart(game.appearance, target, partId, customIds) };
      afterAppearanceChange();
    },
    setBodyColor(color) {
      game = { ...game, appearance: withColors(game.appearance, { bodyColor: color }) };
      afterAppearanceChange();
    },
    setDetailColor(color) {
      game = { ...game, appearance: withColors(game.appearance, { detailColor: color }) };
      afterAppearanceChange();
    },
    surprise() {
      game = { ...game, appearance: randomAppearance(game.appearance, Math.random) };
      afterAppearanceChange();
      rig.react('feliz');
      play('feliz');
    },
    openDrawPad(target) {
      drawPad.open(target, async (drawnCategory, imageDataUrl) => {
        const part: CustomPart = { id: newCustomPartId(Math.random), category: drawnCategory, imageDataUrl };
        textures.set(part.id, await loadTexture(imageDataUrl));
        const customParts = [...game.customParts, part];
        const appearance = withPart(game.appearance, drawnCategory, part.id, new Set(customParts.map((item) => item.id)));
        game = { ...game, customParts, appearance };
        category = drawnCategory;
        afterAppearanceChange();
        rig.react('feliz');
        say('Uau, ficou lindo!');
      });
    },
    buy(id) {
      const result = buy(game, id);
      if (!result.ok) {
        say(result.reason);
        play('nao');
        return;
      }
      game = result.game;
      persist();
      rebuildRig();
      rig.react('feliz');
      play('moeda');
      say('Ganhei presente! Obrigado!');
      renderAll();
    },
    equip(id) {
      game = equip(game, id);
      persist();
      rebuildRig();
      renderAll();
    },
    unequip(slot) {
      game = unequip(game, slot);
      persist();
      rebuildRig();
      renderAll();
    },
    readCuriosity() {
      const result = readCuriosity(game, now());
      game = result.game;
      persist();
      play('feliz');
      say(result.coinsEarned > 0 ? `Aprendi uma coisa nova! +🪙 ${result.coinsEarned}` : 'Aprendi uma coisa nova!');
      renderAll();
    },
  };

  function panelView(): PanelView {
    const t = now();
    const pet = game.pet;
    return {
      game,
      now: t,
      mood: currentMood(),
      category,
      canAct: pet.hatchedAt !== null && pet.fledAt === null && !playing,
      canPlay: canPlay(pet, t, ctx()),
    };
  }

  function renderPanel(force = false): void {
    if (playing) {
      const key = 'jogando';
      if (key === panelKey && !force) return;
      panelKey = key;
      panel.replaceChildren(
        el('p', 'panel-text', 'Chuva de Frutas: arraste o dedo na tela para mover a cesta.'),
        el('p', 'panel-text muted', 'Maçã e banana valem 1 ponto, estrela vale 3. Fuja das pedras: 3 pedras e acaba!'),
      );
      return;
    }
    const view = panelView();
    const key = [tab, view.mood, game.pet.poops, game.pet.sick, game.pet.lightsOff, view.canAct, view.canPlay].join('|');
    if (!force && tab === 'cuidar' && key === panelKey) return;
    if (!force && tab !== 'cuidar') return;
    panelKey = key;
    for (const button of tabs) button.classList.toggle('selected', button.dataset.tab === tab);
    if (tab === 'cuidar') renderCarePanel(panel, view, panelActions);
    else if (tab === 'montar') renderBuildPanel(panel, view, panelActions);
    else if (tab === 'loja') renderShopPanel(panel, view, panelActions);
    else renderDayPanel(panel, view, panelActions);
  }

  function refreshScene(): void {
    const t = now();
    const pet = game.pet;
    const petStage = stageOf(pet, t);
    const eggProgress =
      pet.hatchedAt === null ? Math.min(1, (t - pet.createdAt) / (BALANCE.stages.eggMinutes * MINUTE)) : 0;
    rig.setMood(currentMood());
    rig.setFled(pet.fledAt !== null);
    rig.setStage(petStage, eggProgress);
    rig.setPoops(pet.poops);
    const asleep = isAsleep(pet, t, ctx());
    stage.classList.toggle('night', asleep && pet.lightsOff);
    stage.classList.toggle('dim', isRestless(pet, t, ctx()));
    stageChip.textContent = STAGE_LABELS[petStage];
    coinsLabel.textContent = `🪙 ${game.coins}`;
    if (document.activeElement !== nameInput) nameInput.value = game.appearance.name;
    fpsBadge.classList.toggle('hidden', !game.settings.testMode);
    renderStats();

    if (pet.hatchedAt === null) {
      const seconds = Math.max(0, Math.ceil((pet.createdAt + BALANCE.stages.eggMinutes * MINUTE - t) / 1000));
      bubble.textContent = `Chocando... ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      bubble.classList.remove('hidden');
    }
    if (pet.fledAt !== null && !rescueOpen) {
      rescueOpen = true;
      openRescue(game.appearance.name, () => {
        rescueOpen = false;
        game = rescuePet(game, now());
        persist();
        refreshScene();
        rig.react('feliz');
        play('chocar');
        say('Você me achou! Senti muita saudade!');
      });
    }
  }

  function renderAll(): void {
    refreshScene();
    renderPanel(true);
  }

  function afterAppearanceChange(): void {
    persist();
    rebuildRig();
    renderAll();
  }

  // ---------- Eventos do pet ----------
  const EVENT_SPEECH: Readonly<Partial<Record<PetEvent, string>>> = {
    coco: 'Ops... fiz cocô!',
    'ficou-doente': 'Tô dodói... preciso de remédio.',
    manha: 'Não quero nada! Hunf!',
    acordou: 'Bom dia! Dormi bem!',
  };

  function handleEvents(events: readonly PetEvent[]): void {
    if (events.length === 0) return;
    for (const event of events) {
      if (event === 'chocou') {
        rig.react('chocar');
        play('chocar');
        say('Oi! Eu nasci! Toca no meu nome lá em cima pra me batizar!', 6000);
        if (game.settings.notifications) void notifier.requestPermission();
      }
    }
    // Só fala do que ainda é verdade agora: eventos antigos de uma ausência longa ficam em silêncio.
    const t = now();
    const stillTrue: Readonly<Record<PetEvent, boolean>> = {
      chocou: false,
      fugiu: false,
      coco: game.pet.poops > 0 && !isAsleep(game.pet, t, ctx()),
      'ficou-doente': game.pet.sick,
      manha: currentMood() === 'manha',
      acordou: !isAsleep(game.pet, t, ctx()),
    };
    const last = [...events].reverse().find((event) => EVENT_SPEECH[event] && stillTrue[event]);
    if (last && !events.includes('chocou') && game.pet.fledAt === null) say(EVENT_SPEECH[last] ?? '');
    if (game.pet.fledAt !== null) bubble.classList.add('hidden');
    persist();
    renderAll();
  }

  // ---------- Ações ----------
  const REACTIONS: Readonly<Partial<Record<CareAction['type'], Reaction>>> = {
    comer: 'comer',
    banho: 'banho',
    limpar: 'feliz',
    carinho: 'feliz',
    remedio: 'feliz',
  };
  const SOUNDS: Readonly<Partial<Record<CareAction['type'], SoundName>>> = {
    comer: 'comer',
    banho: 'banho',
    limpar: 'feliz',
    carinho: 'toque',
    remedio: 'feliz',
    bronca: 'nao',
    luz: 'toque',
  };

  function doAct(action: CareAction): void {
    const outcome = act(game, action, now());
    game = outcome.game;
    if (outcome.accepted) {
      const reaction = REACTIONS[action.type];
      if (reaction) rig.react(reaction);
      if (action.type === 'bronca' && outcome.said.startsWith('Ei')) rig.react('nao');
      const soundName = SOUNDS[action.type];
      if (soundName) play(soundName);
    } else {
      rig.react('nao');
      play('nao');
    }
    if (outcome.coinsEarned > 0) {
      window.setTimeout(() => play('moeda'), 350);
      say(`${outcome.said} +🪙 ${outcome.coinsEarned}`);
    } else {
      say(outcome.said);
    }
    persist();
    renderAll();
  }

  function care(key: CareKey): void {
    if (key === 'comer') {
      openFoodMenu(favoriteFood(game.events, now()), (kind, food) => doAct({ type: 'comer', kind, food }));
      return;
    }
    if (key === 'brincar') {
      startFruitRain();
      return;
    }
    doAct({ type: key } as CareAction);
  }

  // ---------- Mini-jogo ----------
  function startFruitRain(): void {
    if (!canPlay(game.pet, now(), ctx())) {
      doAct({ type: 'brincar', score: 0 });
      return;
    }
    playing = true;
    rig.view.visible = false;
    fruitRain.view.visible = true;
    exitGame.classList.remove('hidden');
    bubble.classList.add('hidden');
    renderPanel(true);
    fruitRain.start((score) => finishFruitRain(score));
  }

  function finishFruitRain(score: number): void {
    playing = false;
    fruitRain.view.visible = false;
    rig.view.visible = true;
    exitGame.classList.add('hidden');
    const outcome = act(game, { type: 'brincar', score }, now());
    game = outcome.game;
    persist();
    play(outcome.coinsEarned > 0 ? 'moeda' : 'feliz');
    rig.react('feliz');
    renderAll();
    openResult(score, outcome.coinsEarned, outcome.said, () => say(outcome.said));
  }

  exitGame.addEventListener('click', () => {
    if (!playing) return;
    fruitRain.stop();
    playing = false;
    fruitRain.view.visible = false;
    rig.view.visible = true;
    exitGame.classList.add('hidden');
    renderAll();
  });

  rig.onTap = () => {
    if (playing) return;
    const pet = game.pet;
    if (pet.hatchedAt === null) {
      play('toque');
      rig.react('nao');
      return;
    }
    care('carinho');
  };

  // ---------- Desenho, abas, nome, pais ----------
  const drawPad = new DrawPad(document.body);

  for (const button of tabs) {
    button.addEventListener('click', () => {
      if (playing) return;
      tab = (button.dataset.tab as Tab | undefined) ?? 'cuidar';
      renderPanel(true);
    });
  }

  const commitName = () => {
    game = { ...game, appearance: withName(game.appearance, nameInput.value) };
    nameInput.value = game.appearance.name;
    persist();
  };
  nameInput.addEventListener('change', commitName);
  nameInput.addEventListener('blur', commitName);
  nameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') nameInput.blur();
  });

  parentsButton.addEventListener('click', () => {
    openParents({
      settings: game.settings,
      soundOn: sound.enabled,
      version: versionLabel(__APP_BUILD__),
      checkUpdate: () => void lookForUpdate(true),
      setPin(pin) {
        game = updateSettings(game, { pin });
        persist();
      },
      save(settings, soundOn) {
        game = updateSettings(game, settings);
        sound.enabled = soundOn;
        try {
          window.localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
        } catch {
          // Preferência de som só vale nesta sessão.
        }
        persist();
        renderAll();
      },
      reset() {
        const keepSettings = game.settings;
        game = updateSettings(createGame(Date.now(), seed()), { ...keepSettings });
        textures.clear();
        persist();
        rebuildRig();
        renderAll();
        openInfo('Tudo novo!', 'Um ovo novinho chegou. Ele choca em 2 minutos.');
      },
    });
  });

  // ---------- Atualização pelo app ----------
  let lastUpdateCheck = 0;
  let installing = false;
  const lookForUpdate = async (manual = false) => {
    if (!manual && Date.now() - lastUpdateCheck < 30 * MINUTE) return;
    lastUpdateCheck = Date.now();
    const update = await checkForUpdate(__APP_BUILD__);
    updateButton.classList.toggle('hidden', !update);
    if (update && manual) openInfo('Tem versão nova!', 'Toque na faixa verde, no alto da tela, para instalar.');
    else if (!update && manual) openInfo('Tudo em dia', `Você já está na versão mais nova (${versionLabel(__APP_BUILD__)}).`);
  };

  updateButton.addEventListener('click', async () => {
    if (installing) return;
    installing = true;
    updateButton.disabled = true;
    updateButton.textContent = 'Baixando a versão nova...';
    persist();
    const result = await installUpdate((percent) => {
      updateButton.textContent = `Baixando a versão nova... ${percent}%`;
    });
    installing = false;
    updateButton.disabled = false;
    updateButton.textContent = '⬇️ Tem versão nova do jogo! Toque para atualizar';
    if (!result.ok) {
      openInfo(
        result.needsPermission ? 'Falta uma permissão' : 'Não deu para atualizar',
        result.needsPermission
          ? 'Na tela que abriu, ative "Permitir desta fonte" para o Pet da Alice. Depois volte e toque em Atualizar de novo.'
          : `${result.message} Verifique a internet e tente de novo.`,
      );
    }
  });

  // ---------- Ciclo de vida ----------
  const resume = () => {
    const result = resumeSession(game, now());
    game = result.game;
    handleEvents(result.events);
    if (result.greeting) {
      rig.react('feliz');
      play('feliz');
      say(result.greeting, 4500);
    }
    persist();
    renderAll();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      game = touch(game, now());
      persist();
      const reminders = game.settings.notifications
        ? planReminders(game.pet, game.appearance.name, now(), ctx()).map((item) => ({ ...item, at: item.at - game.clockOffset }))
        : [];
      void notifier.replace(reminders);
    } else {
      void notifier.replace([]);
      resume();
      void lookForUpdate();
    }
  });

  // ---------- Laço principal ----------
  const fps = new FpsMeter(fpsBadge);
  let tickAccumulator = 0;
  let saveAccumulator = 0;
  app.ticker.add((ticker) => {
    const deltaSeconds = Math.min(ticker.deltaMS / 1000, 0.1);
    if (game.settings.testMode) game = { ...game, clockOffset: game.clockOffset + ticker.deltaMS * (TEST_SPEED - 1) };
    rig.update(deltaSeconds);
    fruitRain.update(deltaSeconds);
    fps.sample(ticker.deltaMS);

    tickAccumulator += ticker.deltaMS;
    saveAccumulator += ticker.deltaMS;
    if (tickAccumulator >= 1000) {
      tickAccumulator = 0;
      const advanced = advance(game, now());
      game = touch(advanced.game, now());
      handleEvents(advanced.events);
      refreshScene();
      renderPanel();

      speechTimer -= 1;
      if (speechTimer <= 0 && !playing && game.pet.hatchedAt !== null && game.pet.fledAt === null) {
        const trait = dominantTrait(game.personality);
        const pool = trait && Math.random() < 0.35 ? TRAIT_SPEECH[trait] : MOOD_SPEECH[currentMood()];
        say(pool[Math.floor(Math.random() * pool.length)] ?? '');
      }
    }
    if (saveAccumulator >= 10_000) {
      saveAccumulator = 0;
      persist();
    }
  });

  rebuildRig();
  resume();
  void lookForUpdate();
}

start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  document.body.innerHTML = `<p class="fatal">Não consegui abrir o jogo: ${message}</p>`;
});
