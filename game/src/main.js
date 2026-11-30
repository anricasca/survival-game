// Ember Vale — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the world layout. ?shot=day|night|start (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld } from './world.js';
import {
  ACTION_BUILD_CAMPFIRE, ACTION_BUILD_SHELTER, ACTION_CONFIRM, ACTION_EAT,
  ACTION_GATHER, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SWING,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput();
input.attach(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let muted = false;
let lastTime = 0;
let accumulator = 0;

function announce(text) {
  if (status) status.textContent = text;
}

function toWorldInput() {
  const move = input.move();
  const click = input.consumeClick();
  const pointer = click ? renderer.toWorld(input.pointer.x, input.pointer.y) : { x: 0, y: 0 };
  return {
    mx: move.x,
    my: move.y,
    sprint: move.sprint,
    gather: input.consume(ACTION_GATHER),
    swing: input.consume(ACTION_SWING),
    buildCampfire: input.consume(ACTION_BUILD_CAMPFIRE),
    buildShelter: input.consume(ACTION_BUILD_SHELTER),
    eat: input.consume(ACTION_EAT),
    click,
    clickX: pointer.x,
    clickY: pointer.y,
  };
}

function frame(now) {
  requestAnimationFrame(frame);
  if (lastTime === 0) lastTime = now;
  const elapsed = Math.min(MAX_FRAME, (now - lastTime) / 1000);
  lastTime = now;

  if (input.consume(ACTION_MUTE)) {
    muted = audio.toggleMute();
  }

  if (screen === SCREEN_TITLE) {
    if (input.consume(ACTION_CONFIRM) || input.consumeClick()) {
      audio.unlock();
      screen = SCREEN_PLAY;
      announce('Survive the night. Gather by day, build by dusk.');
    }
    renderer.draw(world, screen, muted);
    input.endFrame();
    return;
  }

  if (screen === SCREEN_PAUSED) {
    if (input.consume(ACTION_PAUSE) || input.consume(ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
    }
    renderer.draw(world, screen, muted);
    input.endFrame();
    return;
  }

  if (screen === SCREEN_OVER) {
    if (input.consume(ACTION_RESTART) || input.consume(ACTION_CONFIRM) || input.consumeClick()) {
      restart();
    }
    renderer.draw(world, screen, muted);
    input.endFrame();
    return;
  }

  // Play.
  if (input.consume(ACTION_PAUSE)) {
    screen = SCREEN_PAUSED;
    renderer.draw(world, screen, muted);
    input.endFrame();
    return;
  }

  const inp = toWorldInput();
  accumulator += elapsed;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    const events = stepWorld(world, inp, STEP);
    for (const event of events) audio.play(event);
    // One-shot flags apply to the first step only.
    inp.gather = false;
    inp.swing = false;
    inp.buildCampfire = false;
    inp.buildShelter = false;
    inp.eat = false;
    inp.click = false;
    if (world.over) {
      screen = SCREEN_OVER;
      announce(`Ash survived ${world.day - 1} days and gathered ${world.gathered} resources.`);
      break;
    }
  }
  renderer.draw(world, screen, muted);
  input.endFrame();
}

function restart() {
  const fresh = createWorld(createRandom(Math.floor(Math.random() * 4294967296)));
  // Swap the fresh world's state into the live one so the renderer keeps its references.
  for (const key of Object.keys(world)) delete world[key];
  Object.assign(world, fresh);
  screen = SCREEN_PLAY;
  accumulator = 0;
  announce('A new day in the vale. Gather, build, survive.');
}

if (shot === 'day' || shot === 'night' || shot === 'start') {
  stageShot(world, renderer, shot);
} else {
  announce('Ember Vale — press Enter or click to start.');
  requestAnimationFrame(frame);
}
