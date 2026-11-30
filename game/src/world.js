// Ember Vale — the world: player, day/night clock, hunger and health, gathering,
// building, wolves, and the score. Pure logic: no drawing, no browser, a fixed
// 1/60 s step returning event flags the renderer and the audio layer consume.

import {
  CAMPFIRE, COSTS, DAY_LENGTH, DAY_END, DUSK_END, FIELD, NEEDS, NIGHT_END,
  NODES, PLAYER, POND, SHELTER, WOLF,
} from './config.js';
import { intBetween } from './random.js';

export const EVENT_CHOP = 'chop';
export const EVENT_PICKUP = 'pickup';
export const EVENT_EAT = 'eat';
export const EVENT_BUILD = 'build';
export const EVENT_DENIED = 'denied';
export const EVENT_SWING = 'swing';
export const EVENT_BITE = 'bite';
export const EVENT_HOWL = 'howl';
export const EVENT_DAWN = 'dawn';
export const EVENT_WOLF_FLEE = 'wolfFlee';
export const EVENT_OVER = 'gameover';

const MARGIN = 26;

/** Day phase for a clock time in seconds. */
export function phaseOf(time) {
  if (time < DAY_END) return 'day';
  if (time < DUSK_END) return 'dusk';
  if (time < NIGHT_END) return 'night';
  return 'dawn';
}

/** Human label for the clock, e.g. "Day 1 — Afternoon". */
export function clockLabel(day, time) {
  const phase = phaseOf(time);
  const part = phase === 'day' ? (time < 45 ? 'Morning' : 'Afternoon')
    : phase === 'dusk' ? 'Dusk'
    : phase === 'night' ? 'Night' : 'Dawn';
  return `Day ${day} — ${part}`;
}

/** Fraction of the day cycle elapsed, for the sun/moon dial. */
export function cycleFraction(time) {
  return time / DAY_LENGTH;
}

function scatter(random, count, avoid) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < 400) {
    guard++;
    const x = 70 + random() * (FIELD.width - 140);
    const y = 70 + random() * (FIELD.height - 140);
    if (Math.hypot(x - FIELD.width / 2, y - FIELD.height / 2) < 110) continue;
    if (Math.hypot(x - POND.x, y - POND.y) < POND.radius + 45) continue;
    if (avoid.some((s) => Math.hypot(x - s.x, y - s.y) < 70)) continue;
    spots.push({ x, y });
  }
  return spots;
}

/** Create a fresh world from a seeded random function. */
export function createWorld(random) {
  const nodes = [];
  const defs = [
    ['tree', 6], ['rock', 4], ['bush', 4], ['fiber', 5],
  ];
  for (const [kind, count] of defs) {
    const base = NODES[kind];
    for (const spot of scatter(random, count, nodes)) {
      nodes.push({
        kind, x: spot.x, y: spot.y,
        hits: base.hits, maxHits: base.hits,
        radius: base.radius, phase: random() * Math.PI * 2,
      });
    }
  }
  return {
    random,
    time: 20, // start mid-morning so the first day is for gathering
    day: 1,
    player: {
      x: FIELD.width / 2, y: FIELD.height / 2 + 40,
      facing: -Math.PI / 2, swingTimer: 0, gatherTimer: 0, hurtTimer: 0,
      moving: false, sprinting: false,
    },
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    inventory: { wood: 0, stone: 0, berries: 0, fiber: 0 },
    nodes,
    structures: [],
    wolves: [],
    floats: [],
    particles: [],
    gathered: 0,
    built: 0,
    wolvesDrivenOff: 0,
    over: false,
    overAt: null,
    spawnTimer: 14,
    howledTonight: false,
    message: '',
    messageTimer: 0,
    nightCount: 0,
  };
}

function announce(world, text) {
  world.message = text;
  world.messageTimer = 3;
}

function addFloat(world, x, y, text, color) {
  world.floats.push({ x, y, text, life: 1, color: color ?? '#f5efdd' });
}

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = world.random() * Math.PI * 2;
    const v = (speed ?? 60) * (0.4 + world.random() * 0.8);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: 0.5 + world.random() * 0.4, maxLife: 0.9,
      color, size: 2 + world.random() * 3,
    });
  }
}

