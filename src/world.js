import {
  AIR, GRASS, DIRT, STONE, SAND, WOOD, LEAVES, MOSS, CRYSTAL, BLOOM,
} from './blocks.js';
import { hash2, noise3, fbm2 } from './noise.js';

export const CHUNK = 16;
export const HEIGHT = 64;
export const WORLD_CHUNKS = 12;

const idx = (x, y, z) => (y * CHUNK + z) * CHUNK + x;

class Chunk {
  constructor(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.data = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    this.meta = new Uint8Array(CHUNK * CHUNK * HEIGHT);
  }
}

export class World {
  constructor(seed = 20261128) {
    this.seed = seed;
    this.size = WORLD_CHUNKS;
    this.chunks = new Map();
    this.dirty = new Set();
    this.counts = new Int32Array(32);
    this.livingCount = 0;
    this.spawn = { x: 0, y: 40, z: 0 };
  }

  key(cx, cz) {
    return cx * 4096 + cz;
  }

  chunk(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return null;
    const k = this.key(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = new Chunk(cx, cz);
      this.chunks.set(k, c);
    }
    return c;
  }

  getBlock(x, y, z) {
    if (y < 0) return STONE;
    if (y >= HEIGHT) return AIR;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return STONE;
    const c = this.chunks.get(this.key(cx, cz));
    if (!c) return AIR;
    return c.data[idx(x - cx * CHUNK, y, z - cz * CHUNK)];
  }

  getPacked(x, y, z) {
    if (y < 0 || y >= HEIGHT) return 0;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return 0;
    const c = this.chunks.get(this.key(cx, cz));
    if (!c) return 0;
    const i = idx(x - cx * CHUNK, y, z - cz * CHUNK);
    return c.data[i] | ((c.meta[i] & 1) << 8);
  }

  touch(cx, cz) {
    const c = this.chunk(cx, cz);
    if (c) this.dirty.add(c);
  }

  setBlock(x, y, z, type, living = false) {
    if (y < 0 || y >= HEIGHT) return false;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const c = this.chunks.get(this.key(cx, cz));
    if (!c) return false;
    const lx = x - cx * CHUNK;
    const lz = z - cz * CHUNK;
    const i = idx(lx, y, lz);
    const old = c.data[i];
    const oldLiving = c.meta[i] === 1;
    if (old === type && oldLiving === !!living) return false;

    if (old !== AIR) {
      this.counts[old]--;
      if (oldLiving) this.livingCount--;
    }
    if (type !== AIR) {
      this.counts[type]++;
      if (living) this.livingCount++;
    }
    c.data[i] = type;
    c.meta[i] = living ? 1 : 0;

    this.touch(cx, cz);
    if (lx === 0) this.touch(cx - 1, cz);
    if (lx === CHUNK - 1) this.touch(cx + 1, cz);
    if (lz === 0) this.touch(cx, cz - 1);
    if (lz === CHUNK - 1) this.touch(cx, cz + 1);
    return true;
  }

  heightAt(x, z) {
    const s = this.seed;
    const roll = fbm2(x * 0.011, z * 0.011, 4, s);
    const detail = fbm2(x * 0.047, z * 0.047, 2, s + 91);
    const h = 24 + (roll - 0.5) * 34 + (detail - 0.5) * 4;
    return Math.max(8, Math.min(HEIGHT - 10, Math.floor(h)));
  }

  /* ---------- generation ---------- */
  generate() {
    const seed = this.seed;
    for (let cx = 0; cx < this.size; cx++) {
      for (let cz = 0; cz < this.size; cz++) {
        const c = new Chunk(cx, cz);
        this.chunks.set(this.key(cx, cz), c);
        for (let lz = 0; lz < CHUNK; lz++) {
          for (let lx = 0; lx < CHUNK; lx++) {
            const x = cx * CHUNK + lx;
            const z = cz * CHUNK + lz;
            const h = this.heightAt(x, z);
            for (let y = 0; y <= h; y++) {
              let t = STONE;
              if (y === h) t = h <= 18 ? SAND : GRASS;
              else if (y > h - 4) t = h <= 18 ? SAND : DIRT;

              if (y > 0 && y < h - 2) {
                const cave = noise3(x * 0.072, y * 0.1, z * 0.072, seed + 31);
                if (cave > 0.645) {
                  t = AIR;
                } else if (t === STONE && y < h - 6 &&
                  noise3(x * 0.17, y * 0.17, z * 0.17, seed + 77) > 0.79) {
                  t = CRYSTAL;
                }
              }

              if (t === GRASS) {
                const moss = fbm2(x * 0.06 + 17.3, z * 0.06 - 8.1, 3, seed + 51);
                const sand = fbm2(x * 0.035, z * 0.035, 2, seed + 19);
                if (moss > 0.57) t = MOSS;
                else if (sand > 0.72) t = SAND;
              }

              if (t === AIR) continue;
              const i = idx(lx, y, lz);
              c.data[i] = t;
              c.meta[i] = 1;
            }
          }
        }
      }
    }

    this.decorate();
    this.setSpawn();
    this.recount();
  }

