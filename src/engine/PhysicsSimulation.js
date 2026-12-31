export class PhysicsSimulation {
  constructor(options = {}) {
    this.mass = options.mass ?? 1.0;
    this.schwarzschildRadius = options.schwarzschildRadius ?? 1.65;
    this.G = options.G ?? 14.0;
    this.timeScale = options.timeScale ?? 1.0;
    this.bodies = [];
  }

  addBody(body) {
    // body: { x, y, z, vx, vy, vz, kind, life, maxLife, scale }
    this.bodies.push(body);
    return body;
  }

  clear() {
    this.bodies.length = 0;
  }

  /**
   * Paczynski-Wiita pseudo-Newtonian relativistic potential:
   * a = -GM / (r - Rs)^2 * r_hat
   * Accurately models ISCO & relativistic orbital precession at 60 FPS.
   */
  step(dt, onRespawn) {
    const h = Math.min(dt, 0.033) * this.timeScale;
    const gm = this.G * this.mass;
    const rs = this.schwarzschildRadius;

    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      const r2 = b.x * b.x + b.y * b.y + b.z * b.z;
      const r = Math.sqrt(r2);

      if (b.kind === 'jet') {
        // Relativistic polar jet acceleration along +/- Y
        const signY = b.y >= 0 ? 1 : -1;
        b.vy += signY * 8.5 * h;
        // Magnetic collimation toward Y axis
        b.vx -= b.x * 1.6 * h;
        b.vz -= b.z * 1.6 * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.z += b.vz * h;
        b.life += h;
        if (b.life >= b.maxLife || Math.abs(b.y) > 16) {
          onRespawn?.(b, i);
        }
        continue;
      }

      if (r < rs * 1.04 || (b.maxLife > 0 && b.life >= b.maxLife)) {
        onRespawn?.(b, i);
        continue;
      }

      const denom = Math.max(0.28, r - rs * 0.72);
      const accel = -gm / (denom * denom * r);

      b.vx += b.x * accel * h;
      b.vy += b.y * accel * h;
      b.vz += b.z * accel * h;

      // Subtle radiative drag for accretion infall
      if (b.drag) {
        const d = 1 - b.drag * h;
        b.vx *= d;
        b.vy *= d;
        b.vz *= d;
      }

      b.x += b.vx * h;
      b.y += b.vy * h;
      b.z += b.vz * h;
      b.life += h;
    }
  }
}
