// Editor de desenho com o dedo. Gera uma imagem com fundo transparente que vira
// parte do pet. A guia mostra a borda que encaixa no corpo (base).

import type { Category } from '../domain/catalog';
import { PALETTE } from '../domain/catalog';
import { CUSTOM_SLOTS } from '../render/customSlots';

const SIZE = 512;
const INK = '#2b2b2b';
const BRUSHES = [
  { label: 'Fino', width: 8 },
  { label: 'Médio', width: 16 },
  { label: 'Grosso', width: 30 },
] as const;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Stroke {
  readonly color: string;
  readonly width: number;
  readonly erase: boolean;
  readonly points: Point[];
}

type SaveHandler = (category: Category, imageDataUrl: string) => void;

const DRAWABLE = Object.keys(CUSTOM_SLOTS) as Category[];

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

export class DrawPad {
  private readonly root = el('div', 'drawpad hidden');
  private readonly canvas = el('canvas', 'drawpad-canvas');
  private readonly guide = el('canvas', 'drawpad-guide');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly guideCtx: CanvasRenderingContext2D;
  private readonly hint = el('p', 'drawpad-hint');
  private readonly categoryRow = el('div', 'chips');
  private readonly toolRow = el('div', 'tools');
  private readonly saveButton = el('button', 'primary', 'Usar no pet');

  private strokes: Stroke[] = [];
  private current: Stroke | null = null;
  private category: Category = 'ears';
  private color: string = INK;
  private brushWidth: number = BRUSHES[1].width;
  private erasing = false;
  private onSave: SaveHandler | null = null;

