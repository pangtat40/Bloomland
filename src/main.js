import * as THREE from 'three';
import './style.css';
import { World, HEIGHT } from './world.js';
import { AIR, HOTBAR, BLOCK_DEFS } from './blocks.js';
import { buildChunkGeometry } from './mesher.js';
import { Player } from './player.js';
import { Life } from './life.js';

/* ---------------- DOM ---------------- */
const canvas = document.getElementById('game');
const overlay = document.getElementById('overlay');
const pauseEl = document.getElementById('pause');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('startBtn');
const resumeBtn = document.getElementById('resumeBtn');
const hotbarEl = document.getElementById('hotbar');
const livingEl = document.getElementById('livingCount');
const rateEl = document.getElementById('growthRate');
const lifeBtn = document.getElementById('lifeToggle');
const blockNameEl = document.getElementById('blockName');
const toastEl = document.getElementById('toast');

/* ---------------- renderer ---------------- */
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd8e9dc, 55, 150);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 420);
camera.rotation.order = 'YXZ';

const world = new World(20261128);
const player = new Player(world);
const life = new Life(world);

const blockMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
const chunkMeshes = new Map();

/* ---------------- highlight ---------------- */
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0xf4ffe0, transparent: true, opacity: 0.9 }),
);
highlight.visible = false;
scene.add(highlight);

/* ---------------- particles ---------------- */
const P_MAX = 240;
const dummy = new THREE.Object3D();
const particleMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
  P_MAX,
);
particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
particleMesh.frustumCulled = false;
const particles = [];
for (let i = 0; i < P_MAX; i++) {
  particles.push({
    life: 0,
    max: 0,
    size: 0.1,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
  });
  particleMesh.setColorAt(i, new THREE.Color(0xffffff));
  dummy.position.set(0, -999, 0);
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  particleMesh.setMatrixAt(i, dummy.matrix);
}
scene.add(particleMesh);
let particleCursor = 0;

function burst(x, y, z, type, count = 9) {
  const base = new THREE.Color(BLOCK_DEFS[type]?.color ?? 0xffffff);
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const index = particleCursor;
    particleCursor = (particleCursor + 1) % P_MAX;
    const p = particles[index];
    p.life = 0.0001;
    p.max = 0.45 + Math.random() * 0.5;
    p.size = 0.07 + Math.random() * 0.09;
    p.pos.set(
      x + (Math.random() - 0.5) * 0.6,
      y + (Math.random() - 0.5) * 0.6,
      z + (Math.random() - 0.5) * 0.6,
    );
    p.vel.set(
      (Math.random() - 0.5) * 4.5,
      1.5 + Math.random() * 4,
      (Math.random() - 0.5) * 4.5,
    );
    tint.copy(base).multiplyScalar(0.8 + Math.random() * 0.45);
    particleMesh.setColorAt(index, tint);
  }
  if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
}

function updateParticles(dt) {
  let changed = false;
  for (let i = 0; i < P_MAX; i++) {
    const p = particles[i];
    if (p.max === 0) continue;
    p.life += dt;
    if (p.life >= p.max) {
      p.max = 0;
      dummy.position.set(0, -999, 0);
      dummy.scale.setScalar(0);
    } else {
      p.vel.y -= 18 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const k = 1 - p.life / p.max;
      dummy.position.copy(p.pos);
      dummy.scale.setScalar(p.size * k);
      dummy.rotation.set(p.life * 7, p.life * 4.5, 0);
    }
    dummy.updateMatrix();
    particleMesh.setMatrixAt(i, dummy.matrix);
    changed = true;
  }
  if (changed) particleMesh.instanceMatrix.needsUpdate = true;
}

/* ---------------- floating spores ---------------- */
const SPORES = 240;
const sporeGeo = new THREE.BufferGeometry();
const sporePositions = new Float32Array(SPORES * 3);
sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));

