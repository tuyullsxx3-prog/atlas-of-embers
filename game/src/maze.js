// Maze carving and route-finding. Pure logic, no canvas: the tests drive this
// file directly. A maze is a grid of cells joined by carved passages; the
// tile map expands each cell to a 2x2 block so walls have real thickness.

import { makeRng } from './rng.js';

export const TILE = 48;

// Carve a perfect maze with a recursive backtracker, then braid a few loops
// so a wrong turn is a detour, not always a dead end.
export function generateMaze(cols, rows, seed, braidChance = 0.14) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].seen = true;
  const dirs = [
    { dx: 0, dy: -1, wall: 'n', opposite: 's' },
    { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
    { dx: 0, dy: 1, wall: 's', opposite: 'n' },
    { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
  ];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = dirs.filter((d) => {
      const next = at(cell.x + d.dx, cell.y + d.dy);
      return next && !next.seen;
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = rng.pick(options);
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: knock through some dead-end walls to create loops worth routing.
  for (const cell of cells) {
    const closed = dirs.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    const openCount = 4 - dirs.filter((d) => cell.walls[d.wall]).length;
    if (openCount === 1 && closed.length > 0 && rng.next() < braidChance) {
      const dir = rng.pick(closed);
      cell.walls[dir.wall] = false;
      at(cell.x + dir.dx, cell.y + dir.dy).walls[dir.opposite] = false;
    }
  }
  for (const cell of cells) delete cell.seen;
  return { cols, rows, cells, at };
}

// Expand cells to tiles: 1 is solid stone, 0 is walkable floor.
export function buildTileMap(maze) {
  const width = maze.cols * 2 + 1;
  const height = maze.rows * 2 + 1;
  const tiles = new Uint8Array(width * height).fill(1);
  for (const cell of maze.cells) {
    const tx = cell.x * 2 + 1;
    const ty = cell.y * 2 + 1;
    tiles[ty * width + tx] = 0;
    if (!cell.walls.e) tiles[ty * width + tx + 1] = 0;
    if (!cell.walls.s) tiles[(ty + 1) * width + tx] = 0;
    if (!cell.walls.w) tiles[ty * width + tx - 1] = 0;
    if (!cell.walls.n) tiles[(ty - 1) * width + tx] = 0;
  }
  return { width, height, tiles };
}

export function isSolid(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return true;
  return map.tiles[ty * map.width + tx] === 1;
}

// Breadth-first distances over floor tiles; -1 where stone blocks the way.
export function distanceField(map, startTx, startTy) {
  const dist = new Int32Array(map.width * map.height).fill(-1);
  const queue = [startTy * map.width + startTx];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % map.width;
    const y = (index / map.width) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (isSolid(map, nx, ny)) continue;
      const nIndex = ny * map.width + nx;
      if (dist[nIndex] !== -1) continue;
      dist[nIndex] = dist[index] + 1;
      queue.push(nIndex);
    }
  }
  return dist;
}

// Shortest tile path from A to B (inclusive), or null when sealed off.
export function findPath(map, fromTx, fromTy, toTx, toTy) {
  const dist = distanceField(map, toTx, toTy);
  if (dist[fromTy * map.width + fromTx] < 0) return null;
  const path = [{ tx: fromTx, ty: fromTy }];
  let { tx, ty } = path[0];
  while (tx !== toTx || ty !== toTy) {
    const here = dist[ty * map.width + tx];
    let stepped = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (!isSolid(map, nx, ny) && dist[ny * map.width + nx] === here - 1) {
        tx = nx; ty = ny; stepped = true; break;
      }
    }
    if (!stepped) return null;
    path.push({ tx, ty });
  }
  return path;
}

// The farthest floor tile from a start, used to exile the waygate and keys.
export function farthestTile(map, startTx, startTy) {
  const dist = distanceField(map, startTx, startTy);
  let best = { tx: startTx, ty: startTy, dist: 0 };
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const d = dist[ty * map.width + tx];
      if (d > best.dist) best = { tx, ty, dist: d };
    }
  }
  return best;
}

// Dead-end floor tiles (one open neighbour): natural hiding spots for keys.
export function deadEnds(map) {
  const found = [];
  for (let ty = 1; ty < map.height - 1; ty++) {
    for (let tx = 1; tx < map.width - 1; tx++) {
      if (isSolid(map, tx, ty)) continue;
      let open = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isSolid(map, tx + dx, ty + dy)) open++;
      }
      if (open === 1) found.push({ tx, ty });
    }
  }
  return found;
}

export function tileCenter(tx, ty) {
  return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
}