  constructor(parent: HTMLElement) {
    const ctx = this.canvas.getContext('2d');
    const guideCtx = this.guide.getContext('2d');
    if (!ctx || !guideCtx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;
    this.guideCtx = guideCtx;
    for (const canvas of [this.canvas, this.guide]) {
      canvas.width = SIZE;
      canvas.height = SIZE;
    }

    const header = el('div', 'drawpad-header');
    const title = el('h2', undefined, 'Desenhar parte');
    const close = el('button', 'ghost', 'Fechar');
    close.addEventListener('click', () => this.close());
    header.append(title, close);

    const board = el('div', 'drawpad-board');
    board.append(this.guide, this.canvas);

    this.saveButton.addEventListener('click', () => this.save());

    this.root.append(header, this.categoryRow, this.hint, board, this.toolRow, this.saveButton);
    parent.append(this.root);
    this.bindPointer();
    this.renderTools();
  }

  open(category: Category, onSave: SaveHandler): void {
    this.onSave = onSave;
    this.setCategory(CUSTOM_SLOTS[category] ? category : 'ears');
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
  }

  private setCategory(category: Category): void {
    this.category = category;
    this.hint.textContent = CUSTOM_SLOTS[category]?.hint ?? '';
    this.categoryRow.replaceChildren(
      ...DRAWABLE.map((item) => {
        const chip = el('button', item === category ? 'chip selected' : 'chip', CUSTOM_SLOTS[item]?.label ?? item);
        chip.addEventListener('click', () => this.setCategory(item));
        return chip;
      }),
    );
    this.drawGuide();
  }

  private renderTools(): void {
    const colors = [INK, ...PALETTE].map((color) => {
      const swatch = el('button', 'swatch');
      swatch.style.background = color;
      swatch.setAttribute('aria-label', `Cor ${color}`);
      if (!this.erasing && color === this.color) swatch.classList.add('selected');
      swatch.addEventListener('click', () => {
        this.color = color;
        this.erasing = false;
        this.renderTools();
      });
      return swatch;
    });
    const brushes = BRUSHES.map((brush) => {
      const button = el('button', brush.width === this.brushWidth ? 'tool selected' : 'tool', brush.label);
      button.addEventListener('click', () => {
        this.brushWidth = brush.width;
        this.renderTools();
      });
      return button;
    });
    const eraser = el('button', this.erasing ? 'tool selected' : 'tool', 'Borracha');
    eraser.addEventListener('click', () => {
      this.erasing = !this.erasing;
      this.renderTools();
    });
    const undo = el('button', 'tool', 'Desfazer');
    undo.addEventListener('click', () => {
      this.strokes.pop();
      this.redraw();
    });
    const clear = el('button', 'tool', 'Limpar');
    clear.addEventListener('click', () => {
      this.strokes = [];
      this.redraw();
    });
    const colorRow = el('div', 'swatches');
    colorRow.append(...colors);
    const actionRow = el('div', 'tool-buttons');
    actionRow.append(...brushes, eraser, undo, clear);
    this.toolRow.replaceChildren(colorRow, actionRow);
  }

  private drawGuide(): void {
    const g = this.guideCtx;
    const slot = CUSTOM_SLOTS[this.category];
    g.clearRect(0, 0, SIZE, SIZE);
    g.setLineDash([14, 12]);
    g.lineWidth = 3;
    g.strokeStyle = '#d3c7b8';
    g.strokeRect(12, 12, SIZE - 24, SIZE - 24);
    g.setLineDash([]);
    if (!slot) return;
    g.lineWidth = 10;
    g.strokeStyle = '#ff8a5c';
    g.lineCap = 'round';
    g.beginPath();
    if (slot.base === 'bottom') {
      g.moveTo(SIZE * 0.3, SIZE - 8);
      g.lineTo(SIZE * 0.7, SIZE - 8);
    } else if (slot.base === 'left') {
      g.moveTo(8, SIZE * 0.3);
      g.lineTo(8, SIZE * 0.7);
    } else {
      g.moveTo(SIZE - 8, SIZE * 0.3);
      g.lineTo(SIZE - 8, SIZE * 0.7);
    }
    g.stroke();
    g.fillStyle = '#ff8a5c';
    g.font = '600 26px system-ui, sans-serif';
    g.textAlign = 'center';
    if (slot.base === 'bottom') g.fillText('encaixa aqui', SIZE / 2, SIZE - 26);
    else if (slot.base === 'left') g.fillText('encaixa aqui', 110, SIZE / 2 - 44);
    else g.fillText('encaixa aqui', SIZE - 110, SIZE / 2 - 44);
  }

  private bindPointer(): void {
    const toCanvas = (event: PointerEvent): Point => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * SIZE,
        y: ((event.clientY - rect.top) / rect.height) * SIZE,
      };
    };
    this.canvas.addEventListener('pointerdown', (event) => {
      this.canvas.setPointerCapture(event.pointerId);
      const point = toCanvas(event);
      this.current = { color: this.color, width: this.brushWidth, erase: this.erasing, points: [point] };
      this.strokes.push(this.current);
      this.paintSegment(this.current, 0);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.current) return;
      const events = event.getCoalescedEvents?.() ?? [event];
      for (const sample of events.length > 0 ? events : [event]) {
        this.current.points.push(toCanvas(sample));
        this.paintSegment(this.current, this.current.points.length - 1);
      }
    });
    const finish = () => {
      this.current = null;
    };
    this.canvas.addEventListener('pointerup', finish);
    this.canvas.addEventListener('pointercancel', finish);
  }

  private applyStyle(stroke: Stroke): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  /** Pinta só o trecho novo do traço, para não redesenhar tudo a cada movimento. */
  private paintSegment(stroke: Stroke, index: number): void {
    const ctx = this.ctx;
    this.applyStyle(stroke);
    const point = stroke.points[index];
    if (!point) return;
    if (index === 0) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, stroke.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const previous = stroke.points[index - 1] ?? point;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }

  private redraw(): void {
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.clearRect(0, 0, SIZE, SIZE);
    for (const stroke of this.strokes) {
      for (let i = 0; i < stroke.points.length; i++) this.paintSegment(stroke, i);
    }
  }

  private save(): void {
    const hasInk = this.strokes.some((stroke) => !stroke.erase && stroke.points.length > 0);
    if (!hasInk || !this.onSave) {
      this.hint.textContent = 'Desenhe alguma coisa antes de usar no pet.';
      return;
    }
    this.ctx.globalCompositeOperation = 'source-over';
    this.onSave(this.category, this.canvas.toDataURL('image/png'));
    this.strokes = [];
    this.redraw();
    this.close();
  }
}
