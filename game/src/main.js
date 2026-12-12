// Shell: keyboard and mouse, the camera, screen flow and the frame loop.
// Rules live in world.js, drawing in render.js; this file wires them together.

import { createRun, startLevel, updateWorld, revealAround } from './world.js';
import { renderGame, VIEW_W, VIEW_H, PLAY_W } from './render.js';
import { TILE, findPath } from './maze.js';
import { LEVELS } from './levels.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || `chart-${Math.floor(Math.random() * 1e9)}`;
const run = createRun(seed);
const audio = createAudio();
const keysDown = new Set();
let mouse = { x: -99, y: -99 };
let flareQueued = false;
let stepSoundAt = 0;

startLevel(run, 0);
run.phase = 'title';
centerCamera(true);

function centerCamera(snap = false) {
  const level = run.level;
  const worldW = level.map.width * TILE;
  const worldH = level.map.height * TILE;
  const lookX = level.player.x + level.player.vx * 0.22;
  const lookY = level.player.y + level.player.vy * 0.22;
  const targetX = Math.max(0, Math.min(worldW - PLAY_W, lookX - PLAY_W / 2));
  const targetY = Math.max(0, Math.min(worldH - VIEW_H, lookY - VIEW_H / 2));
  if (snap) { level.camX = targetX; level.camY = targetY; return; }
  level.camX += (targetX - level.camX) * 0.085;
  level.camY += (targetY - level.camY) * 0.085;
}

function buttonsForPhase() {
  const cx = PLAY_W / 2;
  const make = (id, label, y, w = 330) => ({
    id, label, x: cx - w / 2, y, w, h: 58,
    hover: mouse.x >= cx - w / 2 && mouse.x <= cx + w / 2 && mouse.y >= y && mouse.y <= y + 58,
  });
  if (run.phase === 'title') return [make('start', '▶  START CHARTING', 470), make('how', 'HOW TO PLAY', 544, 270)];
  if (run.phase === 'paused') return [make('resume', 'RESUME', 440), make('restart', 'RESTART CHART', 514, 270)];
  if (run.phase === 'cleared') return [make('next', `▶  ${LEVELS[run.levelIndex + 1].name.split('—')[1].trim().toUpperCase()}`, 488, 420)];
  if (run.phase === 'victory') return [make('again', 'CHART IT AGAIN', 512, 330)];
  if (run.phase === 'gameover') return [make('retry', 'TRY THIS CHART AGAIN', 472, 380)];
  return [];
}

function pressButton(id) {
  audio.unlock();
  audio.play('click');
  if (id === 'start' || id === 'again') {
    run.totals = { time: 0, steps: 0, keys: 0, flaresUsed: 0, hits: 0, chartedSum: 0 };
    run.score = 0;
    startLevel(run, 0);
    centerCamera(true);
  } else if (id === 'how') {
    run.message = 'WASD move · Shift sprint · Space flare · gather runes, reach the waygate';
    run.messageUntil = run.clock + 4;
    run.phase = 'title';
    // show the hint as a toast over the title by borrowing the playing toast slot
    toastUntil = performance.now() + 4200;
  } else if (id === 'resume') {
    run.phase = 'playing';
  } else if (id === 'restart' || id === 'retry') {
    startLevel(run, run.levelIndex);
    centerCamera(true);
  } else if (id === 'next') {
    startLevel(run, run.levelIndex + 1);
    centerCamera(true);
  }
}

let toastUntil = 0;

function readInput() {
  const left = keysDown.has('a') || keysDown.has('arrowleft');
  const right = keysDown.has('d') || keysDown.has('arrowright');
  const up = keysDown.has('w') || keysDown.has('arrowup');
  const down = keysDown.has('s') || keysDown.has('arrowdown');
  return {
    x: (right ? 1 : 0) - (left ? 1 : 0),
    y: (down ? 1 : 0) - (up ? 1 : 0),
    sprint: keysDown.has('shift'),
    flare: flareQueued,
  };
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  audio.unlock();
  if (key === ' ') flareQueued = true;
  if (key === 'm') { audio.toggleMute(); return; }
  if (key === 'p' || key === 'escape') {
    if (run.phase === 'playing') run.phase = 'paused';
    else if (run.phase === 'paused') run.phase = 'playing';
    return;
  }
  if (key === 'r' && (run.phase === 'playing' || run.phase === 'paused' || run.phase === 'gameover')) {
    startLevel(run, run.levelIndex);
    centerCamera(true);
    return;
  }
  if (key === 'enter') {
    const first = buttonsForPhase()[0];
    if (first) pressButton(first.id);
    return;
  }
  keysDown.add(key);
});
window.addEventListener('keyup', (event) => keysDown.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keysDown.clear());

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}
canvas.addEventListener('mousemove', (event) => { mouse = canvasPoint(event); });
canvas.addEventListener('mousedown', (event) => {
  audio.unlock();
  mouse = canvasPoint(event);
  const hit = buttonsForPhase().find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h);
  if (hit) { pressButton(hit.id); return; }
  if (run.phase === 'playing' && mouse.x < PLAY_W) flareQueued = true;
});

// Fit the 1280x720 stage into the window, letterboxed on deep ink.
function fitStage() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitStage);
fitStage();

