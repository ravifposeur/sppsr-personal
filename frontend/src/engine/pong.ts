// Expandable 280x170 PONG.EXE Arena (2Advanced steel-blue palette + Bayer 4x4 ball trail)

const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export interface PongOptions {
  canvas: HTMLCanvasElement;
  onScore: (user: number, cpu: number) => void;
  onPaddleHit: () => void;
}

export interface PongGame {
  start: () => void;
  stop: () => void;
  reset: () => void;
  setMoveUp: (active: boolean) => void;
  setMoveDown: (active: boolean) => void;
  isRunning: () => boolean;
}

const ARENA_W = 280;
const ARENA_H = 170;
const PADDLE_W = 6;
const PADDLE_H = 34;
const PADDLE_PAD = 8;
const BALL_SIZE = 5;
const TRAIL_MAX = 7;

export function createPongGame(opts: PongOptions): PongGame {
  const { canvas, onScore, onPaddleHit } = opts;
  canvas.width = ARENA_W;
  canvas.height = ARENA_H;

  const ctx = canvas.getContext('2d');
  let running = false;
  let rafId = 0;
  let lastTs = performance.now();

  let userY = (ARENA_H - PADDLE_H) / 2;
  let cpuY = (ARENA_H - PADDLE_H) / 2;
  let userScore = 0;
  let cpuScore = 0;

  let ballX = ARENA_W / 2;
  let ballY = ARENA_H / 2;
  let vx = 158;
  let vy = 64;
  let serveHoldUntil = 0;

  const trail: Array<{ x: number; y: number }> = [];
  let keyUp = false;
  let keyDown = false;
  let btnUp = false;
  let btnDown = false;
  let activePointerId: number | null = null;

  const clampPaddle = (y: number): number =>
    Math.max(4, Math.min(ARENA_H - PADDLE_H - 4, y));

  const updatePaddleFromClientY = (clientY: number): void => {
    const rect = canvas.getBoundingClientRect();
    if (rect.height <= 0) return;
    const scaleY = ARENA_H / rect.height;
    const pointerY = (clientY - rect.top) * scaleY;
    userY = clampPaddle(pointerY - PADDLE_H / 2);
  };

  const serveBall = (towardsUser: boolean): void => {
    ballX = ARENA_W / 2;
    ballY = ARENA_H / 2;
    trail.length = 0;
    const angle = (Math.random() - 0.5) * 0.9;
    const speed = 165;
    vx = (towardsUser ? -1 : 1) * Math.cos(angle) * speed;
    vy = Math.sin(angle) * speed;
    serveHoldUntil = performance.now() + 450;
  };

  const reset = (): void => {
    userScore = 0;
    cpuScore = 0;
    userY = (ARENA_H - PADDLE_H) / 2;
    cpuY = (ARENA_H - PADDLE_H) / 2;
    onScore(userScore, cpuScore);
    serveBall(false);
    draw();
  };

  const draw = (): void => {
    if (!ctx) return;

    // Steel-dark arena floor
    ctx.fillStyle = '#0e1318';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Subtle 1px horizontal scanline bars
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 1; y < ARENA_H; y += 2) {
      ctx.fillRect(0, y, ARENA_W, 1);
    }

    // Center dashed net
    ctx.fillStyle = '#385570';
    for (let y = 4; y < ARENA_H - 4; y += 9) {
      ctx.fillRect(Math.floor(ARENA_W / 2) - 1, y, 2, 5);
    }

    // Bayer 4x4 dithered ball trail
    for (let i = 0; i < trail.length; i++) {
      const pos = trail[i];
      const ageRatio = (i + 1) / (trail.length + 1);
      const px0 = Math.round(pos.x - 3);
      const py0 = Math.round(pos.y - 3);
      ctx.fillStyle = i > trail.length - 3 ? '#d9622b' : '#6fc3ff';
      for (let dy = 0; dy < 6; dy++) {
        for (let dx = 0; dx < 6; dx++) {
          const px = px0 + dx;
          const py = py0 + dy;
          const threshold = BAYER4[py & 3][px & 3] / 16;
          if (threshold < ageRatio * 0.85) {
            ctx.fillRect(px, py, 1, 1);
          }
        }
      }
    }

    // Left (user) paddle
    ctx.fillStyle = '#6fc3ff';
    ctx.fillRect(PADDLE_PAD, Math.round(userY), PADDLE_W, PADDLE_H);
    ctx.fillStyle = '#ccd6e0';
    ctx.fillRect(PADDLE_PAD, Math.round(userY), 1, PADDLE_H);

    // Right (CPU) paddle
    const cpuX = ARENA_W - PADDLE_PAD - PADDLE_W;
    ctx.fillStyle = '#7d94aa';
    ctx.fillRect(cpuX, Math.round(cpuY), PADDLE_W, PADDLE_H);
    ctx.fillStyle = '#ccd6e0';
    ctx.fillRect(cpuX, Math.round(cpuY), 1, PADDLE_H);

    // Ball
    const bx = Math.round(ballX - BALL_SIZE / 2);
    const by = Math.round(ballY - BALL_SIZE / 2);
    ctx.fillStyle = '#d9622b';
    ctx.fillRect(bx, by, BALL_SIZE, BALL_SIZE);
    ctx.fillStyle = '#ffe0cc';
    ctx.fillRect(bx + 1, by + 1, 2, 2);
  };

  const step = (now: number): void => {
    if (!running) return;

    const dt = Math.min(0.032, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    // Keyboard or touch button paddle control
    if (keyUp || btnUp) userY = clampPaddle(userY - 210 * dt);
    if (keyDown || btnDown) userY = clampPaddle(userY + 210 * dt);

    // CPU tracking with slight deadzone & capped speed
    const cpuCenter = cpuY + PADDLE_H / 2;
    const diff = ballY - cpuCenter;
    if (Math.abs(diff) > 4) {
      const dir = diff > 0 ? 1 : -1;
      cpuY = clampPaddle(cpuY + dir * Math.min(Math.abs(diff), 155 * dt));
    }

    if (now >= serveHoldUntil) {
      trail.push({ x: ballX, y: ballY });
      if (trail.length > TRAIL_MAX) trail.shift();

      ballX += vx * dt;
      ballY += vy * dt;

      // Top / bottom wall bounce
      const half = BALL_SIZE / 2;
      if (ballY - half <= 2) {
        ballY = 2 + half;
        vy = Math.abs(vy);
      } else if (ballY + half >= ARENA_H - 2) {
        ballY = ARENA_H - 2 - half;
        vy = -Math.abs(vy);
      }

      // Left paddle collision
      const userRight = PADDLE_PAD + PADDLE_W;
      if (
        vx < 0 &&
        ballX - half <= userRight &&
        ballX >= PADDLE_PAD &&
        ballY + half >= userY &&
        ballY - half <= userY + PADDLE_H
      ) {
        const offset = (ballY - (userY + PADDLE_H / 2)) / (PADDLE_H / 2);
        const speed = Math.min(310, Math.hypot(vx, vy) * 1.05);
        const bounceAngle = Math.max(-1, Math.min(1, offset)) * (Math.PI / 3.4);
        ballX = userRight + half;
        vx = Math.cos(bounceAngle) * speed;
        vy = Math.sin(bounceAngle) * speed;
        onPaddleHit();
      }

      // Right (CPU) paddle collision
      const cpuLeft = ARENA_W - PADDLE_PAD - PADDLE_W;
      if (
        vx > 0 &&
        ballX + half >= cpuLeft &&
        ballX <= cpuLeft + PADDLE_W &&
        ballY + half >= cpuY &&
        ballY - half <= cpuY + PADDLE_H
      ) {
        const offset = (ballY - (cpuY + PADDLE_H / 2)) / (PADDLE_H / 2);
        const speed = Math.min(310, Math.hypot(vx, vy) * 1.05);
        const bounceAngle = Math.max(-1, Math.min(1, offset)) * (Math.PI / 3.4);
        ballX = cpuLeft - half;
        vx = -Math.cos(bounceAngle) * speed;
        vy = Math.sin(bounceAngle) * speed;
        onPaddleHit();
      }

      // Scoring
      if (ballX < -BALL_SIZE) {
        cpuScore += 1;
        onScore(userScore, cpuScore);
        serveBall(true);
      } else if (ballX > ARENA_W + BALL_SIZE) {
        userScore += 1;
        onScore(userScore, cpuScore);
        serveBall(false);
      }
    }

    draw();
    rafId = window.requestAnimationFrame(step);
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!running) return;
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture error
    }
    updatePaddleFromClientY(e.clientY);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!running) return;
    if (e.pointerType === 'mouse' || activePointerId === e.pointerId) {
      updatePaddleFromClientY(e.clientY);
    }
  });

  const releasePointer = (e: PointerEvent): void => {
    if (activePointerId === e.pointerId) {
      activePointerId = null;
    }
  };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (!running || e.touches.length === 0) return;
      e.preventDefault();
      updatePaddleFromClientY(e.touches[0].clientY);
    },
    { passive: false },
  );

  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (!running || e.touches.length === 0) return;
      e.preventDefault();
      updatePaddleFromClientY(e.touches[0].clientY);
    },
    { passive: false },
  );

  window.addEventListener('keydown', (e) => {
    if (!running) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      keyUp = true;
      e.preventDefault();
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      keyDown = true;
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keyUp = false;
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyDown = false;
  });

  draw();

  return {
    start: () => {
      if (running) return;
      running = true;
      lastTs = performance.now();
      serveHoldUntil = lastTs + 350;
      rafId = window.requestAnimationFrame(step);
    },
    stop: () => {
      running = false;
      keyUp = false;
      keyDown = false;
      btnUp = false;
      btnDown = false;
      activePointerId = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    reset,
    setMoveUp: (active: boolean) => {
      btnUp = active;
    },
    setMoveDown: (active: boolean) => {
      btnDown = active;
    },
    isRunning: () => running,
  };
}
