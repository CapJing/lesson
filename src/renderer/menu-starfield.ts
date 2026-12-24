interface Star {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  twinkleSpeed: number;
  phase: number;
  depth: number;
  tint: string;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  age: number;
  life: number;
}

const STAR_TINTS = [
  '255, 255, 255',
  '218, 231, 255',
  '184, 206, 255',
  '255, 236, 202',
  '190, 242, 255',
] as const;

const CONSTELLATION_NODES = [
  { x: 0.645, y: 0.235, size: 1.5, phase: 0.2 },
  { x: 0.805, y: 0.185, size: 1.8, phase: 1.4 },
  { x: 0.855, y: 0.345, size: 1.4, phase: 2.7 },
  { x: 0.695, y: 0.405, size: 1.6, phase: 3.8 },
  { x: 0.93, y: 0.095, size: 2.4, phase: 5.1 },
] as const;

const CONSTELLATION_EDGES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [0, 3],
] as const;

function makeRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 在主菜单背景绘制动态星空：银河、星云、月亮、星座连线与流星。 */
export function initMenuStarfield(): void {
  const canvasElement = document.getElementById('menu-starfield');
  if (!(canvasElement instanceof HTMLCanvasElement)) return;
  const canvas: HTMLCanvasElement = canvasElement;
  const drawingContext = canvas.getContext('2d');
  if (!drawingContext) return;
  const ctx: CanvasRenderingContext2D = drawingContext;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars: Star[] = [];
  let clusterStars: Star[] = [];
  let meteors: Meteor[] = [];
  let nextMeteorAt = 900 + Math.random() * 1200;
  let pointerX = 0;
  let pointerY = 0;
  let targetPointerX = 0;
  let targetPointerY = 0;

  function createStar(rand: () => number, x: number, y: number): Star {
    const pick = rand();
    const depth = pick < 0.58 ? 0 : pick < 0.89 ? 1 : 2;
    const radius =
      depth === 0
        ? 0.35 + rand() * 0.55
        : depth === 1
          ? 0.65 + rand() * 0.75
          : 1.15 + rand() * 1.1;
    return {
      x,
      y,
      radius,
      alpha:
        depth === 0
          ? 0.28 + rand() * 0.38
          : depth === 1
            ? 0.48 + rand() * 0.4
            : 0.72 + rand() * 0.28,
      twinkleSpeed: 0.55 + rand() * 1.75,
      phase: rand() * Math.PI * 2,
      depth,
      tint: STAR_TINTS[Math.floor(rand() * STAR_TINTS.length)],
    };
  }

  function rebuildStars(): void {
    const rand = makeRandom(Math.round(width * 31 + height * 17 + 20261224));
    const total = Math.min(620, Math.max(230, Math.round((width * height) / 1650)));
    stars = [];
    for (let i = 0; i < total; i += 1) {
      stars.push(createStar(rand, rand() * width, rand() * height));
    }

    const bandRand = makeRandom(8848 + Math.round(width + height));
    const bandAngle = -0.47;
    const cos = Math.cos(bandAngle);
    const sin = Math.sin(bandAngle);
    const cx = width * 0.53;
    const cy = height * 0.43;
    const halfLength = Math.max(width, height) * 0.62;
    const bandCount = Math.round(total * 0.36);
    clusterStars = [];
    for (let i = 0; i < bandCount; i += 1) {
      const along = (bandRand() * 2 - 1) * halfLength;
      const gaussian = (bandRand() + bandRand() + bandRand() - 1.5) / 1.5;
      const offset = gaussian * height * 0.105;
      const x = cx + cos * along - sin * offset;
      const y = cy + sin * along + cos * offset;
      if (x < -4 || x > width + 4 || y < -4 || y > height + 4) continue;
      const star = createStar(bandRand, x, y);
      star.radius *= 0.72;
      star.alpha *= 0.82;
      clusterStars.push(star);
    }
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(rect.width));
    const nextHeight = Math.max(1, Math.round(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextWidth === width && nextHeight === height && nextDpr === dpr) return;
    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildStars();
  }

  function drawCloud(
    x: number,
    y: number,
    radius: number,
    inner: string,
    outer: string,
    squash = 1,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.48, inner.replace(/[\d.]+\)$/, '0.06)'));
    gradient.addColorStop(1, outer);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawNebula(): void {
    drawCloud(
      width * 0.79,
      height * 0.16,
      Math.max(width, height) * 0.48,
      'rgba(103, 132, 255, 0.16)',
      'rgba(103, 132, 255, 0)',
      0.8,
    );
    drawCloud(
      width * 0.18,
      height * 0.86,
      Math.max(width, height) * 0.42,
      'rgba(94, 242, 194, 0.08)',
      'rgba(94, 242, 194, 0)',
      0.75,
    );
    drawCloud(
      width * 0.48,
      height * 0.42,
      Math.max(width, height) * 0.5,
      'rgba(177, 140, 255, 0.09)',
      'rgba(177, 140, 255, 0)',
      0.55,
    );

    const angle = -0.47;
    ctx.save();
    ctx.translate(width * 0.53, height * 0.43);
    ctx.rotate(angle);
    ctx.scale(1, 0.26);
    const halfLength = Math.max(width, height) * 0.58;
    const band = ctx.createRadialGradient(0, 0, 0, 0, 0, halfLength);
    band.addColorStop(0, 'rgba(142, 166, 255, 0.15)');
    band.addColorStop(0.42, 'rgba(177, 140, 255, 0.08)');
    band.addColorStop(0.72, 'rgba(108, 140, 255, 0.03)');
    band.addColorStop(1, 'rgba(108, 140, 255, 0)');
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.arc(0, 0, halfLength, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMoon(time: number): void {
    const radius = Math.max(34, Math.min(width, height) * 0.052);
    const x = width * 0.855;
    const y = height * 0.18;
    const breathe = reduceMotion ? 1 : 0.94 + 0.06 * Math.sin(time * 0.0007);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(x, y, radius * 0.6, x, y, radius * 3.4);
    halo.addColorStop(0, 'rgba(170, 196, 255, 0.2)');
    halo.addColorStop(0.5, 'rgba(120, 152, 255, 0.07)');
    halo.addColorStop(1, 'rgba(120, 152, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, radius * 3.4, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(
      x - radius * 0.38,
      y - radius * 0.4,
      radius * 0.08,
      x,
      y,
      radius,
    );
    body.addColorStop(0, `rgba(244, 248, 255, ${0.92 * breathe})`);
    body.addColorStop(0.55, `rgba(203, 219, 255, ${0.68 * breathe})`);
    body.addColorStop(1, 'rgba(150, 176, 255, 0.16)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    const shade = ctx.createRadialGradient(
      x + radius * 0.55,
      y + radius * 0.15,
      radius * 0.2,
      x + radius * 0.5,
      y + radius * 0.1,
      radius * 1.08,
    );
    shade.addColorStop(0, 'rgba(8, 13, 30, 0.58)');
    shade.addColorStop(0.72, 'rgba(8, 13, 30, 0.22)');
    shade.addColorStop(1, 'rgba(8, 13, 30, 0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStar(star: Star, time: number, parallaxX: number, parallaxY: number): void {
    const twinkle = reduceMotion
      ? 0.82
      : 0.62 + 0.38 * Math.sin(time * 0.00135 * star.twinkleSpeed + star.phase);
    const alpha = Math.max(0, Math.min(1, star.alpha * twinkle));
    if (alpha <= 0.01) return;
    const depthScale = 0.75 + star.depth * 0.55;
    const x = star.x + parallaxX * depthScale;
    const y = star.y + parallaxY * depthScale;

    if (star.depth === 2) {
      const haloRadius = star.radius * 5.8;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, haloRadius);
      halo.addColorStop(0, `rgba(${star.tint}, ${alpha * 0.38})`);
      halo.addColorStop(0.45, `rgba(${star.tint}, ${alpha * 0.12})`);
      halo.addColorStop(1, `rgba(${star.tint}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      if (star.radius > 1.72) {
        const flare = star.radius * (5.2 + 1.2 * Math.sin(time * 0.0011 + star.phase));
        ctx.strokeStyle = `rgba(${star.tint}, ${alpha * 0.34})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x - flare, y);
        ctx.lineTo(x + flare, y);
        ctx.moveTo(x, y - flare * 0.72);
        ctx.lineTo(x, y + flare * 0.72);
        ctx.stroke();
      }
    }

    ctx.fillStyle = `rgba(${star.tint}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStars(time: number): void {
    const parallaxX = reduceMotion ? 0 : pointerX * 2.6;
    const parallaxY = reduceMotion ? 0 : pointerY * 2.0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const star of clusterStars) {
      drawStar(star, time, parallaxX * 0.65, parallaxY * 0.65);
    }
    for (const star of stars) drawStar(star, time, parallaxX, parallaxY);
    ctx.restore();
  }

  function drawConstellation(time: number): void {
    const pulse = reduceMotion ? 0.8 : 0.55 + 0.45 * Math.sin(time * 0.00095);
    const points = CONSTELLATION_NODES.map((node) => ({
      x: node.x * width + pointerX * 3.2,
      y: node.y * height + pointerY * 2.4,
      size: node.size,
      twinkle: reduceMotion
        ? 0.85
        : 0.65 + 0.35 * Math.sin(time * 0.00125 + node.phase),
    }));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [fromIndex, toIndex] of CONSTELLATION_EDGES) {
      const from = points[fromIndex];
      const to = points[toIndex];
      ctx.strokeStyle = `rgba(158, 190, 255, ${0.11 * pulse})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    for (const point of points) {
      const alpha = point.twinkle;
      const haloRadius = point.size * 6.5;
      const halo = ctx.createRadialGradient(
        point.x,
        point.y,
        0,
        point.x,
        point.y,
        haloRadius,
      );
      halo.addColorStop(0, `rgba(206, 224, 255, ${alpha * 0.45})`);
      halo.addColorStop(0.5, `rgba(142, 174, 255, ${alpha * 0.14})`);
      halo.addColorStop(1, 'rgba(142, 174, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(point.x, point.y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(248, 252, 255, ${0.65 + 0.35 * alpha})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function spawnMeteor(): void {
    const speed = 520 + Math.random() * 250;
    const rawX = -(0.8 + Math.random() * 0.1);
    const rawY = 0.48 + Math.random() * 0.12;
    const length = Math.hypot(rawX, rawY);
    const vx = (rawX / length) * speed;
    const vy = (rawY / length) * speed;
    const life = 0.82 + Math.random() * 0.3;
    meteors.push({
      x: width * (0.6 + Math.random() * 0.3),
      y: height * (0.03 + Math.random() * 0.22),
      vx,
      vy,
      length: 105 + Math.random() * 95,
      age: 0,
      life,
    });
  }

  function drawMeteors(time: number, dt: number): void {
    if (time >= nextMeteorAt) {
      spawnMeteor();
      if (Math.random() < 0.22) spawnMeteor();
      nextMeteorAt = time + 2300 + Math.random() * 3800;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const meteor of meteors) {
      meteor.age += dt;
      meteor.x += meteor.vx * dt;
      meteor.y += meteor.vy * dt;
      const progress = Math.max(0, Math.min(1, meteor.age / meteor.life));
      const alpha = Math.sin(progress * Math.PI);
      if (alpha <= 0.01) continue;

      const speed = Math.hypot(meteor.vx, meteor.vy) || 1;
      const ux = meteor.vx / speed;
      const uy = meteor.vy / speed;
      const tailX = meteor.x - ux * meteor.length;
      const tailY = meteor.y - uy * meteor.length;
      const gradient = ctx.createLinearGradient(
        meteor.x,
        meteor.y,
        tailX,
        tailY,
      );
      gradient.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.92})`);
      gradient.addColorStop(0.18, `rgba(196, 220, 255, ${alpha * 0.58})`);
      gradient.addColorStop(0.6, `rgba(142, 176, 255, ${alpha * 0.18})`);
      gradient.addColorStop(1, 'rgba(142, 176, 255, 0)');
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(meteor.x, meteor.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      const head = ctx.createRadialGradient(
        meteor.x,
        meteor.y,
        0,
        meteor.x,
        meteor.y,
        9,
      );
      head.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.75})`);
      head.addColorStop(0.4, `rgba(190, 218, 255, ${alpha * 0.25})`);
      head.addColorStop(1, 'rgba(190, 218, 255, 0)');
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(meteor.x, meteor.y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    meteors = meteors.filter(
      (meteor) =>
        meteor.age < meteor.life &&
        meteor.x > -140 &&
        meteor.x < width + 140 &&
        meteor.y < height + 140,
    );
    ctx.restore();
  }

  let lastTime = 0;
  let rafId = 0;
  let running = false;
  function frame(now: number): void {
    if (!running) return;
    const dt = lastTime === 0 ? 0.016 : Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    resize();
    if (width > 0 && height > 0) {
      const ease = reduceMotion ? 1 : Math.min(1, dt * 4.2);
      pointerX += (targetPointerX - pointerX) * ease;
      pointerY += (targetPointerY - pointerY) * ease;
      ctx.clearRect(0, 0, width, height);
      drawNebula();
      drawMoon(now);
      drawStars(now);
      drawConstellation(now);
      if (!reduceMotion) drawMeteors(now, dt);
    }
    rafId = window.requestAnimationFrame(frame);
  }

  function start(): void {
    if (running || document.hidden) return;
    running = true;
    lastTime = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stop(): void {
    if (!running) return;
    running = false;
    lastTime = 0;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  window.addEventListener(
    'pointermove',
    (event) => {
      targetPointerX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetPointerY = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    },
    { passive: true },
  );
  window.addEventListener('resize', resize);
  window.addEventListener('blur', stop);
  window.addEventListener('focus', start);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => resize());
    observer.observe(canvas);
  }

  resize();
  start();
}