function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const node of world.nodes) {
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestDist) {
      best = node;
      bestDist = d;
    }
  }
  return best;
}

function nearStructure(world, kind, x, y, dist) {
  return world.structures.some((s) => s.kind === kind && Math.hypot(s.x - x, s.y - y) < dist);
}

function tryBuild(world, kind, cost) {
  const inv = world.inventory;
  for (const key of Object.keys(cost)) {
    if (inv[key] < cost[key]) {
      const need = Object.entries(cost).map(([k, v]) => `${v} ${k[0].toUpperCase() + k.slice(1)}`).join(' + ');
      announce(world, `Need ${need} to build`);
      return EVENT_DENIED;
    }
  }
  const p = world.player;
  // Try the facing direction first, then the other three sides: building next to
  // something you just built should pick the free side, not fail.
  for (let turn = 0; turn < 4; turn++) {
    const angle = p.facing + turn * (Math.PI / 2);
    const bx = p.x + Math.cos(angle) * 52;
    const by = p.y + Math.sin(angle) * 52;
    const x = Math.max(50, Math.min(FIELD.width - 50, bx));
    const y = Math.max(50, Math.min(FIELD.height - 50, by));
    if (Math.hypot(x - POND.x, y - POND.y) < POND.radius + 30) continue;
    if (world.structures.some((s) => Math.hypot(s.x - x, s.y - y) < 70)) continue;
    if (world.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 45)) continue;
    for (const key of Object.keys(cost)) inv[key] -= cost[key];
    world.structures.push({ kind, x, y, builtAt: world.time });
    world.built++;
    addFloat(world, x, y - 30, kind === 'campfire' ? 'Campfire built!' : 'Shelter built!', '#ffd98a');
    burst(world, x, y, '#ffcf5e', 14, 80);
    return EVENT_BUILD;
  }
  announce(world, 'No room to build here');
  return EVENT_DENIED;
}

function spawnWolf(world) {
  const edge = intBetween(world.random, 0, 3);
  let x;
  let y;
  if (edge === 0) { x = 30; y = 60 + world.random() * (FIELD.height - 120); }
  else if (edge === 1) { x = FIELD.width - 30; y = 60 + world.random() * (FIELD.height - 120); }
  else if (edge === 2) { y = 30; x = 60 + world.random() * (FIELD.width - 120); }
  else { y = FIELD.height - 30; x = 60 + world.random() * (FIELD.width - 120); }
  world.wolves.push({
    x, y, hp: WOLF.health, state: 'stalk', stateT: 0,
    biteCd: 0, lx: 0, ly: 0, angle: 0,
  });
  if (!world.howledTonight) {
    world.howledTonight = true;
    announce(world, 'A howl in the dark — wolves are near!');
    return EVENT_HOWL;
  }
  return null;
}

