// Ember Vale — the renderer: the valley, the day/night sky and light, Ash, the
// wolves, the campfire glow, particles, and the HUD (health, hunger, clock,
// inventory, days survived). Everything is drawn in screen space on a fixed
// 1280x720 logical field scaled to the canvas, so a screenshot never has a black
// backdrop behind the world.

import {
  CAMPFIRE, FIELD, NODES, PALETTE, PLAYER, POND, SHELTER, WOLF,
} from './config.js';
import { cycleFraction, clockLabel, phaseOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CONTROLS = [
  'WASD / Arrows — walk    Shift — sprint',
  'E or click a tree, rock or bush — gather',
  'Space or click a wolf — lantern swing',
  '1 — build campfire (5 Wood + 3 Stone)',
  '2 — build shelter wall (8 Wood + 4 Fiber)',
  '3 — eat a berry    P — pause    M — mute',
];

function skyColors(phase, t) {
  // Returns [top, horizon] for the sky gradient.
  if (phase === 'day') return ['#7ec0ee', '#cfeef7'];
  if (phase === 'dusk') {
    const k = (t - 90) / 15;
    return [mix('#7ec0ee', '#3a2d5e', k), mix('#cfeef7', '#ff9a4d', k)];
  }
  if (phase === 'night') return ['#0b1030', '#1d2a4d'];
  const k = (t - 140) / 10; // dawn
  return [mix('#0b1030', '#7ec0ee', k), mix('#1d2a4d', '#ffd9a0', k)];
}

function mix(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const out = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${out[0]}, ${out[1]}, ${out[2]})`;
}

function grassColor(phase, t) {
  if (phase === 'day') return PALETTE.grassDay;
  if (phase === 'dusk') return PALETTE.grassDusk;
  if (phase === 'night') return PALETTE.grassNight;
  return PALETTE.grassDawn;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = PALETTE.hudBarBg;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, Math.max(4, (w - 4) * frac), h - 4, 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 6);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
}

/** Create the renderer for a canvas. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / rect.width);
    const py = (clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
  }

  function drawGround(world) {
    const phase = phaseOf(world.time);
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    const [top, horizon] = skyColors(phase, world.time);
    grad.addColorStop(0, top);
    grad.addColorStop(0.45, horizon);
    grad.addColorStop(0.46, grassColor(phase, world.time));
    grad.addColorStop(1, grassColor(phase, world.time));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    // Distant hills along the top edge.
    ctx.fillStyle = phase === 'night' ? '#1a2a22' : '#4d7a3d';
    ctx.beginPath();
    ctx.moveTo(0, 210);
    ctx.quadraticCurveTo(220, 130, 480, 200);
    ctx.quadraticCurveTo(760, 120, 1040, 195);
    ctx.quadraticCurveTo(1180, 150, 1280, 200);
    ctx.lineTo(1280, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    // Stars and moon at night.
    if (phase === 'night' || phase === 'dusk') {
      const alpha = phase === 'night' ? 0.9 : 0.4;
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      for (let i = 0; i < 60; i++) {
        const sx = (i * 197.3) % FIELD.width;
        const sy = (i * 89.7) % 200;
        const s = (i % 3) + 1;
        ctx.fillRect(sx, sy, s, s);
      }
      ctx.fillStyle = '#f5efdd';
      ctx.beginPath();
      ctx.arc(1120, 90, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = phase === 'night' ? '#0b1030' : '#3a2d5e';
      ctx.beginPath();
      ctx.arc(1132, 82, 30, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sun by day.
    if (phase === 'day' || phase === 'dawn') {
      const frac = cycleFraction(world.time);
      const sx = 120 + frac * 1040;
      const sy = 150 - Math.sin(frac * Math.PI) * 70;
      ctx.fillStyle = '#ffdf6b';
      ctx.beginPath();
      ctx.arc(sx, sy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 223, 107, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, 46, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grass texture: soft patches.
    ctx.fillStyle = phase === 'night' ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 40; i++) {
      const gx = (i * 173.1) % FIELD.width;
      const gy = 240 + ((i * 97.3) % 440);
      ctx.beginPath();
      ctx.ellipse(gx, gy, 26 + (i % 5) * 6, 10 + (i % 3) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pond.
    const pondNight = phase === 'night';
    ctx.fillStyle = pondNight ? PALETTE.pondNight : PALETTE.pond;
    ctx.beginPath();
    ctx.ellipse(POND.x, POND.y, POND.radius, POND.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(POND.x, POND.y, POND.radius - 8, POND.radius * 0.72 - 8, 0, 0.2, Math.PI * 0.9);
    ctx.stroke();
  }

  function drawNode(node, time) {
    const base = NODES[node.kind];
    const shrink = 0.55 + 0.45 * (node.hits / node.maxHits);
    ctx.save();
    ctx.translate(node.x, node.y);
    if (node.kind === 'tree') {
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(-5, -6, 10, 22);
      ctx.fillStyle = PALETTE.treeLeaf;
      ctx.beginPath();
      ctx.arc(0, -18 * shrink, 26 * shrink, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeLeafDark;
      ctx.beginPath();
      ctx.arc(-9, -12 * shrink, 16 * shrink, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(10, -14 * shrink, 14 * shrink, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(-22 * shrink, 10);
      ctx.lineTo(-12 * shrink, -16 * shrink);
      ctx.lineTo(8 * shrink, -20 * shrink);
      ctx.lineTo(22 * shrink, 2);
      ctx.lineTo(16 * shrink, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(-12 * shrink, -16 * shrink);
      ctx.lineTo(8 * shrink, -20 * shrink);
      ctx.lineTo(14 * shrink, 8);
      ctx.lineTo(-6 * shrink, 10);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = '#3a6b2f';
      ctx.beginPath();
      ctx.arc(-8, 2, 14 * shrink, 0, Math.PI * 2);
      ctx.arc(8, 0, 15 * shrink, 0, Math.PI * 2);
      ctx.arc(0, -8, 13 * shrink, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      const berries = node.hits;
      const spots = [[-10, -4], [6, -10], [10, 4], [-2, 6]];
      for (let i = 0; i < berries; i++) {
        ctx.beginPath();
        ctx.arc(spots[i][0], spots[i][1], 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Fiber plant: tall grass tufts.
      ctx.strokeStyle = PALETTE.fiber;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const sway = Math.sin(time * 1.4 + node.phase) * 3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6, 8);
        ctx.quadraticCurveTo(i * 6 + sway, -8, i * 7 + sway * 1.6, -18 - Math.abs(i) * -2);
        ctx.stroke();
      }
    }
    ctx.restore();
    void base;
  }

  function drawStructure(s, time) {
    if (s.kind === 'campfire') {
      // Stone ring.
      ctx.fillStyle = PALETTE.rockDark;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Logs.
      ctx.strokeStyle = PALETTE.treeTrunk;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x - 12, s.y + 4);
      ctx.lineTo(s.x + 12, s.y - 4);
      ctx.moveTo(s.x + 12, s.y + 4);
      ctx.lineTo(s.x - 12, s.y - 4);
      ctx.stroke();
      // Flame.
      const flick = Math.sin(time * 9 + s.x) * 3;
      ctx.fillStyle = PALETTE.fireEdge;
      ctx.beginPath();
      ctx.moveTo(s.x - 10, s.y);
      ctx.quadraticCurveTo(s.x - 12, s.y - 22 - flick, s.x, s.y - 30 - flick);
      ctx.quadraticCurveTo(s.x + 12, s.y - 22 - flick, s.x + 10, s.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireMid;
      ctx.beginPath();
      ctx.moveTo(s.x - 6, s.y);
      ctx.quadraticCurveTo(s.x - 7, s.y - 14, s.x, s.y - 20 - flick * 0.6);
      ctx.quadraticCurveTo(s.x + 7, s.y - 14, s.x + 6, s.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 6, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Shelter wall / lean-to: posts and a slanted roof.
      ctx.fillStyle = '#7a5a38';
      ctx.fillRect(s.x - SHELTER.width / 2, s.y - SHELTER.height / 2 - 26, 8, 44);
      ctx.fillRect(s.x + SHELTER.width / 2 - 8, s.y - SHELTER.height / 2 - 26, 8, 44);
      ctx.fillStyle = '#a67c4e';
      ctx.beginPath();
      ctx.moveTo(s.x - SHELTER.width / 2 - 6, s.y - SHELTER.height / 2 - 24);
      ctx.lineTo(s.x + SHELTER.width / 2 + 6, s.y - SHELTER.height / 2 - 24);
      ctx.lineTo(s.x + SHELTER.width / 2 - 2, s.y - SHELTER.height / 2 + 2);
      ctx.lineTo(s.x - SHELTER.width / 2 + 2, s.y - SHELTER.height / 2 + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a6b48';
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(s.x - SHELTER.width / 2 + 6 + i * 17, s.y - SHELTER.height / 2 + 2, 3, 14);
      }
    }
  }

  function drawPlayer(world) {
    const p = world.player;
    const bob = p.moving ? Math.sin(world.time * 12) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.3);
    if (p.hurtTimer > 0) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(world.time * 30);
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(14, -8, 13, 12);
    ctx.quadraticCurveTo(0, 17, -13, 12);
    ctx.quadraticCurveTo(-14, -8, 0, -20);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(6, 12);
    ctx.lineTo(-6, 12);
    ctx.closePath();
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.arc(0, -18, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(Math.cos(p.facing) * 3, -18 + Math.sin(p.facing) * 2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Lantern in the facing hand.
    const lx = Math.cos(p.facing) * 20;
    const ly = Math.sin(p.facing) * 12 - 2;
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(p.facing) * 10, -4);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.fillStyle = PALETTE.lantern;
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 207, 94, 0.3)';
    ctx.beginPath();
    ctx.arc(lx, ly, 10, 0, Math.PI * 2);
    ctx.fill();
    // Lantern swing arc.
    if (p.swingTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 207, 94, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 52, p.facing - 1.1, p.facing + 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWolf(wolf) {
    ctx.save();
    ctx.translate(wolf.x, wolf.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 14, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(wolf.angle);
    // Body, head, ears, tail.
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(20, -2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(16, -10);
    ctx.lineTo(20, -18);
    ctx.lineTo(23, -9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.quadraticCurveTo(-30, -6, -28, 6);
    ctx.quadraticCurveTo(-20, 6, -18, 2);
    ctx.fill();
    // Snout + eye.
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.moveTo(26, -4);
    ctx.lineTo(32, 0);
    ctx.lineTo(26, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5a4d';
    ctx.beginPath();
    ctx.arc(21, -5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Warning marker when the wolf is closing in — large, with a dark
    // outline so it reads at a glance against the night.
    if (wolf.state === 'windup' || wolf.state === 'lunge') {
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10, 8, 6, 0.85)';
      ctx.strokeText('!', wolf.x, wolf.y - 40);
      ctx.fillStyle = '#ff3b30';
      ctx.fillText('!', wolf.x, wolf.y - 40);
    }
  }

  function drawNightOverlay(world) {
    const phase = phaseOf(world.time);
    if (phase !== 'night' && phase !== 'dusk') return;
    const darkness = phase === 'night' ? 0.42 : 0.18;
    ctx.save();
    ctx.fillStyle = `rgba(6, 10, 34, ${darkness})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Cut warm light holes around campfires and the lantern.
    ctx.globalCompositeOperation = 'destination-out';
    for (const s of world.structures) {
      if (s.kind !== 'campfire') continue;
      const g = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, CAMPFIRE.lightRadius);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, CAMPFIRE.lightRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    const p = world.player;
    const lg = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, 110);
    lg.addColorStop(0, 'rgba(0,0,0,0.9)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Warm glow tint over the lit areas.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of world.structures) {
      if (s.kind !== 'campfire') continue;
      const g = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, CAMPFIRE.glowRadius);
      g.addColorStop(0, 'rgba(255, 150, 50, 0.20)');
      g.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, CAMPFIRE.glowRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHUD(world, muted) {
    const phase = phaseOf(world.time);
    // Top-left: health + hunger.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, 14, 12, 250, 64, 10);
    ctx.fill();
    drawBar(ctx, 24, 22, 210, 18, world.health / PLAYER.maxHealth, PALETTE.health, `Health ${Math.ceil(world.health)}`);
    drawBar(ctx, 24, 46, 210, 18, world.hunger / PLAYER.maxHunger, PALETTE.hunger, `Hunger ${Math.ceil(world.hunger)}`);

    // Top-centre: sun/moon dial + clock label.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, FIELD.width / 2 - 130, 12, 260, 56, 10);
    ctx.fill();
    const frac = cycleFraction(world.time);
    const dialX = FIELD.width / 2 - 100;
    const dialY = 40;
    ctx.strokeStyle = 'rgba(245,239,221,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 16, Math.PI, 0);
    ctx.stroke();
    const ang = Math.PI + frac * Math.PI;
    const bx = dialX + Math.cos(ang) * 16;
    const by = dialY + Math.sin(ang) * 16;
    ctx.fillStyle = phase === 'night' ? '#f5efdd' : '#ffdf6b';
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(clockLabel(world.day, world.time), dialX + 30, dialY - 2);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245,239,221,0.8)';
    ctx.fillText(phase === 'night' ? 'Wolves hunt at night' : 'Gather by day, survive the night', dialX + 30, dialY + 16);

    // Top-right: days survived + resources gathered.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, FIELD.width - 224, 12, 210, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Days survived: ${world.day - 1}`, FIELD.width - 212, 32);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`Gathered: ${world.gathered}   Built: ${world.built}`, FIELD.width - 212, 54);
    ctx.fillText(`Wolves driven off: ${world.wolvesDrivenOff}`, FIELD.width - 212, 70 - 6);

    // Bottom: inventory bar.
    const items = [
      ['Wood', world.inventory.wood, '#a9743f'],
      ['Stone', world.inventory.stone, '#9a9aa2'],
      ['Berries', world.inventory.berries, '#c94f6d'],
      ['Fiber', world.inventory.fiber, '#b8c46a'],
    ];
    const barW = 440;
    const barX = (FIELD.width - barW) / 2;
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, barX, FIELD.height - 52, barW, 40, 10);
    ctx.fill();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    items.forEach(([label, count, color], i) => {
      const x = barX + 55 + i * 110;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x - 34, FIELD.height - 32, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(`${label} ${count}`, x + 8, FIELD.height - 32);
    });

    // Build hints, bottom-left.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, 14, FIELD.height - 52, 250, 40, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1 Campfire  5 Wood + 3 Stone', 24, FIELD.height - 38);
    ctx.fillText('2 Shelter  8 Wood + 4 Fiber   •   3 Eat berry', 24, FIELD.height - 20);

    // Announcement message.
    if (world.message) {
      ctx.fillStyle = 'rgba(12, 18, 12, 0.7)';
      const w = ctx.measureText(world.message).width + 28;
      roundRect(ctx, (FIELD.width - w) / 2, 84, w, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd98a';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, FIELD.width / 2, 100);
    }

    if (muted) {
      ctx.fillStyle = 'rgba(245,239,221,0.85)';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Muted (M)', FIELD.width - 16, FIELD.height - 62);
    }
  }

  function drawPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 12, 8, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 620;
    const h = 120 + lines.length * 26;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = 'rgba(14, 20, 14, 0.92)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, FIELD.width / 2, y + 48);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '15px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, y + 96 + i * 26);
    });
  }

  function drawTitle(world) {
    drawGround(world);
    // Pose Ash by a campfire on the title screen.
    drawStructure({ kind: 'campfire', x: 640, y: 470 }, world.time);
    const posed = { ...world, player: { ...world.player, x: 600, y: 500, facing: 0.3 } };
    drawPlayer(posed);
    ctx.fillStyle = 'rgba(8, 12, 8, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.title;
    ctx.font = 'bold 64px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Ember Vale', FIELD.width / 2, 150);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText('One wanderer. One valley. Survive the night.', FIELD.width / 2, 198);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Gather wood, stone, berries and fiber by day — build a campfire and a shelter,', FIELD.width / 2, 232);
    ctx.fillText('and keep the wolves at bay until dawn. How many days can Ash survive?', FIELD.width / 2, 256);
    // Controls panel.
    const w = 560;
    const h = 40 + CONTROLS.length * 26;
    const x = (FIELD.width - w) / 2;
    const y = 300;
    ctx.fillStyle = 'rgba(14, 20, 14, 0.88)';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.5)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '14px system-ui, sans-serif';
    CONTROLS.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, y + 30 + i * 26);
    });
    ctx.fillStyle = PALETTE.title;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press Enter or click to start', FIELD.width / 2, y + h + 36);
  }

  function draw(world, screen, muted) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    drawGround(world);
    // Draw order: nodes, structures, wolves, player, particles, floats.
    const sorted = [
      ...world.nodes.map((n) => ({ y: n.y, draw: () => drawNode(n, world.time) })),
      ...world.structures.map((s) => ({ y: s.y, draw: () => drawStructure(s, world.time) })),
      ...world.wolves.map((w) => ({ y: w.y, draw: () => drawWolf(w) })),
      { y: world.player.y, draw: () => drawPlayer(world) },
    ].sort((a, b) => a.y - b.y);
    for (const item of sorted) item.draw();
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of world.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    drawNightOverlay(world);
    // Night vignette.
    if (phaseOf(world.time) === 'night') {
      const vg = ctx.createRadialGradient(
        FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.35,
        FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.75,
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    drawHUD(world, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['Press P to keep surviving.'], '#ffd98a');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The vale claims another wanderer', [
        `Ash survived ${world.day - 1} day${world.day - 1 === 1 ? '' : 's'} and gathered ${world.gathered} resources.`,
        `Built ${world.built} structure${world.built === 1 ? '' : 's'} • drove off ${world.wolvesDrivenOff} wolves.`,
        'Press R to try again.',
      ], '#e5484d');
    }
  }

  return { draw, resize, toWorld };
}
