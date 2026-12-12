// Run state and rules: movement, collision, pickups, wardens, winning.
// Rendering reads this state; nothing here touches the canvas, so the unit
// tests can play whole runs headlessly.

import { TILE, generateMaze, buildTileMap, isSolid, distanceField, findPath, farthestTile, deadEnds, tileCenter } from './maze.js';
import { LEVELS } from './levels.js';
import { makeRng } from './rng.js';

export const PLAYER_RADIUS = 13;
export const WALK_SPEED = 182;
export const SPRINT_SPEED = 262;

export function createRun(seed = 'atlas') {
  return {
    seed: String(seed),
    phase: 'title', // title | playing | paused | cleared | victory | gameover
    levelIndex: 0,
    level: null,
    totals: { time: 0, steps: 0, keys: 0, flaresUsed: 0, hits: 0, chartedSum: 0 },
    score: 0,
    message: '',
    messageUntil: 0,
    clock: 0,
  };
}

export function startLevel(run, levelIndex) {
  const def = LEVELS[levelIndex];
  const rng = makeRng(`${run.seed}:chart:${levelIndex}`);
  const maze = generateMaze(def.cols, def.rows, `${run.seed}:maze:${levelIndex}`);
  const map = buildTileMap(maze);
  const start = { tx: 1, ty: 1 };
  const gateTile = farthestTile(map, start.tx, start.ty);
  const dist = distanceField(map, start.tx, start.ty);

  // Keys hide in far dead ends first, then any far floor, always reachable
  // and never on top of the gate or each other.
  const taken = new Set([start.ty * map.width + start.tx, gateTile.ty * map.width + gateTile.tx]);
  const farFirst = (a, b) => dist[b.ty * map.width + b.tx] - dist[a.ty * map.width + a.tx];
  const candidates = rng.shuffle(deadEnds(map)).sort(farFirst);
  const keys = [];
  for (const spot of candidates) {
    if (keys.length >= def.keys) break;
    const id = spot.ty * map.width + spot.tx;
    if (taken.has(id) || dist[id] < 12) continue;
    if (keys.some((k) => Math.abs(k.tx - spot.tx) + Math.abs(k.ty - spot.ty) < 8)) continue;
    taken.add(id);
    keys.push({ tx: spot.tx, ty: spot.ty, ...tileCenter(spot.tx, spot.ty), taken: false, phase: rng.range(0, 6.28) });
  }
  if (keys.length < def.keys) {
    const floors = [];
    for (let ty = 1; ty < map.height; ty += 2) {
      for (let tx = 1; tx < map.width; tx += 2) {
        if (!isSolid(map, tx, ty)) floors.push({ tx, ty });
      }
    }
    for (const spot of rng.shuffle(floors).sort(farFirst)) {
      if (keys.length >= def.keys) break;
      const id = spot.ty * map.width + spot.tx;
      if (taken.has(id) || dist[id] < 10) continue;
      taken.add(id);
      keys.push({ tx: spot.tx, ty: spot.ty, ...tileCenter(spot.tx, spot.ty), taken: false, phase: rng.range(0, 6.28) });
    }
  }

  const scatter = (count, minDist) => {
    const items = [];
    let guard = 0;
    while (items.length < count && guard++ < 400) {
      const tx = rng.int(1, map.width - 2);
      const ty = rng.int(1, map.height - 2);
      const id = ty * map.width + tx;
      if (isSolid(map, tx, ty) || taken.has(id) || dist[id] < minDist) continue;
      taken.add(id);
      items.push({ tx, ty, ...tileCenter(tx, ty), taken: false, phase: rng.range(0, 6.28) });
    }
    return items;
  };

  const wardens = [];
  for (let i = 0; i < def.wardens; i++) {
    let spot = null;
    for (let guard = 0; guard < 400 && !spot; guard++) {
      const tx = rng.int(1, map.width - 2);
      const ty = rng.int(1, map.height - 2);
      if (!isSolid(map, tx, ty) && dist[ty * map.width + tx] > 26) spot = { tx, ty };
    }
    spot = spot || gateTile;
    wardens.push({
      ...tileCenter(spot.tx, spot.ty), tx: spot.tx, ty: spot.ty,
      path: [], pathIndex: 0, speed: def.wardenSpeed * rng.range(0.92, 1.08),
      phase: rng.range(0, 6.28), alert: 0,
    });
  }

  let floorTiles = 0;
  for (const tile of map.tiles) if (tile === 0) floorTiles++;

  run.levelIndex = levelIndex;
  run.level = {
    def, maze, map, rng,
    start, gate: { tx: gateTile.tx, ty: gateTile.ty, ...tileCenter(gateTile.tx, gateTile.ty) },
    keys, oils: scatter(def.oil, 10), flarePacks: scatter(1, 14),
    wardens,
    player: {
      ...tileCenter(start.tx, start.ty), vx: 0, vy: 0, facing: 1, moving: 0,
      hearts: 3, stamina: 1, invulnerable: 0, lightBoost: 0,
    },
    explored: new Uint8Array(map.width * map.height),
    floorTiles, charted: 0,
    time: 0, steps: 0, lastTile: `${start.tx},${start.ty}`,
    flares: def.flares, keysHeld: 0, gateOpen: false,
    particles: [], floaters: [], shake: 0, flash: 0,
    camX: 0, camY: 0, finished: false,
  };
  revealAround(run.level, run.level.player.x, run.level.player.y, 3.4);
  run.phase = 'playing';
  return run.level;
}

