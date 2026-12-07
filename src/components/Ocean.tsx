import { useEffect, useRef } from 'react';
import shrimpImage from '../assets/pink-shrimp.webp';
import { sampleDescent, type Descent } from '../lib/descent';
import { drawRockWalls, drawSunbeams, waterGradient } from '../lib/oceanScenery';
import { TIERS, type TierId } from '../lib/tiers';
import { MAX_DEPTH } from '../lib/zones';

const clouds = [
  { x: 0.02, y: 0.19, size: 0.095 },
  { x: 0.25, y: 0.051, size: 0.34 },
  { x: 0.46, y: 0.205, size: 0.22 },
  { x: 0.62, y: 0.045, size: 0.2 },
  { x: 0.96, y: 0.19, size: 0.23 },
];

const cloudMasses = [
  [0, 5, 8, 2], [2, 4, 7, 3], [4, 3, 7, 5], [6, 1, 6, 6], [8, 0, 4, 6],
  [11, 2, 5, 6], [13, 4, 5, 4], [16, 4, 3, 4], [18, 5, 4, 3], [21, 6, 4, 2],
];

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const p = Math.max(1, Math.floor(size / 25));
  const left = Math.floor(x - 12 * p);
  const top = Math.floor(y - 4 * p);
  ctx.fillStyle = '#cedce0';
  for (const [dx, dy, width, height] of cloudMasses) {
    ctx.fillRect(left + dx * p, top + dy * p + p, width * p, height * p);
  }
  ctx.fillStyle = '#edf4ef';
  for (const [dx, dy, width, height] of cloudMasses) {
    ctx.fillRect(left + (dx + 1) * p, top + dy * p, Math.max(1, width - 1) * p, height * p);
  }
  ctx.fillStyle = '#dce8e9';
  ctx.fillRect(left + 4 * p, top + 7 * p, 12 * p, p);
}

function launch(ctx: CanvasRenderingContext2D, x: number, y: number, width: number) {
  const p = Math.max(1, Math.floor(width / 24));
  const left = Math.round(x - 12 * p);
  const top = Math.round(y - 15 * p);

  // An independently drawn, stepped research-boat silhouette.
  const block = (dx: number, dy: number, w: number, h: number) =>
    ctx.fillRect(left + dx * p, top + dy * p, w * p, h * p);
  ctx.fillStyle = '#102536';
  block(0, 12, 23, 2);
  block(2, 14, 19, 1);
  block(0, 11, 3, 1);
  block(4, 11, 15, 1);
  block(7, 8, 9, 1);
  block(8, 9, 7, 3);
  block(10, 1, 1, 8);
  block(19, 10, 5, 1);
  block(21, 11, 2, 1);
  ctx.fillStyle = '#567c92';
  block(9, 9, 1, 2);
  block(12, 9, 1, 2);
  ctx.fillStyle = '#ef557e';
  block(7, 2, 3, 3);
  block(5, 3, 2, 2);
}

function fish(ctx: CanvasRenderingContext2D, x: number, y: number, face: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * size, size);
  ctx.beginPath();
  ctx.moveTo(-1.65, -1.35);
  ctx.quadraticCurveTo(-0.6, -1.02, 0.3, -0.32);
  ctx.bezierCurveTo(1.3, -1.53, 4.7, -1.53, 5.88, -0.06);
  ctx.bezierCurveTo(5.03, 1.17, 1.52, 1.19, 0.3, 0.3);
  ctx.quadraticCurveTo(-0.54, 1.0, -1.65, 1.23);
  ctx.quadraticCurveTo(-1.25, 0, -1.65, -1.35);
  ctx.fill();
  ctx.restore();
}

function shrimp(ctx: CanvasRenderingContext2D, sprite: HTMLImageElement, x: number, y: number) {
  if (!sprite.complete || !sprite.naturalWidth) return;
  ctx.save();
  ctx.shadowColor = '#ee418380';
  ctx.shadowBlur = 8;
  ctx.drawImage(sprite, 343, 258, 533, 694, x - 4.6, y - 6, 9.2, 12);
  ctx.restore();
}

function waterline(x: number, width: number, top: number, tick: number) {
  return Math.round(top + Math.sin(x / width * 16 + tick * 0.2) + Math.sin(x / width * 29 - tick * 0.13) * 0.55);
}

const METRES_PER_SCREEN = 1_050;
const DIVER_HEIGHT = 0.61;

