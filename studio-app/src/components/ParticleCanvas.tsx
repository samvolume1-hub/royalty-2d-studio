import React, { useEffect, useRef } from 'react';
import { ParticleEffectType } from '../types/studio';

interface ParticleCanvasProps {
  effect: ParticleEffectType;
  intensity: number; // 10..100
  wind: number;      // -50..50
  color: string;
  playing?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  rot: number;
  vrot: number;
}

export const ParticleCanvas: React.FC<ParticleCanvasProps> = ({
  effect,
  intensity,
  wind,
  color,
  playing = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || effect === 'none') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      if (!canvas.parentElement) return;
      canvas.width = canvas.parentElement.clientWidth || 800;
      canvas.height = canvas.parentElement.clientHeight || 500;
    };
    resize();

    const count = Math.max(12, Math.round(intensity * 1.4));
    const spawn = (randomY = false): Particle => {
      const w = canvas.width;
      const h = canvas.height;
      const windVx = wind * 0.08;
      switch (effect) {
        case 'rain':
          return {
            x: Math.random() * (w + 100) - 50,
            y: randomY ? Math.random() * h : -20,
            vx: windVx * 1.6,
            vy: 9 + Math.random() * 5,
            size: 12 + Math.random() * 10,
            alpha: 0.35 + Math.random() * 0.35,
            life: 0,
            maxLife: 200,
            rot: 0,
            vrot: 0,
          };
        case 'snow':
          return {
            x: Math.random() * w,
            y: randomY ? Math.random() * h : -10,
            vx: windVx * 0.3 + (Math.random() - 0.5) * 0.8,
            vy: 1.1 + Math.random() * 1.6,
            size: 2 + Math.random() * 3.5,
            alpha: 0.55 + Math.random() * 0.4,
            life: 0,
            maxLife: 400,
            rot: 0,
            vrot: 0,
          };
        case 'sparks':
        case 'fire':
          return {
            x: w * 0.5 + (Math.random() - 0.5) * (effect === 'fire' ? 160 : 320),
            y: h * (randomY ? Math.random() : 0.92),
            vx: windVx * 0.4 + (Math.random() - 0.5) * 2.2,
            vy: -(1.8 + Math.random() * (effect === 'fire' ? 3.5 : 4.2)),
            size: effect === 'fire' ? 5 + Math.random() * 9 : 2 + Math.random() * 2.8,
            alpha: 0.8,
            life: 0,
            maxLife: 45 + Math.random() * 55,
            rot: 0,
            vrot: 0,
          };
        case 'smoke':
          return {
            x: w * 0.5 + (Math.random() - 0.5) * 180,
            y: h * (randomY ? Math.random() : 0.88),
            vx: windVx * 0.35 + (Math.random() - 0.5) * 0.6,
            vy: -(0.7 + Math.random() * 1.1),
            size: 16 + Math.random() * 26,
            alpha: 0.14 + Math.random() * 0.12,
            life: 0,
            maxLife: 130 + Math.random() * 60,
            rot: 0,
            vrot: 0,
          };
        case 'leaves':
          return {
            x: Math.random() * w,
            y: randomY ? Math.random() * h : -14,
            vx: windVx * 0.6 + (Math.random() - 0.5) * 1.2,
            vy: 1.5 + Math.random() * 1.6,
            size: 5 + Math.random() * 5,
            alpha: 0.78,
            life: 0,
            maxLife: 320,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.08,
          };
        case 'bubbles':
          return {
            x: Math.random() * w,
            y: randomY ? Math.random() * h : h + 15,
            vx: windVx * 0.15 + (Math.random() - 0.5) * 0.7,
            vy: -(0.9 + Math.random() * 1.4),
            size: 4 + Math.random() * 10,
            alpha: 0.45,
            life: 0,
            maxLife: 300,
            rot: 0,
            vrot: 0,
          };
        case 'stars':
          return {
            x: Math.random() * w,
            y: Math.random() * h,
            vx: windVx * 0.02,
            vy: 0,
            size: 1.2 + Math.random() * 2.2,
            alpha: Math.random(),
            life: Math.random() * 100,
            maxLife: 140 + Math.random() * 80,
            rot: 0,
            vrot: 0,
          };
        case 'explosion': {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.5 + Math.random() * 6.5;
          return {
            x: w * 0.5 + (Math.random() - 0.5) * 28,
            y: h * 0.62 + (Math.random() - 0.5) * 28,
            vx: Math.cos(angle) * speed + windVx * 0.15,
            vy: Math.sin(angle) * speed - 0.8,
            size: 6 + Math.random() * 18,
            alpha: 0.9,
            life: randomY ? Math.random() * 45 : 0,
            maxLife: 40 + Math.random() * 40,
            rot: 0,
            vrot: 0,
          };
        }
        case 'wind':
          return {
            x: randomY ? Math.random() * w : -60,
            y: Math.random() * h,
            vx: 6 + Math.abs(windVx) * 1.4 + Math.random() * 4,
            vy: (Math.random() - 0.5) * 0.6,
            size: 38 + Math.random() * 65,
            alpha: 0.22 + Math.random() * 0.25,
            life: 0,
            maxLife: 120 + Math.random() * 60,
            rot: 0,
            vrot: 0,
          };
        case 'magic':
        case 'dust':
        default:
          return {
            x: Math.random() * w,
            y: Math.random() * h,
            vx: windVx * 0.15 + (Math.random() - 0.5) * 0.9,
            vy: effect === 'magic' ? -(0.4 + Math.random() * 1.1) : (Math.random() - 0.5) * 0.4,
            size: effect === 'magic' ? 2 + Math.random() * 3.5 : 1.5 + Math.random() * 2.5,
            alpha: effect === 'magic' ? 0.75 : 0.35,
            life: 0,
            maxLife: 90 + Math.random() * 90,
            rot: 0,
            vrot: 0,
          };
      }
    };

    const particles: Particle[] = Array.from({ length: count }, () => spawn(true));

    const drawFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        if (playing) {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.rot += pt.vrot;
          pt.life += 1;
        }

        const ratio = Math.max(0, 1 - pt.life / pt.maxLife);
        if (pt.life >= pt.maxLife || pt.y > h + 40 || pt.y < -60 || pt.x > w + 80 || pt.x < -80) {
          particles[i] = spawn(false);
          continue;
        }

        ctx.save();
        if (effect === 'rain') {
          ctx.strokeStyle = 'rgba(175, 205, 230, ' + pt.alpha + ')';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 1.3, pt.y - pt.size);
          ctx.stroke();
        } else if (effect === 'snow') {
          ctx.fillStyle = `rgba(240, 245, 250, ${pt.alpha})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'sparks') {
          ctx.fillStyle = color || '#E5C965';
          ctx.globalAlpha = pt.alpha * ratio;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'fire') {
          ctx.fillStyle = ratio > 0.6 ? '#F5D66B' : ratio > 0.3 ? '#E07A3F' : '#9E2A2B';
          ctx.globalAlpha = pt.alpha * ratio;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * ratio + 1, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'smoke') {
          ctx.fillStyle = '#9BA2AB';
          ctx.globalAlpha = pt.alpha * ratio;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1.2 - ratio * 0.4), 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'leaves') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = i % 2 === 0 ? '#7E9F4E' : '#C98A3E';
          ctx.globalAlpha = pt.alpha;
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size, pt.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'bubbles') {
          ctx.strokeStyle = 'rgba(200, 232, 245, 0.7)';
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = pt.alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (effect === 'stars') {
          const twinkle = 0.35 + Math.abs(Math.sin(pt.life * 0.05)) * 0.65;
          ctx.fillStyle = '#F4F5F6';
          ctx.globalAlpha = twinkle;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'explosion') {
          ctx.fillStyle = ratio > 0.72 ? '#FFF3B0' : ratio > 0.42 ? '#F48C06' : ratio > 0.2 ? '#9D0208' : '#4A4E54';
          ctx.globalAlpha = pt.alpha * ratio;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (1.35 - ratio * 0.5), 0, Math.PI * 2);
          ctx.fill();
        } else if (effect === 'wind') {
          ctx.strokeStyle = 'rgba(220, 232, 244, ' + pt.alpha * Math.sin(ratio * Math.PI) + ')';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.quadraticCurveTo(pt.x + pt.size * 0.5, pt.y + Math.sin(pt.life * 0.1) * 5, pt.x + pt.size, pt.y);
          ctx.stroke();
        } else {
          ctx.fillStyle = effect === 'magic' ? color || '#D6B64C' : '#C8CCD2';
          ctx.globalAlpha = pt.alpha * Math.sin(ratio * Math.PI);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [effect, intensity, wind, color, playing]);

  if (effect === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="particle-vfx-canvas"
      data-effect={effect}
      data-intensity={intensity}
      data-wind={wind}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
