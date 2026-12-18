// Medidor da prova de conceito: quadros por segundo, pior momento e tempo de abertura.
// Critério do ADR-001: 55 fps ou mais e abertura em menos de 3 segundos.

const WINDOW_MS = 1000;
const MIN_HISTORY = 10;

export class FpsMeter {
  private frames = 0;
  private elapsed = 0;
  private readonly history: number[] = [];
  private readonly openedInMs: number;
  private detailed = false;

  constructor(private readonly badge: HTMLElement) {
    this.openedInMs = performance.now();
    badge.addEventListener('click', () => {
      this.detailed = !this.detailed;
      this.render(this.history.at(-1) ?? 0);
    });
  }

  sample(deltaMs: number): void {
    this.frames++;
    this.elapsed += deltaMs;
    if (this.elapsed < WINDOW_MS) return;
    const fps = (this.frames * 1000) / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    this.history.push(fps);
    if (this.history.length > MIN_HISTORY) this.history.shift();
    this.render(fps);
  }

  private render(fps: number): void {
    const rounded = Math.round(fps);
    const worst = Math.round(Math.min(...this.history));
    const level = rounded >= 55 ? 'good' : rounded >= 45 ? 'warn' : 'bad';
    this.badge.dataset.level = level;
    const opened = (this.openedInMs / 1000).toFixed(1).replace('.', ',');
    this.badge.textContent = this.detailed
      ? `${rounded} fps · pior ${worst} · abriu em ${opened} s`
      : `${rounded} fps`;
  }
}
