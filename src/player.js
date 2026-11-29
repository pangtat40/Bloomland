import * as THREE from 'three';
import { AIR } from './blocks.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.flying = false;
    this.radius = 0.3;
    this.height = 1.8;
    this.eye = 1.62;
  }

  spawn(x, y, z) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.onGround = false;
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0022;
    this.pitch -= dy * 0.0022;
    const lim = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  collidesAt(px, py, pz) {
    const r = this.radius;
    const minX = Math.floor(px - r);
    const maxX = Math.floor(px + r);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + this.height - 0.001);
    const minZ = Math.floor(pz - r);
    const maxZ = Math.floor(pz + r);
    const w = this.world;
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (w.getBlock(x, y, z) !== AIR) return true;
        }
      }
    }
    return false;
  }

  update(dt, input) {
    dt = Math.min(dt, 0.05);
    const speed = this.flying ? 14 : input.sprint ? 8.6 : 5.4;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    let fx = 0;
    let fz = 0;
    if (input.forward) { fx -= sinY; fz -= cosY; }
    if (input.back) { fx += sinY; fz += cosY; }
    if (input.left) { fx -= cosY; fz += sinY; }
    if (input.right) { fx += cosY; fz -= sinY; }
    const len = Math.hypot(fx, fz);
    if (len > 0) { fx /= len; fz /= len; }

    const accel = this.flying ? 16 : 13;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (fx * speed - this.vel.x) * k;
    this.vel.z += (fz * speed - this.vel.z) * k;

    if (this.flying) {
      const vy = (input.jump ? 1 : 0) - (input.down ? 1 : 0);
      this.vel.y += (vy * speed - this.vel.y) * k;
    } else {
      this.vel.y -= 27 * dt;
      if (this.vel.y < -46) this.vel.y = -46;
      if (input.jump && this.onGround) {
        this.vel.y = 8.7;
        this.onGround = false;
      }
    }

    this.onGround = false;
    this.moveAxis('y', this.vel.y * dt);
    this.moveAxis('x', this.vel.x * dt);
    this.moveAxis('z', this.vel.z * dt);
  }

  moveAxis(axis, amount) {
    if (amount === 0) return;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.18));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      this.pos[axis] += step;
      if (this.collidesAt(this.pos.x, this.pos.y, this.pos.z)) {
        this.pos[axis] -= step;
        if (axis === 'y') {
          if (step < 0) this.onGround = true;
          this.vel.y = 0;
        } else {
          if (this.onGround && this.tryStep(axis, step)) return;
          this.vel[axis] = 0;
        }
        return;
      }
    }
  }

  tryStep(axis, step) {
    const x0 = this.pos.x;
    const y0 = this.pos.y;
    const z0 = this.pos.z;
    this.pos.y += 1.02;
    if (!this.collidesAt(this.pos.x, this.pos.y, this.pos.z)) {
      this.pos[axis] += step * 1.2;
      if (!this.collidesAt(this.pos.x, this.pos.y, this.pos.z)) return true;
    }
    this.pos.set(x0, y0, z0);
    this.vel[axis] = 0;
    return false;
  }
}