function drawSeafloor(ctx: CanvasRenderingContext2D, width: number, height: number, y: number) {
  if (y > height + 10) return;
  const sand = ctx.createLinearGradient(0, y, 0, y + 24);
  sand.addColorStop(0, '#405361');
  sand.addColorStop(0.28, '#263d4a');
  sand.addColorStop(1, '#101d27');
  ctx.fillStyle = sand;
  for (let x = 0; x < width; x += 2) {
    const ridge = Math.round(y + 3 * Math.sin(x / 23) + 2 * Math.cos(x / 10));
    ctx.fillRect(x, ridge, 2, height - ridge);
  }
  for (let i = 0; i < 22; i++) {
    const x = (i * 47 + 11) % width;
    const ridge = Math.round(y + 3 * Math.sin(x / 23) + 2 * Math.cos(x / 10));
    const size = 2 + (i * 3) % 6;
    ctx.fillStyle = i % 3 ? '#3c5360' : '#66808c';
    ctx.fillRect(x, ridge - size / 2, size * 2, size);
    ctx.fillRect(x + 2, ridge - size, size, size);
  }
}

function drawDepthGuides(ctx: CanvasRenderingContext2D, width: number, height: number, y: number, depth: number, scale: number, dive: Descent) {
  ctx.save();
  ctx.lineWidth = 0.35;
  ctx.font = '4.4px monospace';
  ctx.textAlign = 'left';
  for (const tier of TIERS) {
    const mark = dive.from + tier.points * 10;
    const band = y + (mark - depth) * scale;
    if (band < height * 0.16 || band > height * 0.86 || mark > MAX_DEPTH) continue;
    const landing = tier.id === dive.tier;
    const halfSpan = width * (landing ? 0.25 : 0.19);
    const line = ctx.createLinearGradient(width / 2 - halfSpan, 0, width / 2 + halfSpan, 0);
    line.addColorStop(0, tier.color + '00');
    line.addColorStop(0.5, tier.color + (landing ? 'b0' : '62'));
    line.addColorStop(1, tier.color + '2a');
    ctx.setLineDash(landing ? [] : [2, 3]);
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(width / 2 - halfSpan, band);
    ctx.lineTo(width / 2 + halfSpan, band);
    ctx.stroke();
    ctx.fillStyle = tier.color + (landing ? 'de' : '79');
    ctx.fillText('+' + tier.points + ' pts', width / 2 + halfSpan + 3, band + 1);
  }
  ctx.restore();
}