export function revealAround(level, px, py, radiusTiles) {
  const { map, explored } = level;
  const cx = px / TILE;
  const cy = py / TILE;
  const r = Math.ceil(radiusTiles);
  for (let ty = Math.floor(cy - r); ty <= cy + r; ty++) {
    for (let tx = Math.floor(cx - r); tx <= cx + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) continue;
      const d = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy);
      if (d <= radiusTiles) explored[ty * map.width + tx] = 1;
    }
  }
  let inked = 0;
  for (let i = 0; i < explored.length; i++) {
    if (explored[i] && map.tiles[i] === 0) inked++;
  }
  level.charted = level.floorTiles ? inked / level.floorTiles : 0;
}

// Circle against solid tiles, resolved one axis at a time so the cartographer
// slides along walls instead of sticking to them.
export function moveWithCollision(map, body, dx, dy, radius) {
  const blocked = (x, y) => {
    const minTx = Math.floor((x - radius) / TILE);
    const maxTx = Math.floor((x + radius) / TILE);
    const minTy = Math.floor((y - radius) / TILE);
    const maxTy = Math.floor((y + radius) / TILE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isSolid(map, tx, ty)) continue;
        const nearX = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE));
        const nearY = Math.max(ty * TILE, Math.min(y, (ty + 1) * TILE));
        if (Math.hypot(x - nearX, y - nearY) < radius) return true;
      }
    }
    return false;
  };
  if (!blocked(body.x + dx, body.y)) body.x += dx;
  if (!blocked(body.x, body.y + dy)) body.y += dy;
}

function burst(level, x, y, color, count, speed = 90) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    level.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 26,
      life: 0.55 + Math.random() * 0.5, age: 0, color, size: 2 + Math.random() * 3,
    });
  }
}

function floater(level, x, y, text, color) {
  level.floaters.push({ x, y, text, color, age: 0 });
}

export function levelScore(level) {
  const timeBonus = Math.max(0, Math.round((level.def.parSeconds - level.time) * 6));
  return 1000 + timeBonus + Math.round(level.charted * 500) + level.player.hearts * 150
    - Math.max(0, level.steps - 220);
}

