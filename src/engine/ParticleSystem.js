import * as THREE from 'three/webgpu';
import { PhysicsSimulation } from './PhysicsSimulation.js';

export class ParticleSystem {
  constructor(scene, maxCount = 2400) {
    this.scene = scene;
    this.maxCount = maxCount;
    this.activeCount = Math.min(1400, maxCount);
    this.physics = new PhysicsSimulation();
    this.mesh = null;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
  }

  init() {
    const geo = new THREE.OctahedronGeometry(0.018, 0);
    const mat = new THREE.MeshBasicNodeMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.maxCount; i++) {
      const body = this._createParticle(i);
      this.physics.addBody(body);
    }

    this.mesh.count = this.activeCount;
    this.scene.add(this.mesh);
    this._syncInstances();
  }

  _createParticle(index) {
    const r = 3.2 + Math.pow(Math.random(), 1.35) * 6.5;
    const angle = Math.random() * Math.PI * 2;
    const thickness = (Math.random() - 0.5) * (0.04 + (r - 3.2) * 0.015);

    const rs = this.physics.schwarzschildRadius;
    const vMag = Math.sqrt((this.physics.G * this.physics.mass) / Math.max(0.5, r - rs * 0.72));

    // Counter-clockwise Keplerian orbit in XZ plane
    const vx = -Math.sin(angle) * vMag;
    const vz = Math.cos(angle) * vMag;

    return {
      kind: 'disk',
      x: Math.cos(angle) * r,
      y: thickness,
      z: Math.sin(angle) * r,
      vx,
      vy: (Math.random() - 0.5) * 0.08,
      vz,
      life: Math.random() * 6,
      maxLife: 8 + Math.random() * 8,
      scale: 0.45 + Math.random() * 1.15,
      drag: 0.012
    };
  }

  _respawn(body, idx) {
    const fresh = this._createParticle(idx);
    Object.assign(body, fresh);
    body.life = 0;
  }

  setActiveCount(count) {
    this.activeCount = Math.max(100, Math.min(this.maxCount, count));
    if (this.mesh) {
      this.mesh.count = this.activeCount;
    }
  }

  setPhysicsParams({ mass, speed }) {
    if (mass !== undefined) this.physics.mass = mass;
    if (speed !== undefined) this.physics.timeScale = speed;
  }

  update(dt, camera) {
    this.physics.step(dt, (b, idx) => this._respawn(b, idx));
    this._syncInstances(camera);
  }

  _syncInstances(camera) {
    if (!this.mesh) return;
    const dummy = this._dummy;
    const col = this._color;
    const bodies = this.physics.bodies;
    const camDirX = camera ? camera.position.x : 0;
    const camDirZ = camera ? camera.position.z : 1;
    const camLen = Math.hypot(camDirX, camDirZ) || 1;
    const nx = camDirX / camLen;
    const nz = camDirZ / camLen;

    for (let i = 0; i < this.activeCount; i++) {
      const b = bodies[i];
      dummy.position.set(b.x, b.y, b.z);

      // Velocity stretch for cinematic motion feel
      const speed = Math.hypot(b.vx, b.vy, b.vz);
      const s = b.scale;
      dummy.scale.set(s, s, s * (1 + Math.min(2.2, speed * 0.25)));
      if (speed > 0.01) {
        dummy.lookAt(b.x + b.vx, b.y + b.vy, b.z + b.vz);
      }
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);

      if (b.kind === 'jet') {
        const fade = 1 - b.life / b.maxLife;
        col.setRGB(0.45 * fade, 0.72 * fade, 1.35 * fade);
      } else {
        // Relativistic Doppler shift based on velocity toward camera
        const approach = (b.vx * nx + b.vz * nz) / Math.max(1, speed);
        const r = Math.hypot(b.x, b.z);
        const heat = Math.max(0, Math.min(1, 1 - (r - 2.4) / 7.2));
        if (approach > 0) {
          // Approaching: bright blue-white
          col.setRGB(0.85 + approach * 0.45, 0.78 + approach * 0.55, 0.65 + approach * 0.85);
        } else {
          // Receding: deep fiery amber-crimson
          const dim = 0.55 + 0.45 * (1 + approach);
          col.setRGB((1.25 * heat + 0.55) * dim, (0.48 * heat + 0.16) * dim, 0.08 * dim);
        }
      }
      this.mesh.setColorAt(i, col);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
      this.mesh = null;
    }
  }
}