function scatterSpores(cx, cy, cz) {
  for (let i = 0; i < SPORES; i++) {
    sporePositions[i * 3] = cx + (Math.random() - 0.5) * 30;
    sporePositions[i * 3 + 1] = cy + 2 + Math.random() * 14;
    sporePositions[i * 3 + 2] = cz + (Math.random() - 0.5) * 30;
  }
  sporeGeo.attributes.position.needsUpdate = true;
}
const spores = new THREE.Points(
  sporeGeo,
  new THREE.PointsMaterial({
    color: 0xe9ffbd,
    size: 0.08,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }),
);
spores.frustumCulled = false;
scene.add(spores);

function updateSpores(dt, time) {
  const arr = sporeGeo.attributes.position.array;
  const px = player.pos.x;
  const py = player.pos.y;
  const pz = player.pos.z;
  for (let i = 0; i < SPORES; i++) {
    const i3 = i * 3;
    arr[i3 + 1] += dt * 0.4;
    arr[i3] += Math.sin(time * 0.0004 + i) * dt * 0.25;
    arr[i3 + 2] += Math.cos(time * 0.0003 + i * 1.7) * dt * 0.25;

    const dx = arr[i3] - px;
    const dz = arr[i3 + 2] - pz;
    if (Math.abs(dx) > 20) arr[i3] -= dx * 0.02;
    if (Math.abs(dz) > 20) arr[i3 + 2] -= dz * 0.02;
    if (arr[i3 + 1] > py + 20) arr[i3 + 1] = py - 2;
    if (arr[i3 + 1] < py - 4) arr[i3 + 1] = py + 14;
  }
  sporeGeo.attributes.position.needsUpdate = true;
}

/* ---------------- chunk meshes ---------------- */
const dirtySet = new Set();

function refreshChunk(chunk) {
  const geo = buildChunkGeometry(world, chunk);
  let mesh = chunkMeshes.get(chunk);
  if (mesh) {
    mesh.geometry.dispose();
    mesh.geometry = geo;
  } else {
    mesh = new THREE.Mesh(geo, blockMaterial);
    chunkMeshes.set(chunk, mesh);
    scene.add(mesh);
  }
}

function rebuildDirty(budget) {
  if (world.dirty.size === 0) return;
  let left = budget;
  for (const chunk of world.dirty) {
    world.dirty.delete(chunk);
    refreshChunk(chunk);
    if (--left <= 0) break;
  }
}

/* ---------------- raycast ---------------- */
function raycast(origin, dir, maxDist) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const tDeltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
  const tDeltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
  const tDeltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
  let tMaxX = dir.x === 0
    ? Infinity
    : (stepX > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(dir.x);
  let tMaxY = dir.y === 0
    ? Infinity
    : (stepY > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(dir.y);
  let tMaxZ = dir.z === 0
    ? Infinity
    : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) / Math.abs(dir.z);

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  for (let i = 0; i < 200; i++) {
    if (world.getBlock(x, y, z) !== AIR) return { x, y, z, nx, ny, nz };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }
    if (t > maxDist) return null;
  }
  return null;
}

let target = null;
const lookDir = new THREE.Vector3();

function updateTarget() {
  lookDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  target = raycast(camera.position, lookDir, 7);
  if (target && started && !paused) {
    highlight.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    highlight.visible = true;
  } else {
    highlight.visible = false;
  }
}

/* ---------------- interaction ---------------- */
function blockHitsPlayer(x, y, z) {
  const p = player.pos;
  const r = player.radius;
  return x + 1 > p.x - r && x < p.x + r &&
    y + 1 > p.y && y < p.y + player.height &&
    z + 1 > p.z - r && z < p.z + r;
}

function doMine() {
  if (!target || target.y < 1) return;
  const t = world.getBlock(target.x, target.y, target.z);
  if (t === AIR) return;
  if (world.setBlock(target.x, target.y, target.z, AIR, false)) {
    burst(target.x + 0.5, target.y + 0.5, target.z + 0.5, t, 10);
  }
}