// Advance one frame. input: {x, y, sprint, flare}. Returns event names the
// shell turns into sound and shake: key, oil, flare, hurt, gate-open, clear...
export function updateWorld(run, input, dt) {
  const events = [];
  const level = run.level;
  if (!level || run.phase !== 'playing') return events;
  const { player, map } = level;
  level.time += dt;
  run.clock += dt;
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  player.lightBoost = Math.max(0, player.lightBoost - dt);
  level.shake = Math.max(0, level.shake - dt * 2.4);
  level.flash = Math.max(0, level.flash - dt * 2);

  // Movement with a little weight: quick to answer, soft to stop.
  const wantSprint = input.sprint && player.stamina > 0.02 && (input.x || input.y);
  const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
  player.stamina = Math.max(0, Math.min(1, player.stamina + (wantSprint ? -dt * 0.34 : dt * 0.22)));
  const len = Math.hypot(input.x, input.y) || 1;
  const targetVx = (input.x / len) * speed * (input.x || input.y ? 1 : 0);
  const targetVy = (input.y / len) * speed * (input.x || input.y ? 1 : 0);
  const blend = Math.min(1, dt * 11);
  player.vx += (targetVx - player.vx) * blend;
  player.vy += (targetVy - player.vy) * blend;
  moveWithCollision(map, player, player.vx * dt, player.vy * dt, PLAYER_RADIUS);
  player.moving = Math.hypot(player.vx, player.vy);
  if (Math.abs(player.vx) > 12) player.facing = Math.sign(player.vx);

  const tileKey = `${Math.floor(player.x / TILE)},${Math.floor(player.y / TILE)}`;
  if (tileKey !== level.lastTile) { level.steps++; level.lastTile = tileKey; }
  revealAround(level, player.x, player.y, player.lightBoost > 0 ? 4.6 : 3.4);

  if (input.flare && level.flares > 0) {
    level.flares--;
    run.totals.flaresUsed++;
    revealAround(level, player.x, player.y, 8.5);
    burst(level, player.x, player.y, '#ffd98a', 42, 190);
    floater(level, player.x, player.y - 34, 'SURVEY FLARE', '#ffd98a');
    events.push('flare');
  }

  const near = (item, reach) => !item.taken && Math.hypot(player.x - item.x, player.y - item.y) < reach;
  for (const key of level.keys) {
    if (!near(key, 30)) continue;
    key.taken = true;
    level.keysHeld++;
    burst(level, key.x, key.y, '#ffbe55', 26, 120);
    floater(level, key.x, key.y - 30, `EMBER-RUNE ${level.keysHeld}/${level.keys.length}`, '#ffcf7d');
    events.push('key');
    if (level.keysHeld >= level.keys.length && !level.gateOpen) {
      level.gateOpen = true;
      burst(level, level.gate.x, level.gate.y, '#4dffc3', 60, 170);
      run.message = 'The waygate wakes. Follow the emerald light.';
      run.messageUntil = run.clock + 3.4;
      events.push('gate-open');
    }
  }
  for (const oil of level.oils) {
    if (!near(oil, 28)) continue;
    oil.taken = true;
    player.lightBoost = 14;
    burst(level, oil.x, oil.y, '#ffe9a8', 18, 90);
    floater(level, oil.x, oil.y - 28, 'LANTERN BRIGHT', '#ffe9a8');
    events.push('oil');
  }
  for (const pack of level.flarePacks) {
    if (!near(pack, 28)) continue;
    pack.taken = true;
    level.flares += 2;
    floater(level, pack.x, pack.y - 28, '+2 FLARES', '#ffd98a');
    events.push('oil');
  }

  // Wardens patrol between far corners; close in, they hunt your tile.
  const playerTx = Math.floor(player.x / TILE);
  const playerTy = Math.floor(player.y / TILE);
  for (const warden of level.wardens) {
    warden.phase += dt * 2.2;
    const wTx = Math.floor(warden.x / TILE);
    const wTy = Math.floor(warden.y / TILE);
    const distToPlayer = Math.hypot(player.x - warden.x, player.y - warden.y);
    warden.alert = distToPlayer < TILE * 5 ? Math.min(1, warden.alert + dt * 2) : Math.max(0, warden.alert - dt);
    if (!warden.path.length || warden.pathIndex >= warden.path.length) {
      let goal = null;
      if (distToPlayer < TILE * 6) {
        goal = { tx: playerTx, ty: playerTy };
      } else {
        for (let guard = 0; guard < 60 && !goal; guard++) {
          const tx = level.rng.int(1, map.width - 2);
          const ty = level.rng.int(1, map.height - 2);
          if (!isSolid(map, tx, ty) && Math.abs(tx - wTx) + Math.abs(ty - wTy) > 14) goal = { tx, ty };
        }
      }
      warden.path = goal ? (findPath(map, wTx, wTy, goal.tx, goal.ty) || []) : [];
      warden.pathIndex = 1;
    }
    const waypoint = warden.path[warden.pathIndex];
    if (waypoint) {
      const target = tileCenter(waypoint.tx, waypoint.ty);
      const dx = target.x - warden.x;
      const dy = target.y - warden.y;
      const d = Math.hypot(dx, dy);
      const step = warden.speed * (1 + warden.alert * 0.35) * dt;
      if (d < Math.max(3, step)) {
        warden.x = target.x; warden.y = target.y; warden.pathIndex++;
        if (distToPlayer < TILE * 6) warden.path = [];
      } else {
        warden.x += (dx / d) * step;
        warden.y += (dy / d) * step;
      }
    }
    if (distToPlayer < 30 && player.invulnerable <= 0) {
      player.hearts--;
      player.invulnerable = 1.6;
      level.time += 5;
      level.shake = 1;
      level.flash = 1;
      run.totals.hits++;
      const away = Math.atan2(player.y - warden.y, player.x - warden.x);
      moveWithCollision(map, player, Math.cos(away) * 46, Math.sin(away) * 46, PLAYER_RADIUS);
      burst(level, player.x, player.y, '#ff7a66', 24, 130);
      floater(level, player.x, player.y - 36, 'WARDEN! +5s', '#ff9a86');
      events.push('hurt');
      if (player.hearts <= 0) {
        run.phase = 'gameover';
        events.push('gameover');
      }
    }
  }

  // The waygate: locked until every rune is held.
  const gateDist = Math.hypot(player.x - level.gate.x, player.y - level.gate.y);
  if (gateDist < 34) {
    if (level.gateOpen) {
      level.finished = true;
      run.totals.time += level.time;
      run.totals.steps += level.steps;
      run.totals.keys += level.keysHeld;
      run.totals.chartedSum += level.charted;
      run.score += levelScore(level);
      burst(level, level.gate.x, level.gate.y, '#4dffc3', 80, 210);
      run.phase = run.levelIndex >= LEVELS.length - 1 ? 'victory' : 'cleared';
      events.push(run.phase === 'victory' ? 'victory' : 'clear');
    } else if (!level.gateWarned || run.clock - level.gateWarned > 2.4) {
      level.gateWarned = run.clock;
      const missing = level.keys.length - level.keysHeld;
      floater(level, level.gate.x, level.gate.y - 44, `SEALED — ${missing} RUNE${missing > 1 ? 'S' : ''} MISSING`, '#9fe8cf');
      events.push('sealed');
    }
  }

  for (const p of level.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy = p.vy * 0.92 - 14 * dt;
  }
  level.particles = level.particles.filter((p) => p.age < p.life);
  for (const f of level.floaters) { f.age += dt; f.y -= dt * 26; }
  level.floaters = level.floaters.filter((f) => f.age < 1.7);
  return events;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