// Staged scenes for the entry screenshots: real game state, arranged so each
// frame shows the maze, the filling atlas, the waygate and the counted run.
function revealAlongPath(level, path, fraction, radius) {
  const upto = Math.floor(path.length * fraction);
  for (let i = 0; i <= upto && i < path.length; i++) {
    revealAround(level, (path[i].tx + 0.5) * TILE, (path[i].ty + 0.5) * TILE, radius);
  }
  return path[Math.min(upto, path.length - 1)];
}

function stageScreenshotScene(which) {
  if (which === 1) {
    startLevel(run, 0);
    run.phase = 'title';
    run.level.explored.fill(1);
    run.level.charted = 1;
    const route = findPath(run.level.map, run.level.start.tx, run.level.start.ty, run.level.gate.tx, run.level.gate.ty) || [];
    const spot = route[Math.floor(route.length * 0.40)] || route[0];
    if (spot) {
      run.level.player.x = (spot.tx + 0.5) * TILE;
      run.level.player.y = (spot.ty + 0.5) * TILE;
    }
    centerCamera(true);
    // frame the whole first chart: centre the camera on the maze
    run.level.camX = Math.max(0, (run.level.map.width * TILE - PLAY_W) / 2);
    run.level.camY = Math.max(0, (run.level.map.height * TILE - VIEW_H) / 2);
  } else if (which === 2) {
    startLevel(run, 1);
    const level = run.level;
    const route = findPath(level.map, level.start.tx, level.start.ty, level.gate.tx, level.gate.ty) || [];
    const spot = revealAlongPath(level, route, 0.46, 4.3);
    // detours the cartographer already inked
    for (const key of level.keys) revealAround(level, key.x, key.y, 2.6);
    level.player.x = (spot.tx + 0.5) * TILE;
    level.player.y = (spot.ty + 0.5) * TILE;
    level.player.facing = 1;
    level.keys[0].taken = true;
    level.keysHeld = 1;
    level.time = 83;
    level.steps = 148;
    level.flares = 2;
    run.score = 1150;
    // a warden rounds the corner, eye lit
    const warden = level.wardens[0];
    const near = route[Math.min(route.length - 1, Math.floor(route.length * 0.46) + 7)];
    warden.x = (near.tx + 0.5) * TILE;
    warden.y = (near.ty + 0.5) * TILE;
    warden.alert = 0.9;
    warden.path = [];
    revealAround(level, level.player.x, level.player.y, 4.2);
    centerCamera(true);
  } else if (which === 3) {
    startLevel(run, 1);
    const level = run.level;
    const route = findPath(level.map, level.start.tx, level.start.ty, level.gate.tx, level.gate.ty) || [];
    revealAlongPath(level, route, 1, 3.8);
    for (const key of level.keys) { key.taken = true; revealAround(level, key.x, key.y, 3); }
    level.keysHeld = level.keys.length;
    level.gateOpen = true;
    const approach = route[Math.max(0, route.length - 6)];
    level.player.x = (approach.tx + 0.5) * TILE;
    level.player.y = (approach.ty + 0.5) * TILE;
    level.player.facing = level.gate.x >= level.player.x ? 1 : -1;
    level.time = 154;
    level.steps = 231;
    level.flares = 1;
    run.score = 2380;
    run.message = 'The waygate wakes. Follow the emerald light.';
    run.messageUntil = run.clock + 99;
    revealAround(level, level.player.x, level.player.y, 4.4);
    centerCamera(true);
  } else if (which === 4) {
    startLevel(run, 2);
    const level = run.level;
    const route = findPath(level.map, level.start.tx, level.start.ty, level.gate.tx, level.gate.ty) || [];
    revealAlongPath(level, route, 1, 4);
    level.explored.fill(1);
    revealAround(level, level.player.x, level.player.y, 3);
    for (const key of level.keys) key.taken = true;
    level.keysHeld = level.keys.length;
    level.gateOpen = true;
    level.player.x = level.gate.x - 70;
    level.player.y = level.gate.y + 30;
    level.time = 238;
    level.steps = 402;
    run.totals = { time: 512, steps: 891, keys: 9, flaresUsed: 5, hits: 1, chartedSum: 2.41 };
    run.score = 5480;
    run.phase = 'victory';
    centerCamera(true);
  }
  run.clock = 12.5;
}

const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) stageScreenshotScene(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (run.phase === 'playing') {
    const input = readInput();
    const events = updateWorld(run, input, dt);
    flareQueued = false;
    for (const event of events) audio.play(event);
    if (run.level.player.moving > 40 && now - stepSoundAt > 270) {
      stepSoundAt = now;
      audio.play('step');
    }
    centerCamera();
  } else {
    run.clock += dt;
    flareQueued = false;
    if (run.level) {
      for (const p of run.level.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      run.level.particles = run.level.particles.filter((p) => p.age < p.life);
    }
  }
  renderGame(ctx, run, { buttons: buttonsForPhase() });
  if (toastUntil > now && run.phase === 'title') {
    ctx.fillStyle = 'rgba(6,18,26,0.85)';
    ctx.fillRect(PLAY_W / 2 - 380, 24, 760, 44);
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillStyle = '#d8ffef';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(run.message, PLAY_W / 2, 47);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A handle for headless play-tests; harmless in the browser.
window.__atlas = { run, startLevel, updateWorld };