function drawDiveTrail(ctx: CanvasRenderingContext2D, width: number, height: number, x: number, y: number, tick: number, travel: number) {
  const pace = Math.sin(Math.PI * travel);
  ctx.fillStyle = '#a3d8ef';
  for (let i = 0; i < 52; i++) {
    const start = i * 17;
    const column = width * (((i * 29) % 97) / 97);
    const row = height - ((start + tick * (23 + i % 7 * 4)) % height);
    ctx.globalAlpha = (0.13 + i % 4 * 0.045) * pace;
    ctx.fillRect(Math.floor(column), Math.floor(row), 0.7, 1 + pace * (i % 5));
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#c1efffa3';
  ctx.lineWidth = 0.35;
  for (let i = 0; i < 16; i++) {
    const rise = (tick * (16 + i % 4 * 3) + 4.3 * i) % 63;
    const drift = Math.sin(i * 1.7 + tick * 1.2) * (rise + 20) * 0.21;
    ctx.globalAlpha = (1 - rise / 63) * 0.85;
    ctx.beginPath();
    ctx.arc(x + drift, y - rise - 3, 0.55 + i % 4 * 0.43, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawRarityEffect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  x: number,
  y: number,
  progress: number,
  tier: TierId,
) {
  // Use the same ocean world and diver sprite for every tier, then add local effects.
  const intensity = Math.sin(Math.PI * progress);
  ctx.save();
  if (tier === 'deep') {
    const spotlight = ctx.createRadialGradient(x, y, 9, x, y, Math.max(58, Math.min(width, height) * 0.47));
    spotlight.addColorStop(0, '#7566c020');
    spotlight.addColorStop(0.4, '#0e0e2355');
    spotlight.addColorStop(1, '#02060fe0');
    ctx.globalAlpha = intensity * 0.9;
    ctx.fillStyle = spotlight;
    ctx.fillRect(0, 0, width, height);
  } else if (tier === 'rare') {
    for (let i = 0; i < 5; i++) {
      const puffX = x + Math.sin(i * 2.8) * (i + 1) * (3 + progress * 8);
      const puffY = y + Math.cos(i * 1.8) * 13 - progress * 24;
      const ink = ctx.createRadialGradient(puffX, puffY, 2, puffX, puffY, 16 + progress * 29);
      ink.addColorStop(0, '#552034');
      ink.addColorStop(1, '#51213700');
      ctx.fillStyle = ink;
      ctx.globalAlpha = intensity * 0.51;
      ctx.fillRect(puffX - 48, puffY - 48, 96, 96);
    }
  } else if (tier === 'zillion') {
    ctx.fillStyle = '#ffcf65';
    ctx.shadowColor = '#ffc357';
    ctx.shadowBlur = 4;
    ctx.globalAlpha = intensity * 0.95;
    for (let i = 0; i < 14; i++) {
      const phase = progress * (10 + i % 3) + i * Math.PI / 7;
      const radius = 10 + 23 * intensity + i % 4 * 4;
      ctx.fillRect(Math.round(x + Math.cos(phase) * radius), Math.round(y + Math.sin(phase) * radius * 0.55), 1, 1.5);
    }
    const landing = Math.max(0, 1 - Math.abs(progress - 0.935) / 0.055);
    if (landing > 0) {
      const radius = Math.max(width, height) * 0.38;
      const flare = ctx.createRadialGradient(x, y, 0, x, y, radius);
      flare.addColorStop(0, '#fdcb69');
      flare.addColorStop(1, '#c4862100');
      ctx.globalAlpha = landing * 0.16;
      ctx.fillStyle = flare;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  } else if (tier === 'schooler' || tier === 'too-clever') {
    const vivid = tier === 'schooler' ? '#52bbde' : '#ff9853';
    ctx.fillStyle = vivid;
    ctx.globalAlpha = intensity * 0.78;
    for (let i = 0; i < 9; i++) {
      const position = i - 4;
      const swim = tier === 'schooler' ? progress * 29 - 8 : 94 * (progress - 0.5);
      const fishX = x + swim + position * 11;
      const fishY = y + Math.sin(progress * 15 + i * 0.75) * 6 + (i % 3 - 1) * 13;
      fish(ctx, Math.round(fishX), Math.round(fishY), 1, 1);
    }
  }
  ctx.restore();
}

export function Ocean({ atSurface, metres, descent, emptyLanding, reduceMotion }: { atSurface: boolean; metres: number; descent: Descent | null; emptyLanding: boolean; reduceMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef({ atSurface, metres, descent, emptyLanding, reduceMotion });

  useEffect(() => {
    sceneRef.current = { atSurface, metres, descent, emptyLanding, reduceMotion };
  }, [atSurface, metres, descent, emptyLanding, reduceMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof CanvasRenderingContext2D === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprite = new Image();
    sprite.src = shrimpImage;
    const motion = { get matches() { return sceneRef.current.reduceMotion; } };
    let frame = 0;
    let prior = -Infinity;
    let water = 0.545;
    let cameraMetres = sceneRef.current.atSurface ? 0 : sceneRef.current.metres;
    let diverBlend = 0;

    const draw = (time: number) => {
      frame = window.requestAnimationFrame(draw);
      const elapsed = Number.isFinite(prior) ? time - prior : 16;
      if (document.hidden) return;
      prior = time;
      const width = Math.max(90, Math.round(canvas.clientWidth / 3.6));
      const height = Math.max(100, Math.round(canvas.clientHeight / 3.6));
      // Draw curved silhouettes at higher resolution without changing world coordinates.
      const detail = 3;
      if (canvas.width !== width * detail || canvas.height !== height * detail) {
        canvas.width = width * detail;
        canvas.height = height * detail;
      }
      ctx.setTransform(detail, 0, 0, detail, 0, 0);

      const { atSurface: docked, metres: targetMetres, descent: activeDescent, emptyLanding: missed } = sceneRef.current;
      const fall = !docked && !motion.matches && activeDescent ? sampleDescent(activeDescent, Date.now()) : null;
      const mix = motion.matches ? 1 : 1 - Math.exp(-Math.min(elapsed, 75) / 166);
      cameraMetres = fall ? fall.depth : cameraMetres + ((docked ? 0 : targetMetres) - cameraMetres) * mix;
      const horizon = docked ? 0.545 : missed && targetMetres === 0 ? 0.33 : 0.225;
      water += (horizon - water) * mix;
      const pixelsPerMetre = height / METRES_PER_SCREEN;
      const sea = Math.round(height * water - cameraMetres * pixelsPerMetre);
      const tick = motion.matches ? 0 : time / 1000;

      const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, sea));
      sky.addColorStop(0, '#91bece');
      sky.addColorStop(1, '#dcebea');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      if (sea > height * 0.08) {
        const sunX = width * 0.84;
        const sunY = height * 0.012 + Math.min(0, water - 0.545) * height * 0.8;
        const radius = Math.max(11, Math.min(height * 0.085, width * 0.08));
        const halo = ctx.createRadialGradient(sunX, sunY, 1, sunX, sunY, radius * 1.8);
        halo.addColorStop(0, '#fff2ad');
        halo.addColorStop(0.45, '#f8e595aa');
        halo.addColorStop(1, '#f8e59500');
        ctx.fillStyle = halo;
        ctx.fillRect(sunX - radius * 2, 0, radius * 4, radius * 2);
        ctx.fillStyle = '#f2e3a9';
        for (let row = 0; row < radius * 2; row += 2) {
          const y = row - radius;
          const span = Math.round(Math.sqrt(radius * radius - y * y) / 2) * 2;
          ctx.fillRect(Math.round(sunX - span), Math.round(sunY + y), 2 * span, 2);
        }
        for (const c of clouds) {
          cloud(ctx, c.x * width, (c.y + Math.min(0, water - 0.545) * 0.45) * height, c.size * width);
        }
      }

      ctx.fillStyle = waterGradient(ctx, height, sea, pixelsPerMetre, docked);
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x < width; x++) {
        ctx.lineTo(x, Math.max(0, waterline(x, width, sea, tick)));
      }
      ctx.lineTo(width, Math.max(0, waterline(width, width, sea, tick)));
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      if (!docked) {
        drawSunbeams(ctx, width, height, sea, pixelsPerMetre, tick);
        drawRockWalls(ctx, width, height, -sea / pixelsPerMetre, pixelsPerMetre);
      }

      for (let i = 0; i < 66; i++) {
        const x = (i * 127 + tick * (i % 3 + 1) * 0.4) % width;
        const worldDepth = cameraMetres + ((i * 211 - cameraMetres) % METRES_PER_SCREEN + METRES_PER_SCREEN) % METRES_PER_SCREEN;
        const y = docked ? Math.max(sea, 0) + 3 + (i * 31 % Math.max(1, height - Math.max(sea, 0))) :
          Math.max(sea + 1, (worldDepth - cameraMetres) * pixelsPerMetre);
        const alpha = i % 7 === 0 ? 0.21 : 0.08;
        ctx.fillStyle = `rgba(166,209,234,${alpha})`;
        ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
      }

      const boatX = width * (width < 130 ? 0.22 : 0.30);
      if (sea > 4) launch(ctx, boatX, waterline(boatX, width, sea, tick) + 1, width * 0.107);

      ctx.fillStyle = '#071c2c';
      for (let i = 0; i < 9; i++) {
        const position = width * (0.286 + i * 0.193) - tick * (0.7 + i * 0.29);
        const x = ((position % width) + width) % width;
        const fishDepth = 60 + i * 135;
        const y = docked ? sea + height * (0.035 + (i * 11 % 17) * 0.016) : sea + fishDepth * pixelsPerMetre;
        if (y > 0 && y < height) fish(ctx, x, y + Math.sin(tick * 0.9 + i) * 1.2, 1, 0.66 + (i % 4) * 0.14);
      }
      if (!docked) {
        const floor = height * (DIVER_HEIGHT + 0.075) + (MAX_DEPTH - cameraMetres) * pixelsPerMetre;
        drawSeafloor(ctx, width, height, floor);
      }
      {
        diverBlend += ((fall ? 1 : 0) - diverBlend) * (motion.matches ? 1 : 0.15);
        const markerX = fall ? width * (0.5 + fall.drift / Math.max(1, canvas.clientWidth)) :
          width * (docked ? 0.54 : 0.174 + 0.326 * diverBlend);
        const markerY = height * (fall?.screenY ?? (docked ? 0.575 : DIVER_HEIGHT));
        if (fall && activeDescent) {
          drawRarityEffect(ctx, width, height, markerX, markerY, fall.progress, activeDescent.tier);
          drawDepthGuides(ctx, width, height, markerY, fall.depth, pixelsPerMetre, activeDescent);
          drawDiveTrail(ctx, width, height, markerX, markerY, tick, fall.travel);
        }
        if (!fall) shrimp(ctx, sprite, markerX, markerY + 1.4 * Math.sin(tick * 1.15));
        ctx.strokeStyle = '#a3d8ef60';
        for (let i = 0; i < 3; i++) {
          const rise = (tick * (1.8 + i * 0.2) + i * 6) % 22;
          ctx.strokeRect(Math.round(markerX + i * 3 + rise * 0.12), Math.round(markerY - 5 - rise), i === 2 ? 2 : 1, i === 2 ? 2 : 1);
        }
      }
    };

    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvasRef} className="ocean-scene" aria-hidden="true" />;
}
