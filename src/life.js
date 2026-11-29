import {
  AIR, GRASS, DIRT, STONE, MOSS, CRYSTAL, BLOOM,
} from './blocks.js';
import { HEIGHT } from './world.js';

const ALL_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const SIDE_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
const SCAN_RADIUS = 14;

/**
 * The rule change: the world is not static. Living blocks grow, spread and
 * bloom on their own; anything the player places is sealed (meta 0) and never
 * changes. This class simulates the living half of the world around the player.
 */
export class Life {
  constructor(world) {
    this.world = world;
    this.enabled = true;
    this.acc = 0;
    this.interval = 0.14;
    this.scanTimer = 0;
    this.candidates = [];
    this.events = 0;
    this.rate = 0;
    this.rateTimer = 0;
  }

  update(dt, playerPos) {
    if (!this.enabled) {
      this.rate = 0;
      this.events = 0;
      return;
    }
    this.scanTimer -= dt;
    if (this.scanTimer <= 0) {
      this.scan(playerPos);
      this.scanTimer = 0.9;
    }
    this.acc += dt;
    let guard = 0;
    while (this.acc >= this.interval && guard++ < 4) {
      this.acc -= this.interval;
      this.tick();
    }
    this.rateTimer += dt;
    if (this.rateTimer >= 0.6) {
      this.rate = Math.round(this.events / this.rateTimer);
      this.events = 0;
      this.rateTimer = 0;
    }
  }

  scan(p) {
    const w = this.world;
    const px = Math.floor(p.x);
    const py = Math.floor(p.y);
    const pz = Math.floor(p.z);
    const out = this.candidates;
    out.length = 0;
    const y0 = Math.max(0, py - SCAN_RADIUS);
    const y1 = Math.min(HEIGHT - 1, py + SCAN_RADIUS);

    for (let y = y0; y <= y1; y++) {
      for (let z = pz - SCAN_RADIUS; z <= pz + SCAN_RADIUS; z++) {
        for (let x = px - SCAN_RADIUS; x <= px + SCAN_RADIUS; x++) {
          const packed = w.getPacked(x, y, z);
          if (packed === 0 || (packed >> 8) !== 1) continue;
          const t = packed & 0xff;
          if (t !== CRYSTAL && t !== MOSS && t !== GRASS && t !== DIRT && t !== BLOOM) continue;
          // Only blocks with an exposed face can do anything: that is where the
          // world visibly grows.
          if (!this.exposed(x, y, z)) continue;
          out.push(x, y, z);
        }
      }
    }
  }

  exposed(x, y, z) {
    const w = this.world;
    for (let i = 0; i < ALL_DIRS.length; i++) {
      const d = ALL_DIRS[i];
      if (w.getBlock(x + d[0], y + d[1], z + d[2]) === AIR) return true;
    }
    return false;
  }

  tick() {
    const list = this.candidates;
    const n = list.length / 3;
    if (n === 0) return;
    const samples = Math.min(340, n);
    for (let i = 0; i < samples; i++) {
      const k = (Math.random() * n) | 0;
      this.growAt(list[k * 3], list[k * 3 + 1], list[k * 3 + 2]);
    }
  }

  growAt(x, y, z) {
    const w = this.world;
    const packed = w.getPacked(x, y, z);
    if (packed === 0 || (packed >> 8) !== 1) return;
    const t = packed & 0xff;
    const r = Math.random();

    switch (t) {
      case CRYSTAL:
        if (r < 0.11) this.crystal(x, y, z);
        else if (r < 0.1115) this.die(x, y, z);
        break;
      case MOSS:
        if (r < 0.1) this.spreadMoss(x, y, z);
        break;
      case GRASS:
        if (r < 0.05) this.sprout(x, y, z);
        break;
      case DIRT:
        if (r < 0.03) this.spreadMoss(x, y, z);
        break;
      case BLOOM:
        if (r < 0.02) this.die(x, y, z);
        break;
      default:
        break;
    }
  }

  crystal(x, y, z) {
    const w = this.world;
    if (w.counts[CRYSTAL] > 12000) return;
    const dirs = Math.random() < 0.6 ? [ALL_DIRS[2]] : SIDE_DIRS;
    const d = dirs[(Math.random() * dirs.length) | 0];
    const nx = x + d[0];
    const ny = y + d[1];
    const nz = z + d[2];
    if (ny < 1 || ny >= HEIGHT) return;
    if (w.getBlock(nx, ny, nz) !== AIR) return;

    let around = 0;
    for (const e of ALL_DIRS) {
      if (w.getBlock(nx + e[0], ny + e[1], nz + e[2]) === CRYSTAL) around++;
    }
    if (around > 2) return;

    if (w.setBlock(nx, ny, nz, CRYSTAL, true)) this.events++;
  }

  spreadMoss(x, y, z) {
    const w = this.world;
    const d = ALL_DIRS[(Math.random() * 6) | 0];
    const nx = x + d[0];
    const ny = y + d[1];
    const nz = z + d[2];
    const packed = w.getPacked(nx, ny, nz);
    if ((packed >> 8) !== 1) return; // never overwrite sealed / player blocks
    const t = packed & 0xff;
    if (t !== DIRT && t !== GRASS && t !== STONE) return;
    if (w.setBlock(nx, ny, nz, MOSS, true)) this.events++;
  }

  sprout(x, y, z) {
    const w = this.world;
    if (w.getBlock(x, y + 1, z) !== AIR) return;
    if (w.setBlock(x, y + 1, z, BLOOM, true)) this.events++;
  }

  die(x, y, z) {
    if (this.world.setBlock(x, y, z, AIR, false)) this.events++;
  }
}