function updateWolf(world, wolf, dt, events) {
  const p = world.player;
  const dx = p.x - wolf.x;
  const dy = p.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  wolf.biteCd = Math.max(0, wolf.biteCd - dt);
  wolf.stateT += dt;

  if (wolf.state === 'flee' || wolf.state === 'retreat') {
    const awayX = wolf.state === 'flee' ? -dx / dist : 0;
    const awayY = wolf.state === 'flee' ? -dy / dist : 0;
    let tx;
    let ty;
    if (wolf.state === 'retreat') {
      // Run to the nearest edge at dawn.
      const edges = [
        [wolf.x, 20], [wolf.x, FIELD.height - 20],
        [20, wolf.y], [FIELD.width - 20, wolf.y],
      ];
      let best = edges[0];
      let bestD = Infinity;
      for (const e of edges) {
        const d = Math.hypot(e[0] - wolf.x, e[1] - wolf.y);
        if (d < bestD) { best = e; bestD = d; }
      }
      tx = best[0] - wolf.x;
      ty = best[1] - wolf.y;
    } else {
      tx = awayX;
      ty = awayY;
    }
    const len = Math.hypot(tx, ty) || 1;
    wolf.x += (tx / len) * 210 * dt;
    wolf.y += (ty / len) * 210 * dt;
    wolf.angle = Math.atan2(ty, tx);
    if (wolf.x < 24 || wolf.x > FIELD.width - 24 || wolf.y < 24 || wolf.y > FIELD.height - 24
      || (wolf.state === 'flee' && wolf.stateT > WOLF.fleeTime)) {
      wolf.gone = true;
    }
    return;
  }

  // Wolves keep out of a campfire's light.
  const fire = world.structures.find((s) => s.kind === 'campfire'
    && Math.hypot(s.x - wolf.x, s.y - wolf.y) < WOLF.campfireKeepOut);
  if (wolf.state === 'stalk') {
    if (dist < 115) {
      wolf.state = 'windup';
      wolf.stateT = 0;
    } else if (fire) {
      // Circle the fire instead of walking through its light.
      const fx = wolf.x - fire.x;
      const fy = wolf.y - fire.y;
      const fl = Math.hypot(fx, fy) || 1;
      wolf.x += (-fy / fl) * WOLF.stalkSpeed * 0.7 * dt;
      wolf.y += (fx / fl) * WOLF.stalkSpeed * 0.7 * dt;
      wolf.angle = Math.atan2(dy, dx);
    } else {
      wolf.x += (dx / dist) * WOLF.stalkSpeed * dt;
      wolf.y += (dy / dist) * WOLF.stalkSpeed * dt;
      wolf.angle = Math.atan2(dy, dx);
    }
  } else if (wolf.state === 'windup') {
    wolf.angle = Math.atan2(dy, dx);
    if (wolf.stateT >= WOLF.lungeWindup) {
      wolf.state = 'lunge';
      wolf.stateT = 0;
      wolf.lx = dx / dist;
      wolf.ly = dy / dist;
    }
  } else if (wolf.state === 'lunge') {
    wolf.x += wolf.lx * WOLF.lungeSpeed * dt;
    wolf.y += wolf.ly * WOLF.lungeSpeed * dt;
    if (wolf.stateT > 0.38) {
      wolf.state = 'stalk';
      wolf.stateT = 0;
    }
  }

  if (dist < WOLF.biteRange && wolf.biteCd <= 0 && !world.over) {
    wolf.biteCd = WOLF.biteCooldown;
    world.health = Math.max(0, world.health - NEEDS.biteDamage);
    p.hurtTimer = 0.6;
    const kb = 26;
    p.x = Math.max(MARGIN, Math.min(FIELD.width - MARGIN, p.x + (dx / dist) * kb));
    p.y = Math.max(MARGIN, Math.min(FIELD.height - MARGIN, p.y + (dy / dist) * kb));
    burst(world, p.x, p.y, '#e5484d', 10, 90);
    events.push(EVENT_BITE);
    announce(world, 'A wolf bit you!');
    if (world.health <= 0) {
      world.over = true;
      world.overAt = world.time;
      events.push(EVENT_OVER);
    }
  }
}

/**
 * Advance the world one fixed step. `inp` is
 * { mx, my, sprint, gather, swing, buildCampfire, buildShelter, eat, click, clickX, clickY }.
 * Returns the events that fired this step.
 */
