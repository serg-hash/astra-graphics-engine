import * as THREE from 'three/webgpu';

export class TouchController {
  constructor(camera, domElement, options = {}) {
    this.camera = camera;
    this.domElement = domElement;

    this.target = new THREE.Vector3(...(options.target || [0, 0, 0]));
    this.defaultState = {
      theta: options.theta ?? 0.35,
      phi: options.phi ?? 1.38,
      radius: options.radius ?? 14.5,
      target: new THREE.Vector3(...(options.target || [0, 0, 0]))
    };

    // Current smoothed spherical coordinates
    this.theta = this.defaultState.theta;
    this.phi = this.defaultState.phi;
    this.radius = this.defaultState.radius;

    // Target spherical coordinates
    this.targetTheta = this.theta;
    this.targetPhi = this.phi;
    this.targetRadius = this.radius;
    this.targetPan = this.target.clone();

    this.minRadius = options.minRadius ?? 4.2;
    this.maxRadius = options.maxRadius ?? 42.0;
    this.minPhi = 0.08;
    this.maxPhi = Math.PI - 0.08;

    this.damping = options.damping ?? 8.5;
    this.autoOrbit = options.autoOrbit ?? true;
    this.autoOrbitSpeed = options.autoOrbitSpeed ?? 0.055;
    this.idleTimer = 0;

    // Pointer tracking (supports multi-touch pinch + pan + mouse)
    this.pointers = new Map();
    this.prevPinchDist = null;
    this.prevCenter = null;
    this.lastTapTime = 0;

    this._bindEvents();
    this.update(0.016);
  }

  _bindEvents() {
    const el = this.domElement;
    el.style.touchAction = 'none';

    this._onPointerDown = (e) => {
      el.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.idleTimer = 0;

      if (this.pointers.size === 1) {
        const now = performance.now();
        if (now - this.lastTapTime < 280) {
          this.reset();
        }
        this.lastTapTime = now;
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.prevPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this.prevCenter = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      }
    };

    this._onPointerMove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const curr = { x: e.clientX, y: e.clientY };
      this.pointers.set(e.pointerId, curr);
      this.idleTimer = 0;

      if (this.pointers.size === 1) {
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const scale = 0.0065;
        this.targetTheta -= dx * scale;
        this.targetPhi = Math.max(this.minPhi, Math.min(this.maxPhi, this.targetPhi - dy * scale));
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const center = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };

        if (this.prevPinchDist && dist > 1) {
          const ratio = this.prevPinchDist / dist;
          this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this.targetRadius * ratio));
        }

        if (this.prevCenter) {
          const panX = (center.x - this.prevCenter.x) * 0.008 * (this.radius / 14);
          const panY = (center.y - this.prevCenter.y) * 0.008 * (this.radius / 14);
          this._panCamera(panX, panY);
        }

        this.prevPinchDist = dist;
        this.prevCenter = center;
      }
    };

    this._onPointerUp = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.prevPinchDist = null;
        this.prevCenter = null;
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this.idleTimer = 0;
      const factor = Math.exp(e.deltaY * 0.0011);
      this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this.targetRadius * factor));
    };

    el.addEventListener('pointerdown', this._onPointerDown);
    el.addEventListener('pointermove', this._onPointerMove);
    el.addEventListener('pointerup', this._onPointerUp);
    el.addEventListener('pointercancel', this._onPointerUp);
    el.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _panCamera(dx, dy) {
    const forward = new THREE.Vector3().subVectors(this.target, this.camera.position).normalize();
    const right = new THREE.Vector3().crossVectors(forward, this.camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();

    this.targetPan.addScaledVector(right, -dx);
    this.targetPan.addScaledVector(up, dy);
    if (this.targetPan.length() > 8) {
      this.targetPan.setLength(8);
    }
  }

  setPreset({ theta, phi, radius, target }) {
    if (theta !== undefined) this.targetTheta = theta;
    if (phi !== undefined) this.targetPhi = Math.max(this.minPhi, Math.min(this.maxPhi, phi));
    if (radius !== undefined) this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, radius));
    if (target) this.targetPan.set(...target);
    this.idleTimer = 0;
  }

  reset() {
    this.setPreset({
      theta: this.defaultState.theta,
      phi: this.defaultState.phi,
      radius: this.defaultState.radius,
      target: this.defaultState.target.toArray()
    });
  }

  update(dt) {
    if (this.pointers.size === 0) {
      this.idleTimer += dt;
      if (this.autoOrbit && this.idleTimer > 2.2) {
        this.targetTheta += this.autoOrbitSpeed * dt;
      }
    }

    const alpha = 1 - Math.exp(-this.damping * dt);
    this.theta += (this.targetTheta - this.theta) * alpha;
    this.phi += (this.targetPhi - this.phi) * alpha;
    this.radius += (this.targetRadius - this.radius) * alpha;
    this.target.lerp(this.targetPan, alpha);

    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sinPhi * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sinPhi * Math.cos(this.theta)
    );
    this.camera.lookAt(this.target);
  }

  dispose() {
    const el = this.domElement;
    el.removeEventListener('pointerdown', this._onPointerDown);
    el.removeEventListener('pointermove', this._onPointerMove);
    el.removeEventListener('pointerup', this._onPointerUp);
    el.removeEventListener('pointercancel', this._onPointerUp);
    el.removeEventListener('wheel', this._onWheel);
  }
}