function doPlace() {
  if (!target) return;
  if (!target.nx && !target.ny && !target.nz) return;
  const x = target.x + target.nx;
  const y = target.y + target.ny;
  const z = target.z + target.nz;
  if (y < 0 || y >= HEIGHT) return;
  if (world.getBlock(x, y, z) !== AIR) return;
  if (blockHitsPlayer(x, y, z)) return;
  const type = HOTBAR[selected];
  if (world.setBlock(x, y, z, type, false)) {
    burst(x + 0.5, y + 0.5, z + 0.5, type, 4);
  }
}

/* ---------------- input state ---------------- */
const keys = new Set();
let started = false;
let paused = false;
let locked = false;
let hadLock = false;
let dragging = false;
let dragX = 0;
let dragY = 0;
let mining = false;
let placing = false;
let mineTimer = 0;
let placeTimer = 0;
let selected = 0;

/* ---------------- hotbar ---------------- */
function buildHotbar() {
  hotbarEl.innerHTML = '';
  HOTBAR.forEach((type, i) => {
    const def = BLOCK_DEFS[type];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot';
    btn.innerHTML = `<span class="num">${i + 1}</span><span class="swatch" style="background:${def.css}"></span><span class="name">${def.name}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectSlot(i);
    });
    hotbarEl.appendChild(btn);
  });
}

function selectSlot(i) {
  selected = i;
  Array.from(hotbarEl.children).forEach((el, j) => el.classList.toggle('selected', j === i));
  blockNameEl.textContent = BLOCK_DEFS[HOTBAR[i]].name;
}

/* ---------------- toast / hud ---------------- */
let toastTimer = 0;
function showToast(text, ms = 2600) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

function updateHud() {
  livingEl.textContent = world.livingCount.toLocaleString('id-ID');
  rateEl.textContent = life.enabled ? `+${life.rate}/dtk` : '0/dtk';
}

function toggleLife() {
  life.enabled = !life.enabled;
  lifeBtn.classList.toggle('off', !life.enabled);
  lifeBtn.querySelector('.label').textContent = life.enabled ? 'HIDUP' : 'MATI';
  showToast(life.enabled ? 'Kehidupan berjalan lagi.' : 'Kehidupan dihentikan. Dunia membeku.');
}

/* ---------------- pointer lock / start ---------------- */
function requestLock() {
  try {
    const p = canvas.requestPointerLock?.();
    if (p && typeof p.then === 'function') p.catch(() => {});
  } catch {
    /* fallback: drag to look */
  }
}

function startGame() {
  if (started) return;
  started = true;
  paused = false;
  overlay.classList.add('hidden');
  hud.classList.remove('hidden');
  startBtn.blur();
  requestLock();
  showToast('Kristal di depannya tumbuh sendiri. Blok yang kamu pasang membeku.', 7000);
  lastTime = performance.now();
}

function showPause() {
  if (!started) return;
  paused = true;
  keys.clear();
  mining = false;
  placing = false;
  highlight.visible = false;
  pauseEl.classList.remove('hidden');
}

function resumeGame() {
  paused = false;
  pauseEl.classList.add('hidden');
  keys.clear();
  requestLock();
  lastTime = performance.now();
}

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  document.body.classList.toggle('locked', locked);
  if (locked) hadLock = true;
  else if (hadLock && started) showPause();
});

document.addEventListener('pointerlockerror', () => {
  locked = false;
});

startBtn.addEventListener('click', startGame);
resumeBtn.addEventListener('click', resumeGame);
pauseEl.addEventListener('click', (e) => {
  if (e.target === pauseEl) resumeGame();
});

/* ---------------- keyboard / mouse ---------------- */
window.addEventListener('keydown', (e) => {
  if (!started) {
    if (e.code === 'Enter' && !startBtn.disabled) startBtn.click();
    return;
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyF') {
    player.flying = !player.flying;
    player.vel.y = 0;
    showToast(player.flying ? 'Mode terbang aktif.' : 'Mode terbang mati.');
  } else if (e.code === 'KeyL') {
    toggleLife();
  } else if (e.code === 'KeyR') {
    respawn();
  } else if (e.code.startsWith('Digit')) {
    const n = parseInt(e.code.slice(5), 10);
    if (n >= 1 && n <= HOTBAR.length) selectSlot(n - 1);
  } else if (e.code === 'Escape' && !locked) {
    if (paused) resumeGame();
    else showPause();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  mining = false;
  placing = false;
  dragging = false;
});

canvas.addEventListener('mousedown', (e) => {
  if (!started || paused) return;
  dragging = true;
  dragX = e.clientX;
  dragY = e.clientY;
  if (e.button === 0) {
    mining = true;
    mineTimer = 0;
  } else if (e.button === 2) {
    placing = true;
    placeTimer = 0;
    doPlace();
  }
});

window.addEventListener('mouseup', (e) => {
  dragging = false;
  if (e.button === 0) mining = false;
  if (e.button === 2) placing = false;
});

window.addEventListener('mousemove', (e) => {
  if (!started || paused) return;
  if (locked) {
    player.look(e.movementX, e.movementY);
    return;
  }
  if (dragging) {
    player.look(e.clientX - dragX, e.clientY - dragY);
    dragX = e.clientX;
    dragY = e.clientY;
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('wheel', (e) => {
  if (!started) return;
  e.preventDefault();
  const dir = e.deltaY > 0 ? 1 : -1;
  selectSlot((selected + dir + HOTBAR.length) % HOTBAR.length);
}, { passive: false });

lifeBtn.addEventListener('click', toggleLife);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
});

/* ---------------- respawn ---------------- */
function respawn() {
  const s = world.spawn;
  let y = HEIGHT - 1;
  while (y > 0 && world.getBlock(Math.floor(s.x), y, Math.floor(s.z)) === AIR) y--;
  player.spawn(s.x, y + 1.05, s.z);
  showToast('Kembali ke titik awal.');
}

/* ---------------- loop ---------------- */
let lastTime = performance.now();
let hudTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const active = started && !paused;

  if (active) {
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');
    player.update(dt, {
      forward: keys.has('KeyW') || keys.has('ArrowUp'),
      back: keys.has('KeyS') || keys.has('ArrowDown'),
      left: keys.has('KeyA') || keys.has('ArrowLeft'),
      right: keys.has('KeyD') || keys.has('ArrowRight'),
      jump: keys.has('Space'),
      sprint: shift,
      down: shift,
    });

    life.update(dt, player.pos);

    camera.position.set(player.pos.x, player.pos.y + player.eye, player.pos.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    updateTarget();

    if (mining) {
      mineTimer -= dt;
      if (mineTimer <= 0) {
        doMine();
        mineTimer = 0.22;
      }
    }
    if (placing) {
      placeTimer -= dt;
      if (placeTimer <= 0) {
        doPlace();
        placeTimer = 0.22;
      }
    }
    if (player.pos.y < -8) respawn();
  } else if (started) {
    camera.position.set(player.pos.x, player.pos.y + player.eye, player.pos.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
  }

  updateParticles(dt);
  updateSpores(dt, now);
  rebuildDirty(2);

  hudTimer -= dt;
  if (hudTimer <= 0) {
    hudTimer = 0.25;
    updateHud();
  }

  renderer.render(scene, camera);
}

/* ---------------- boot ---------------- */
async function boot() {
  startBtn.textContent = 'Membangun dunia… 0%';
  await new Promise((r) => setTimeout(r, 60));

  world.generate();

  const allChunks = [...world.chunks.values()];
  for (let i = 0; i < allChunks.length; i++) {
    refreshChunk(allChunks[i]);
    if (i % 6 === 5) {
      const pct = Math.round(((i + 1) / allChunks.length) * 100);
      startBtn.textContent = `Membangun dunia… ${pct}%`;
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  const s = world.spawn;
  player.spawn(s.x, s.y, s.z);
  player.yaw = -0.62;
  camera.position.set(player.pos.x, player.pos.y + player.eye, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  scatterSpores(s.x, s.y, s.z);

  buildHotbar();
  selectSlot(0);
  updateHud();

  startBtn.disabled = false;
  startBtn.textContent = 'Masuk ke dunia';
  requestAnimationFrame(frame);
}

boot();