export function stepWorld(world, inp, dt) {
  const events = [];
  if (world.over) return events;
  const p = world.player;

  // --- clock ---
  const prevPhase = phaseOf(world.time);
  world.time += dt;
  if (world.time >= DAY_LENGTH) {
    world.time -= DAY_LENGTH;
    world.day++;
    world.howledTonight = false;
  }
  const phase = phaseOf(world.time);
  if (prevPhase === 'night' && phase === 'dawn') {
    events.push(EVENT_DAWN);
    announce(world, `Dawn breaks — you survived the night!`);
    for (const wolf of world.wolves) {
      if (wolf.state !== 'flee') {
        wolf.state = 'retreat';
        wolf.stateT = 0;
      }
    }
  }
  if (phase === 'night' && world.nightCount < world.day) world.nightCount = world.day;

  // --- movement ---
  const speed = inp.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const moving = inp.mx !== 0 || inp.my !== 0;
  p.moving = moving;
  p.sprinting = moving && inp.sprint;
  if (moving) {
    p.facing = Math.atan2(inp.my, inp.mx);
    p.x += inp.mx * speed * dt;
    p.y += inp.my * speed * dt;
  }
  p.x = Math.max(MARGIN, Math.min(FIELD.width - MARGIN, p.x));
  p.y = Math.max(MARGIN, Math.min(FIELD.height - MARGIN, p.y));
  // Push out of the pond.
  const pondD = Math.hypot(p.x - POND.x, p.y - POND.y);
  if (pondD < POND.radius + PLAYER.radius) {
    const push = (POND.radius + PLAYER.radius - pondD) || 1;
    p.x += ((p.x - POND.x) / (pondD || 1)) * push;
    p.y += ((p.y - POND.y) / (pondD || 1)) * push;
  }
  // Push out of solid nodes and campfires.
  for (const node of world.nodes) {
    const d = Math.hypot(p.x - node.x, p.y - node.y);
    const min = node.radius * 0.7 + PLAYER.radius;
    if (d < min && d > 0) {
      p.x += ((p.x - node.x) / d) * (min - d);
      p.y += ((p.y - node.y) / d) * (min - d);
    }
  }
  for (const s of world.structures) {
    if (s.kind === 'campfire') {
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      const min = 22 + PLAYER.radius;
      if (d < min && d > 0) {
        p.x += ((p.x - s.x) / d) * (min - d);
        p.y += ((p.y - s.y) / d) * (min - d);
      }
    } else {
      // Shelter wall: axis-aligned box.
      const hw = SHELTER.width / 2;
      const hh = SHELTER.height / 2;
      if (Math.abs(p.x - s.x) < hw + PLAYER.radius && Math.abs(p.y - s.y) < hh + PLAYER.radius) {
        const ox = hw + PLAYER.radius - Math.abs(p.x - s.x);
        const oy = hh + PLAYER.radius - Math.abs(p.y - s.y);
        if (ox < oy) p.x += (p.x > s.x ? ox : -ox);
        else p.y += (p.y > s.y ? oy : -oy);
      }
    }
  }

  // --- hunger and health ---
  const night = phase === 'night';
  let drain = night ? NEEDS.hungerDrainNight : NEEDS.hungerDrainDay;
  if (p.sprinting) drain += NEEDS.hungerDrainSprint;
  world.hunger = Math.max(0, world.hunger - drain * dt);
  if (world.hunger > PLAYER.maxHunger / 2) {
    let regen = NEEDS.healthRegen;
    if (nearStructure(world, 'campfire', p.x, p.y, 170)) regen += NEEDS.campfireRegen;
    if (nearStructure(world, 'shelter', p.x, p.y, 180)) regen += NEEDS.shelterRegen;
    world.health = Math.min(PLAYER.maxHealth, world.health + regen * dt);
  } else if (world.hunger <= 0) {
    world.health = Math.max(0, world.health - NEEDS.starveDamage * dt);
    if (world.health <= 0) {
      world.over = true;
      world.overAt = world.time;
      events.push(EVENT_OVER);
      return events;
    }
  }

  // --- timers ---
  p.swingTimer = Math.max(0, p.swingTimer - dt);
  p.gatherTimer = Math.max(0, p.gatherTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  world.messageTimer = Math.max(0, world.messageTimer - dt);
  if (world.messageTimer === 0) world.message = '';

  // --- click: gather a node near the click, or swing toward the click ---
  if (inp.click) {
    const node = nearestNode(world, inp.clickX, inp.clickY, 60);
    if (node && Math.hypot(node.x - p.x, node.y - p.y) < PLAYER.gatherRange + 40) {
      inp.gather = true;
    } else {
      p.facing = Math.atan2(inp.clickY - p.y, inp.clickX - p.x);
      inp.swing = true;
    }
  }

  // --- gather ---
  if (inp.gather && p.gatherTimer <= 0) {
    const node = nearestNode(world, p.x, p.y, PLAYER.gatherRange);
    if (node) {
      p.gatherTimer = PLAYER.gatherCooldown;
      const base = NODES[node.kind];
      node.hits--;
      world.inventory[base.yield]++;
      world.gathered++;
      addFloat(world, node.x, node.y - node.radius - 8, `+1 ${base.label}`, '#ffe9a8');
      burst(world, node.x, node.y, base.kind === 'tree' ? '#7ec850' : '#e8d8b0', 6, 55);
      events.push(node.kind === 'tree' || node.kind === 'rock' ? EVENT_CHOP : EVENT_PICKUP);
      if (node.hits <= 0) {
        world.nodes.splice(world.nodes.indexOf(node), 1);
        burst(world, node.x, node.y, '#ffffff', 10, 70);
      }
    }
  }

  // --- lantern swing ---
  if (inp.swing && p.swingTimer <= 0) {
    p.swingTimer = PLAYER.swingCooldown;
    events.push(EVENT_SWING);
    let hitAny = false;
    for (const wolf of world.wolves) {
      const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
      if (d > PLAYER.swingRange) continue;
      const ang = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.swingArc) continue;
      hitAny = true;
      wolf.hp -= WOLF.swingDamage;
      wolf.x += Math.cos(ang) * 34;
      wolf.y += Math.sin(ang) * 34;
      addFloat(world, wolf.x, wolf.y - 24, `-${WOLF.swingDamage}`, '#ffd23e');
      if (wolf.hp <= 0) {
        wolf.state = 'flee';
        wolf.stateT = 0;
        world.wolvesDrivenOff++;
        events.push(EVENT_WOLF_FLEE);
        announce(world, 'You drove the wolf off!');
      }
    }
    if (hitAny) burst(world, p.x + Math.cos(p.facing) * 40, p.y + Math.sin(p.facing) * 40, '#ffcf5e', 8, 90);
  }

  // --- build ---
  if (inp.buildCampfire) {
    const ev = tryBuild(world, 'campfire', COSTS.campfire);
    if (ev) events.push(ev);
  }
  if (inp.buildShelter) {
    const ev = tryBuild(world, 'shelter', COSTS.shelter);
    if (ev) events.push(ev);
  }

  // --- eat a berry ---
  if (inp.eat) {
    if (world.inventory.berries > 0 && world.hunger < PLAYER.maxHunger) {
      world.inventory.berries--;
      world.hunger = Math.min(PLAYER.maxHunger, world.hunger + NEEDS.berryHunger);
      addFloat(world, p.x, p.y - 30, `+${NEEDS.berryHunger} hunger`, '#f2a541');
      events.push(EVENT_EAT);
    } else if (world.inventory.berries <= 0) {
      announce(world, 'No berries to eat — pick some first');
      events.push(EVENT_DENIED);
    }
  }

  // --- wolves ---
  if (phase === 'night') {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0 && world.wolves.filter((w) => !w.gone).length < WOLF.maxAtOnce) {
      world.spawnTimer = 16 + world.random() * 8;
      const ev = spawnWolf(world);
      if (ev) events.push(ev);
    }
  }
  for (const wolf of world.wolves) updateWolf(world, wolf, dt, events);
  world.wolves = world.wolves.filter((w) => !w.gone);

  // --- campfire embers ---
  for (const s of world.structures) {
    if (s.kind === 'campfire' && world.random() < 0.5) {
      world.particles.push({
        x: s.x + (world.random() - 0.5) * 22,
        y: s.y - 6,
        vx: (world.random() - 0.5) * 12,
        vy: -28 - world.random() * 30,
        life: 0.6 + world.random() * 0.5, maxLife: 1.1,
        color: world.random() < 0.5 ? '#ff8c2e' : '#ffd23e',
        size: 2 + world.random() * 2.5,
      });
    }
  }

  // --- floats and particles age ---
  for (const f of world.floats) {
    f.life -= dt * 0.9;
    f.y -= 26 * dt;
  }
  world.floats = world.floats.filter((f) => f.life > 0);
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);

  return events;
}
