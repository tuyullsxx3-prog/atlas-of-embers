import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateMaze, buildTileMap, isSolid, distanceField, findPath, farthestTile } from '../game/src/maze.js';
import { createRun, startLevel, updateWorld, levelScore, formatTime } from '../game/src/world.js';
import { LEVELS } from '../game/src/levels.js';

test('generated mazes are fully connected and deterministic per seed', () => {
  for (const def of LEVELS) {
    const a = buildTileMap(generateMaze(def.cols, def.rows, 'seed-one'));
    const b = buildTileMap(generateMaze(def.cols, def.rows, 'seed-one'));
    assert.deepEqual([...a.tiles], [...b.tiles]);
    const dist = distanceField(a, 1, 1);
    let floors = 0;
    let reached = 0;
    for (let i = 0; i < a.tiles.length; i++) {
      if (a.tiles[i] === 0) { floors++; if (dist[i] >= 0) reached++; }
    }
    assert.equal(reached, floors, 'every floor tile reachable from start');
    assert.ok(floors > def.cols * def.rows, 'passages exist beyond the cells');
  }
});

test('different seeds carve different mazes', () => {
  const a = buildTileMap(generateMaze(15, 11, 'alpha'));
  const b = buildTileMap(generateMaze(15, 11, 'beta'));
  assert.notDeepEqual([...a.tiles], [...b.tiles]);
});

test('findPath walks only floor and ends at the goal', () => {
  const map = buildTileMap(generateMaze(21, 15, 'paths'));
  const gate = farthestTile(map, 1, 1);
  const path = findPath(map, 1, 1, gate.tx, gate.ty);
  assert.ok(path.length > 20);
  assert.deepEqual(path[0], { tx: 1, ty: 1 });
  assert.deepEqual(path[path.length - 1], { tx: gate.tx, ty: gate.ty });
  for (const step of path) assert.equal(isSolid(map, step.tx, step.ty), false);
  for (let i = 1; i < path.length; i++) {
    const jump = Math.abs(path[i].tx - path[i - 1].tx) + Math.abs(path[i].ty - path[i - 1].ty);
    assert.equal(jump, 1, 'path steps are adjacent');
  }
});

test('each level places its keys and gate far from the start, all reachable', () => {
  const run = createRun('placement');
  for (let i = 0; i < LEVELS.length; i++) {
    const level = startLevel(run, i);
    assert.equal(level.keys.length, LEVELS[i].keys);
    assert.equal(level.wardens.length, LEVELS[i].wardens);
    const dist = distanceField(level.map, 1, 1);
    for (const key of level.keys) {
      assert.ok(dist[key.ty * level.map.width + key.tx] >= 10, 'key is a real detour');
    }
    assert.ok(dist[level.gate.ty * level.map.width + level.gate.tx] > 30, 'gate is far');
  }
});

test('collecting every rune opens the gate; the gate then clears the chart', () => {
  const run = createRun('win-path');
  const level = startLevel(run, 0);
  // walk onto each key in turn
  for (const key of level.keys) {
    level.player.x = key.x;
    level.player.y = key.y;
    updateWorld(run, { x: 0, y: 0 }, 0.016);
  }
  assert.equal(level.keysHeld, level.keys.length);
  assert.equal(level.gateOpen, true);
  level.player.x = level.gate.x;
  level.player.y = level.gate.y;
  const events = updateWorld(run, { x: 0, y: 0 }, 0.016);
  assert.ok(events.includes('clear'));
  assert.equal(run.phase, 'cleared');
  assert.ok(run.score > 0);
  assert.equal(run.totals.keys, level.keys.length);
});

test('a sealed gate does not clear the chart', () => {
  const run = createRun('sealed');
  const level = startLevel(run, 0);
  level.player.x = level.gate.x;
  level.player.y = level.gate.y;
  const events = updateWorld(run, { x: 0, y: 0 }, 0.016);
  assert.ok(events.includes('sealed'));
  assert.equal(run.phase, 'playing');
});

test('warden contact costs a heart and five seconds, with a grace window', () => {
  const run = createRun('ouch');
  const level = startLevel(run, 0);
  const warden = level.wardens[0];
  level.player.x = warden.x;
  level.player.y = warden.y;
  const before = level.time;
  const events = updateWorld(run, { x: 0, y: 0 }, 0.016);
  assert.ok(events.includes('hurt'));
  assert.equal(level.player.hearts, 2);
  assert.ok(level.time >= before + 5);
  // immediate second touch is ignored while invulnerable
  level.player.x = warden.x;
  level.player.y = warden.y;
  updateWorld(run, { x: 0, y: 0 }, 0.016);
  assert.equal(level.player.hearts, 2);
});

test('movement is blocked by stone and steps are counted', () => {
  const run = createRun('walls');
  const level = startLevel(run, 0);
  // shove west into the border wall for two simulated seconds
  for (let i = 0; i < 120; i++) updateWorld(run, { x: -1, y: 0 }, 1 / 60);
  assert.ok(level.player.x > 48, 'player never enters the border wall');
  const stepsBefore = level.steps;
  for (let i = 0; i < 240; i++) updateWorld(run, { x: 1, y: 0 }, 1 / 60);
  assert.ok(level.steps >= stepsBefore, 'steps only grow');
  assert.ok(level.time > 5, 'the run is timed');
});

test('flares ink the atlas and run out', () => {
  const run = createRun('flare');
  const level = startLevel(run, 1);
  const before = level.charted;
  const events = updateWorld(run, { x: 0, y: 0, flare: true }, 0.016);
  assert.ok(events.includes('flare'));
  assert.ok(level.charted > before);
  level.flares = 0;
  const none = updateWorld(run, { x: 0, y: 0, flare: true }, 0.016);
  assert.ok(!none.includes('flare'));
});

test('score rewards speed and charting; time formats as mm:ss', () => {
  const run = createRun('score');
  const level = startLevel(run, 0);
  level.time = 40;
  level.charted = 0.9;
  const fast = levelScore(level);
  level.time = 240;
  level.charted = 0.2;
  assert.ok(fast > levelScore(level));
  assert.equal(formatTime(83), '01:23');
  assert.equal(formatTime(0), '00:00');
});
