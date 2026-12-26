// STATIC_SNAKE.EXE — 280x170 Corrupted CRT Snake with telegraphed static obstacles,
// theme-aware colors, swipe/touch D-Pad/keyboard support, and localStorage high score.

export interface SnakeOptions {
  canvas: HTMLCanvasElement;
  onScore: (score: number, high: number) => void;
  onEat: () => void;
  onGameOver: () => void;
}

export interface SnakeGame {
  start: () => void;
  stop: () => void;
  reset: () => void;
  setDirection: (dir: Direction) => void;
  isRunning: () => boolean;
}

export type Direction = 'up' | 'down' | 'left' | 'right';

interface Cell {
  x: number;
  y: number;
}

interface Obstacle {
  x: number;
  y: number;
  armUntil: number; // telegraph warning before becoming lethal
}

const ARENA_W = 280;
const ARENA_H = 170;
const CELL = 10;
const COLS = ARENA_W / CELL; // 28
const ROWS = ARENA_H / CELL; // 17
const HI_KEY = 'superposer_snake_hi';

function readHighScore(): number {
  try {
    const val = Number(window.localStorage.getItem(HI_KEY) ?? '0');
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(val: number): void {
  try {
    window.localStorage.setItem(HI_KEY, String(Math.floor(val)));
  } catch {
    // Ignore storage failures
  }
}

export function createSnakeGame(opts: SnakeOptions): SnakeGame {
  const { canvas, onScore, onEat, onGameOver } = opts;
  canvas.width = ARENA_W;
  canvas.height = ARENA_H;
  const ctx = canvas.getContext('2d');

  let running = false;
  let dead = false;
  let rafId = 0;
  let lastStepAt = 0;

  let score = 0;
  let highScore = readHighScore();
  let dir: Direction = 'right';
  let queuedDir: Direction = 'right';
  let snake: Cell[] = [];
  let food: Cell = { x: 20, y: 8 };
  let obstacles: Obstacle[] = [];
  let touchStart: { x: number; y: number } | null = null;

  let accentColor = '#dc263e';
  let traceColor = '#6ec4e8';

  const sampleColors = (): void => {
    const styles = getComputedStyle(document.documentElement);
    accentColor = styles.getPropertyValue('--signal-accent').trim() || '#dc263e';
    traceColor = styles.getPropertyValue('--scope-trace').trim() || '#6ec4e8';
  };

  const isOccupied = (x: number, y: number): boolean => {
    if (snake.some((s) => s.x === x && s.y === y)) return true;
    if (obstacles.some((o) => o.x === x && o.y === y)) return true;
    return false;
  };

  const spawnFood = (): void => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const fx = Math.floor(Math.random() * COLS);
      const fy = Math.floor(Math.random() * ROWS);
      if (!isOccupied(fx, fy)) {
        food = { x: fx, y: fy };
        return;
      }
    }
  };

  const spawnStaticObstacle = (now: number): void => {
    const head = snake[0];
    for (let attempt = 0; attempt < 80; attempt++) {
      const ox = Math.floor(Math.random() * (COLS - 2)) + 1;
      const oy = Math.floor(Math.random() * (ROWS - 2)) + 1;
      if (isOccupied(ox, oy)) continue;
      if (food.x === ox && food.y === oy) continue;
      // Keep safe buffer from snake head
      if (head && Math.abs(head.x - ox) + Math.abs(head.y - oy) < 5) continue;
      obstacles.push({ x: ox, y: oy, armUntil: now + 1100 });
      if (obstacles.length > 8) obstacles.shift();
      return;
    }
  };

  const reset = (): void => {
    sampleColors();
    score = 0;
    dead = false;
    dir = 'right';
    queuedDir = 'right';
    snake = [
      { x: 9, y: 8 },
      { x: 8, y: 8 },
      { x: 7, y: 8 },
    ];
    obstacles = [];
    spawnFood();
    onScore(score, highScore);
    lastStepAt = performance.now();
    draw(lastStepAt);
  };

  const setDirection = (next: Direction): void => {
    if (dead && running) {
      reset();
      return;
    }
    const opposite =
      (dir === 'up' && next === 'down') ||
      (dir === 'down' && next === 'up') ||
      (dir === 'left' && next === 'right') ||
      (dir === 'right' && next === 'left');
    if (!opposite) {
      queuedDir = next;
    }
  };

  const draw = (now: number): void => {
    if (!ctx) return;

    // Dark CRT floor
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Subtle 10px cell grid
    ctx.fillStyle = 'rgba(120, 140, 160, 0.08)';
    for (let x = CELL; x < ARENA_W; x += CELL) {
      ctx.fillRect(x, 0, 1, ARENA_H);
    }
    for (let y = CELL; y < ARENA_H; y += CELL) {
      ctx.fillRect(0, y, ARENA_W, 1);
    }

    // Corrupted static obstacles
    for (const o of obstacles) {
      const armed = now >= o.armUntil;
      const blink = Math.floor(now / 120) % 2 === 0;
      const px = o.x * CELL;
      const py = o.y * CELL;

      if (!armed) {
        ctx.strokeStyle = blink ? accentColor : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 1.5, py + 1.5, CELL - 3, CELL - 3);
      } else {
        ctx.fillStyle = '#1d1014';
        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
        ctx.fillStyle = accentColor;
        ctx.fillRect(px + 2, py + 2, 2, 2);
        ctx.fillRect(px + CELL - 4, py + CELL - 4, 2, 2);
        ctx.fillRect(px + (blink ? 3 : 5), py + 4, 3, 2);
      }
    }

    // Food signal node
    const fx = food.x * CELL;
    const fy = food.y * CELL;
    const pulse = Math.floor(now / 180) % 2 === 0;
    ctx.fillStyle = pulse ? traceColor : '#ffffff';
    ctx.fillRect(fx + 2, fy + 2, CELL - 4, CELL - 4);
    ctx.fillStyle = accentColor;
    ctx.fillRect(fx + 1, fy + 1, 2, 2);
    ctx.fillRect(fx + CELL - 3, fy + CELL - 3, 2, 2);

    // Snake body
    snake.forEach((seg, idx) => {
      const sx = seg.x * CELL;
      const sy = seg.y * CELL;
      if (idx === 0) {
        ctx.fillStyle = dead ? accentColor : '#eef4fa';
        ctx.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
        ctx.fillStyle = dead ? '#07090d' : traceColor;
        ctx.fillRect(sx + 3, sy + 3, 4, 4);
      } else {
        const fade = Math.max(0.38, 1 - idx * 0.04);
        ctx.fillStyle = dead
          ? `rgba(220, 38, 62, ${fade.toFixed(2)})`
          : idx % 2 === 0
            ? traceColor
            : 'rgba(110, 196, 232, 0.72)';
        ctx.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2);
      }
    });

    // Scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 1; y < ARENA_H; y += 2) {
      ctx.fillRect(0, y, ARENA_W, 1);
    }

    if (dead) {
      ctx.fillStyle = 'rgba(5, 6, 9, 0.72)';
      ctx.fillRect(0, 56, ARENA_W, 56);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(24.5, 60.5, ARENA_W - 49, 48);

      ctx.fillStyle = accentColor;
      ctx.font = 'bold 13px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SIGNAL LOST', ARENA_W / 2, 82);

      ctx.fillStyle = '#e6edf4';
      ctx.font = '10px "Silkscreen", monospace';
      ctx.fillText('TAP [RESET] OR PRESS KEY', ARENA_W / 2, 100);
      ctx.textAlign = 'start';
    }
  };

  const stepLogic = (now: number): void => {
    dir = queuedDir;
    const head = snake[0];
    let nx = head.x;
    let ny = head.y;
    if (dir === 'up') ny -= 1;
    else if (dir === 'down') ny += 1;
    else if (dir === 'left') nx -= 1;
    else nx += 1;

    // Wall wrap-around for smoother mobile play (still hits self & static obstacles)
    if (nx < 0) nx = COLS - 1;
    else if (nx >= COLS) nx = 0;
    if (ny < 0) ny = ROWS - 1;
    else if (ny >= ROWS) ny = 0;

    const hitSelf = snake.some((s) => s.x === nx && s.y === ny);
    const hitObs = obstacles.some(
      (o) => now >= o.armUntil && o.x === nx && o.y === ny,
    );

    if (hitSelf || hitObs) {
      dead = true;
      onGameOver();
      return;
    }

    snake.unshift({ x: nx, y: ny });

    if (nx === food.x && ny === food.y) {
      score += 1;
      if (score > highScore) {
        highScore = score;
        saveHighScore(highScore);
      }
      onScore(score, highScore);
      onEat();
      spawnFood();
      if (score % 3 === 0) {
        spawnStaticObstacle(now);
      }
    } else {
      snake.pop();
    }
  };

  const loop = (now: number): void => {
    if (!running) return;
    const tickMs = Math.max(66, 128 - Math.min(score, 20) * 3);
    if (!dead && now - lastStepAt >= tickMs) {
      lastStepAt = now;
      stepLogic(now);
    }
    draw(now);
    rafId = window.requestAnimationFrame(loop);
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!running) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (dead && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      reset();
      return;
    }

    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      setDirection('up');
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      setDirection('down');
    } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      setDirection('left');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      setDirection('right');
    }
  };

  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (!running || e.touches.length === 0) return;
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: true },
  );

  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (!running || !touchStart || e.touches.length === 0) return;
      const dx = e.touches[0].clientX - touchStart.x;
      const dy = e.touches[0].clientY - touchStart.y;
      if (Math.hypot(dx, dy) < 16) return;
      e.preventDefault();
      if (Math.abs(dx) > Math.abs(dy)) {
        setDirection(dx > 0 ? 'right' : 'left');
      } else {
        setDirection(dy > 0 ? 'down' : 'up');
      }
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    { passive: false },
  );

  canvas.addEventListener('touchend', () => {
    touchStart = null;
  });

  window.addEventListener('keydown', onKeyDown);
  reset();

  return {
    start: () => {
      if (running) return;
      sampleColors();
      running = true;
      lastStepAt = performance.now();
      rafId = window.requestAnimationFrame(loop);
    },
    stop: () => {
      running = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    reset,
    setDirection,
    isRunning: () => running,
  };
}
