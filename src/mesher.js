import * as THREE from 'three';
import { BLOCK_DEFS } from './blocks.js';
import { CHUNK, HEIGHT } from './world.js';
import { hash3 } from './noise.js';

const W = CHUNK + 2;
// Reused between rebuilds: builds are synchronous, so one scratch buffer is enough.
const pad = new Uint8Array(W * (HEIGHT + 2) * W);
const AO_LEVELS = [0.5, 0.7, 0.86, 1.0];
const SHADES = { px: 0.82, nx: 0.72, py: 1.0, ny: 0.5, pz: 0.92, nz: 0.78 };

const FACES = [
  { key: 'px', dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { key: 'nx', dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { key: 'py', dir: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { key: 'ny', dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { key: 'pz', dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { key: 'nz', dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

for (const face of FACES) {
  const axes = [0, 1, 2].filter((a) => face.dir[a] === 0);
  face.ao = face.corners.map((corner) => {
    const s1 = [0, 0, 0];
    const s2 = [0, 0, 0];
    s1[axes[0]] = corner[axes[0]] === 1 ? 1 : -1;
    s2[axes[1]] = corner[axes[1]] === 1 ? 1 : -1;
    return {
      s1,
      s2,
      c: [s1[0] + s2[0], s1[1] + s2[1], s1[2] + s2[2]],
    };
  });
  face.shade = SHADES[face.key];
}

const LINEAR = {};
for (const id of Object.keys(BLOCK_DEFS)) {
  const def = BLOCK_DEFS[id];
  const side = new THREE.Color(def.color);
  const top = new THREE.Color(def.topColor ?? def.color);
  LINEAR[id] = {
    side: [side.r, side.g, side.b],
    top: [top.r, top.g, top.b],
  };
}

function solid(pad, x, y, z) {
  if (x < -1 || x > CHUNK || z < -1 || z > CHUNK) return 1;
  if (y < -1) return 1;
  if (y > HEIGHT) return 0;
  return pad[((y + 1) * W + (z + 1)) * W + (x + 1)] !== 0 ? 1 : 0;
}

export function buildChunkGeometry(world, chunk) {
  const ox = chunk.cx * CHUNK;
  const oz = chunk.cz * CHUNK;

  for (let y = -1; y <= HEIGHT; y++) {
    for (let z = -1; z <= CHUNK; z++) {
      for (let x = -1; x <= CHUNK; x++) {
        pad[((y + 1) * W + (z + 1)) * W + (x + 1)] = world.getBlock(ox + x, y, oz + z);
      }
    }
  }

  const positions = [];
  const colors = [];
  const indices = [];
  let vi = 0;

  for (let y = 0; y < HEIGHT; y++) {
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const t = pad[((y + 1) * W + (z + 1)) * W + (x + 1)];
        if (t === 0) continue;
        const def = LINEAR[t];
        const wx = ox + x;
        const wz = oz + z;
        const jitter = 0.93 + hash3(wx, y, wz, 17) * 0.14;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          if (pad[((ny + 1) * W + (nz + 1)) * W + (nx + 1)] !== 0) continue;

          const base = face.dir[1] === 1 ? def.top : def.side;
          const shade = face.shade * jitter;
          const start = vi;

          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            const off = face.ao[c];
            const bx = nx;
            const by = ny;
            const bz = nz;
            const s1 = solid(pad, bx + off.s1[0], by + off.s1[1], bz + off.s1[2]);
            const s2 = solid(pad, bx + off.s2[0], by + off.s2[1], bz + off.s2[2]);
            let ao;
            if (s1 && s2) ao = 0;
            else ao = 3 - (s1 + s2 + solid(pad, bx + off.c[0], by + off.c[1], bz + off.c[2]));

            const light = AO_LEVELS[ao] * shade;
            positions.push(wx + corner[0], y + corner[1], wz + corner[2]);
            colors.push(base[0] * light, base[1] * light, base[2] * light);
            vi++;
          }
          indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}
