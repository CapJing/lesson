type ParticleShape = 'dot' | 'spark' | 'star' | 'confetti' | 'ring';

interface Particle {
  shape: ParticleShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  rotation: number;
  spin: number;
  width: number;
  height: number;
}

export interface BurstOptions {
  count?: number;
  speedMin?: number;
  speedMax?: number;
  gravity?: number;
  colors?: string[];
  size?: number;
  shape?: ParticleShape;
}

function makeParticle(partial: Partial<Particle> & Pick<Particle, 'shape' | 'x' | 'y' | 'color'>): Particle {
  return {
    vx: 0,
    vy: 0,
    size: 2,
    life: 0.5,
    maxLife: 0.5,
    gravity: 0,
    drag: 0.98,
    rotation: 0,
    spin: 0,
    width: 3,
    height: 5,
    ...partial,
  };
}

/** 房间内的纯视觉粒子系统：拾取、机关、对齐、失误与通关的反馈。 */
export class RoomFx {
  private particles: Particle[] = [];

  burst(x: number, y: number, color: string, options: BurstOptions = {}): void {
    const count = options.count ?? 14;
    const speedMin = options.speedMin ?? 24;
    const speedMax = options.speedMax ?? 88;
    const gravity = options.gravity ?? 110;
    const colors = options.colors ?? [color];
    const size = options.size ?? 2;
    const shape = options.shape ?? 'spark';
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const life = 0.38 + Math.random() * 0.42;
      this.particles.push(
        makeParticle({
          shape,
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          size: size * (0.6 + Math.random() * 0.8),
          color: colors[i % colors.length],
          life,
          maxLife: life,
          gravity,
          drag: 0.97,
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 9,
        }),
      );
    }
  }

  ring(x: number, y: number, color: string, radius = 26, life = 0.45): void {
    this.particles.push(
      makeParticle({
        shape: 'ring',
        x,
        y,
        color,
        size: radius,
        life,
        maxLife: life,
        drag: 1,
      }),
    );
  }

  confetti(width: number, height: number, colors: string[]): void {
    for (let i = 0; i < 46; i += 1) {
      const life = 1.1 + Math.random() * 0.9;
      const fromTop = i % 3 !== 0;
      const x = fromTop ? Math.random() * width : width * 0.5 + (Math.random() - 0.5) * 30;
      const y = fromTop ? -6 - Math.random() * 20 : height * 0.42;
      this.particles.push(
        makeParticle({
          shape: 'confetti',
          x,
          y,
          vx: (Math.random() - 0.5) * 46,
          vy: fromTop ? 18 + Math.random() * 32 : -60 - Math.random() * 55,
          size: 2,
          width: 3 + Math.random() * 3.5,
          height: 2 + Math.random() * 3,
          color: colors[i % colors.length],
          life,
          maxLife: life,
          gravity: 95,
          drag: 0.988,
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 12,
        }),
      );
    }
  }

  update(dt: number): void {
    const step = Math.max(0, Math.min(dt, 0.05));
    for (const p of this.particles) {
      p.life -= step;
      if (p.shape === 'ring') continue;
      const damping = Math.pow(p.drag, step * 60);
      p.vy += p.gravity * step;
      p.vx *= damping;
      p.vy *= damping;
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.rotation += p.spin * step;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;
    ctx.save();
    for (const p of this.particles) {
      const ratio = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = ratio;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      switch (p.shape) {
        case 'ring': {
          const radius = p.size * (1.05 - ratio * 0.75);
          ctx.lineWidth = 1.8 * ratio; // keep a visible but fading outline
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'dot': {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'star': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.beginPath();
          for (let i = 0; i < 8; i += 1) {
            const r = i % 2 === 0 ? p.size * 1.8 : p.size * 0.55;
            const angle = (Math.PI * i) / 4;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'confetti': {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          ctx.restore();
          break;
        }
        case 'spark':
        default: {
          ctx.lineWidth = Math.max(0.8, p.size * 0.75);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.restore();
  }
}
