// Ember Vale — staged screenshot scenes. Each scene plays the real rules forward
// from a fresh world with a deterministic input script (an autopilot that walks,
// gathers and builds), then paints twice and sets window.__shotReady for the
// screenshot. Nothing here is faked: the HUD, the inventory and the wolf in the
// shots are the live game state.
//   ?shot=day&seed=N   — bright afternoon, Ash gathering, campfire + shelter built
//   ?shot=night&seed=N — night, campfire glow, a wolf closing in with a "!" marker
//   ?shot=start&seed=N — title screen

import { STEP } from './config.js';
import { phaseOf, stepWorld } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const NEEDS = { wood: 15, stone: 3, fiber: 4, berries: 2 };

function emptyInput() {
  return {
    mx: 0, my: 0, sprint: false, gather: false, swing: false,
    buildCampfire: false, buildShelter: false, eat: false,
    click: false, clickX: 0, clickY: 0,
  };
}

function moveToward(world, tx, ty, inp) {
  const dx = tx - world.player.x;
  const dy = ty - world.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return true;
  inp.mx = dx / d;
  inp.my = dy / d;
  return false;
}

function nearestNodeOf(world, kinds) {
  let best = null;
  let bestD = Infinity;
  for (const node of world.nodes) {
    if (!kinds.includes(node.kind)) continue;
    const d = Math.hypot(node.x - world.player.x, node.y - world.player.y);
    if (d < bestD) {
      best = node;
      bestD = d;
    }
  }
  return best;
}

/** Drive the world until the day scene is ready. Returns the step count. */
function runDayAutopilot(world) {
  let phase = 'gather';
  let builtFire = false;
  let builtShelter = false;
  let steps = 0;
  const maxSteps = 60 * 220;
  while (steps < maxSteps) {
    steps++;
    const inp = emptyInput();
    const inv = world.inventory;
    if (phase === 'gather') {
      const wanted = [];
      if (inv.wood < NEEDS.wood) wanted.push('tree');
      if (inv.stone < NEEDS.stone) wanted.push('rock');
      if (inv.fiber < NEEDS.fiber) wanted.push('fiber');
      if (inv.berries < NEEDS.berries) wanted.push('bush');
      if (wanted.length === 0) {
        phase = 'build';
      } else {
        const node = nearestNodeOf(world, wanted);
        if (!node) {
          phase = 'build';
        } else {
          const d = Math.hypot(node.x - world.player.x, node.y - world.player.y);
          if (d < 62) inp.gather = true;
          else moveToward(world, node.x, node.y, inp);
        }
      }
    } else if (phase === 'build') {
      if (!builtFire) {
        inp.buildCampfire = true;
        builtFire = true;
      } else if (!builtShelter) {
        inp.buildShelter = true;
        builtShelter = true;
      } else {
        phase = 'pose';
      }
    } else {
      // Pose: stand by a tree and gather, so the cover shows the gather action.
      const tree = nearestNodeOf(world, ['tree']);
      if (tree) {
        const d = Math.hypot(tree.x - world.player.x, tree.y - world.player.y);
        if (d < 62) {
          inp.gather = true;
          world.player.facing = Math.atan2(tree.y - world.player.y, tree.x - world.player.x);
        } else {
          moveToward(world, tree.x, tree.y, inp);
        }
      }
      if (world.time >= 55) break;
    }
    stepWorld(world, inp, STEP);
    if (world.over) break;
  }
  return steps;
}

/** Drive the world until the night scene is ready. Returns the step count. */
function runNightAutopilot(world) {
  runDayAutopilot(world);
  // Fast-forward to just after nightfall, then let a wolf spawn and close in.
  let steps = 0;
  while (phaseOf(world.time) !== 'night' && steps < 60 * 120) {
    steps++;
    stepWorld(world, emptyInput(), STEP);
  }
  world.spawnTimer = 1.0;
  let wolf = null;
  const maxSteps = 60 * 120;
  steps = 0;
  while (steps < maxSteps) {
    steps++;
    const inp = emptyInput();
    wolf = world.wolves[0];
    const fire = world.structures.find((s) => s.kind === 'campfire');
    if (wolf) {
      // Walk toward the wolf until it is well inside the lantern light
      // (radius 110), so it reads clearly against the night darkness —
      // breaking at windup range (~115) left it just outside the light.
      const d = Math.hypot(wolf.x - world.player.x, wolf.y - world.player.y);
      if (d > 90) {
        moveToward(world, wolf.x, wolf.y, inp);
      } else {
        world.player.facing = Math.atan2(wolf.y - world.player.y, wolf.x - world.player.x);
        if ((wolf.state === 'windup' || wolf.state === 'lunge') && d < 100) break;
        if (d < 70) break; // Safety valve: very close, draw anyway.
      }
    } else if (fire) {
      // Wait by the campfire light while the wolf stalks in.
      moveToward(world, fire.x + 70, fire.y + 40, inp);
    }
    stepWorld(world, inp, STEP);
    if (world.over) break;
  }
  return steps;
}

/** Stage one scene and paint it; sets window.__shotReady when done. */
export function stageShot(world, renderer, kind) {
  if (kind === 'start') {
    world.time = 35;
    renderer.draw(world, SCREEN_TITLE, true);
    renderer.draw(world, SCREEN_TITLE, true);
  } else if (kind === 'night') {
    runNightAutopilot(world);
    renderer.draw(world, SCREEN_PLAY, true);
    renderer.draw(world, SCREEN_PLAY, true);
  } else {
    // 'day' is the default cover scene.
    runDayAutopilot(world);
    renderer.draw(world, SCREEN_PLAY, true);
    renderer.draw(world, SCREEN_PLAY, true);
  }
  window.__shotReady = true;
}