  setRaw(x, y, z, type, living = true) {
    if (y < 0 || y >= HEIGHT) return;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const c = this.chunks.get(this.key(cx, cz));
    if (!c) return;
    const i = idx(x - cx * CHUNK, y, z - cz * CHUNK);
    c.data[i] = type;
    c.meta[i] = living ? 1 : 0;
  }

  decorate() {
    const max = this.size * CHUNK;
    for (let x = 2; x < max - 2; x++) {
      for (let z = 2; z < max - 2; z++) {
        const h = this.heightAt(x, z);
        const top = this.getBlock(x, h, z);
        if (top !== GRASS && top !== MOSS) continue;
        const r = hash2(x, z, this.seed + 501);
        if (r > 0.992) this.tree(x, h + 1, z);
        else if (r > 0.988) this.spire(x, h + 1, z, 2);
        else if (r > 0.93 && this.getBlock(x, h + 1, z) === AIR) {
          this.setRaw(x, h + 1, z, BLOOM);
        }
      }
    }

    // A few guaranteed crystal spires around spawn so the rule is visible at once.
    const mid = Math.floor(max / 2);
    const spots = [[6, -7, 4], [-7, -4, 3], [4, 8, 3]];
    for (const [dx, dz, hh] of spots) {
      const x = mid + dx;
      const z = mid + dz;
      this.spire(x, this.heightAt(x, z) + 1, z, hh);
    }
  }

  tree(x, y, z) {
    const trunk = 4 + Math.floor(hash2(x, z, this.seed + 7) * 3);
    for (let i = 0; i < trunk; i++) this.setRaw(x, y + i, z, WOOD);
    const cy = y + trunk;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -2; dy <= 1; dy++) {
          const d = Math.abs(dx) + Math.abs(dz) + Math.abs(dy) * 1.4;
          if (d > 3.6) continue;
          if (dx === 0 && dz === 0 && dy < 1) continue;
          const bx = x + dx;
          const by = cy + dy;
          const bz = z + dz;
          if (this.getBlock(bx, by, bz) === AIR && hash2(bx * 3 + dy, bz, 9) > 0.12) {
            this.setRaw(bx, by, bz, LEAVES);
          }
        }
      }
    }
  }

  spire(x, y, z, height = 3) {
    if (this.getBlock(x, y - 1, z) === AIR) return;
    const base = [
      [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
    ];
    for (let i = 0; i < height; i++) {
      const spread = i === 0 ? 1 : 0;
      for (const [dx, dz] of base) {
        if (spread === 0 && (dx !== 0 || dz !== 0)) continue;
        if (this.getBlock(x + dx, y + i, z + dz) === AIR) {
          this.setRaw(x + dx, y + i, z + dz, CRYSTAL);
        }
      }
    }
  }

  recount() {
    this.counts.fill(0);
    this.livingCount = 0;
    for (const c of this.chunks.values()) {
      for (let i = 0; i < c.data.length; i++) {
        const t = c.data[i];
        if (t !== AIR) {
          this.counts[t]++;
          if (c.meta[i]) this.livingCount++;
        }
      }
    }
  }

  setSpawn() {
    const mid = Math.floor((this.size * CHUNK) / 2);
    const h = this.heightAt(mid, mid);
    // Clear a small plateau so the opening view is open and walkable.
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const x = mid + dx;
        const z = mid + dz;
        for (let y = h + 1; y < HEIGHT; y++) {
          if (this.getBlock(x, y, z) !== AIR) this.setRaw(x, y, z, AIR, false);
        }
      }
    }
    this.spawn = { x: mid + 0.5, y: h + 1.02, z: mid + 0.5 };
  }
}
