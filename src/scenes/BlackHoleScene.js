import * as THREE from 'three/webgpu';
import {
  Fn,
  uniform,
  vec2,
  vec3,
  vec4,
  float,
  int,
  Loop,
  If,
  Break,
  positionWorld,
  cameraPosition,
  normalize,
  length,
  dot,
  cross,
  pow,
  sqrt,
  exp,
  clamp,
  smoothstep,
  mix,
  sin,
  cos,
  atan,
  fract,
  floor,
  abs,
  max,
  min
} from 'three/tsl';
import { BaseScene } from '../engine/BaseScene.js';
import { ParticleSystem } from '../engine/ParticleSystem.js';

export class BlackHoleScene extends BaseScene {
  constructor() {
    super('Gargantua Black Hole');

    this.uTime = uniform(0);
    this.uRs = uniform(1.65);
    this.uLensing = uniform(1.0);
    this.uDiskSpeed = uniform(1.0);
    this.uDiskIntensity = uniform(0.85);
    this.uSteps = uniform(64);

    this.skyMesh = null;
    this.horizonMesh = null;
    this.particles = null;
    this.debrisGroup = null;
    this.debrisItems = [];
  }

  async init(engine) {
    await super.init(engine);
    const scene = engine.scene;

    // 1. Gravitationally Lensed Raymarched Black Hole + Accretion Disk + Starfield
    const skyGeo = new THREE.SphereGeometry(140, 48, 32);
    const skyMat = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false
    });

    skyMat.colorNode = this._buildBlackHoleShader();
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -1;
    scene.add(this.skyMesh);

    // 2. Pitch-black Event Horizon depth occluder for 3D particles & debris
    const horizonGeo = new THREE.SphereGeometry(1.56, 36, 24);
    const horizonMat = new THREE.MeshBasicNodeMaterial({
      color: 0x000000,
      depthWrite: true,
      colorWrite: false // raymarcher already draws pure black shadow; this occludes 3D particles behind it
    });
    this.horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    this.horizonMesh.renderOrder = 0;
    scene.add(this.horizonMesh);

    // 3. 3D Relativistic Particle System (Accretion Motes + Polar Jets)
    this.particles = new ParticleSystem(scene, 1400);
    this.particles.init();
    if (this.particles.mesh) {
      this.particles.mesh.renderOrder = 1;
    }

    // 4. Reflective Metallic Orbital Debris (PBR reflections & lighting)
    this.debrisGroup = new THREE.Group();
    const debrisMat = new THREE.MeshStandardNodeMaterial({
      color: new THREE.Color(0xdbe4f0),
      metalness: 0.96,
      roughness: 0.10
    });

    const configs = [
      { r: 5.5, angle: 0.6, incl: 0.25, speed: 0.50, scale: 0.20 },
      { r: 7.0, angle: 2.8, incl: -0.32, speed: 0.36, scale: 0.16 },
      { r: 8.6, angle: 4.5, incl: 0.20, speed: 0.26, scale: 0.24 }
    ];

    const geo = new THREE.OctahedronGeometry(1, 1);
    for (const c of configs) {
      const mesh = new THREE.Mesh(geo, debrisMat);
      mesh.scale.setScalar(c.scale);
      this.debrisGroup.add(mesh);
      this.debrisItems.push({ mesh, ...c });
    }
    scene.add(this.debrisGroup);
  }

  _buildBlackHoleShader() {
    const uTime = this.uTime;
    const uRs = this.uRs;
    const uLensing = this.uLensing;
    const uDiskSpeed = this.uDiskSpeed;
    const uDiskIntensity = this.uDiskIntensity;
    const uSteps = this.uSteps;

    // Fast 3D hash
    const hash31 = Fn(([p]) => {
      const p3 = fract(p.mul(0.1031));
      const p3b = p3.add(dot(p3, p3.yzx.add(33.33)));
      return fract(p3b.x.add(p3b.y).mul(p3b.z));
    });

    // Fast 2D hash & smooth value noise for swirling plasma
    const hash21 = Fn(([p]) => {
      const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
      const p3b = p3.add(dot(p3, p3.yzx.add(33.33)));
      return fract(p3b.x.add(p3b.y).mul(p3b.z));
    });

    const noise2 = Fn(([x]) => {
      const i = floor(x);
      const f = fract(x);
      const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
      const a = hash21(i);
      const b = hash21(i.add(vec2(1.0, 0.0)));
      const c = hash21(i.add(vec2(0.0, 1.0)));
      const d = hash21(i.add(vec2(1.0, 1.0)));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    });

    const plasmaFbm = Fn(([p]) => {
      const n1 = noise2(p).mul(0.62);
      const n2 = noise2(p.mul(2.35).add(vec2(4.1, 7.3))).mul(0.38);
      return n1.add(n2);
    });

    // Smooth radial pinpoint starfield (no square grid artifacts when lensed)
    const starLayer = Fn(([d, scale, threshold]) => {
      const p = d.mul(scale);
      const cell = floor(p);
      const f = fract(p).sub(0.5);
      const rnd = hash31(cell);
      const dist = length(f);
      const isStar = smoothstep(threshold, threshold.add(0.025), rnd);
      const dotGlow = smoothstep(0.32, 0.02, dist).mul(isStar);
      const tint = mix(vec3(0.72, 0.85, 1.0), vec3(1.0, 0.86, 0.68), fract(rnd.mul(53.7)));
      return tint.mul(dotGlow);
    });

    const sampleStars = Fn(([d]) => {
      const band = exp(abs(d.y.add(d.x.mul(0.26))).mul(-5.2));
      const neb = plasmaFbm(vec2(d.x.mul(3.2), d.z.mul(3.2).add(uTime.mul(0.003))));
      const nebula = vec3(0.028, 0.045, 0.095).mul(band).mul(neb.mul(1.2).add(0.25));
      const warmDust = vec3(0.065, 0.028, 0.015).mul(band).mul(pow(neb, 2.2));

      const s1 = starLayer(d, float(68.0), float(0.955)).mul(1.65);
      const s2 = starLayer(d, float(135.0), float(0.965)).mul(0.95);
      return vec3(0.002, 0.004, 0.009).add(nebula).add(warmDust).add(s1).add(s2);
    });

    return Fn(() => {
      const ro = cameraPosition.toVar();
      const rd = normalize(positionWorld.sub(cameraPosition)).toVar();

      const pos = ro.toVar();
      const dir = rd.toVar();

      const accum = vec3(0.0).toVar();
      const transmittance = float(1.0).toVar();
      const captured = float(0.0).toVar();
      const minR = float(100.0).toVar();

      const rInner = uRs.mul(1.52);
      const rOuter = uRs.mul(6.2);
      const maxSteps = int(uSteps);

      Loop(maxSteps, () => {
        const prevPos = pos.toConst();
        const r = length(pos);
        minR.assign(min(minR, r));

        // Event Horizon capture -> pure black
        If(r.lessThan(uRs.mul(0.985)), () => {
          captured.assign(1.0);
          Break();
        });

        // Escape condition when moving away far from black hole
        If(r.greaterThan(30.0).and(dot(pos, dir).greaterThan(0.0)), () => {
          Break();
        });

        // Adaptive step size
        const stepSize = clamp(r.mul(0.18), 0.08, 1.35);

        // General-relativistic null geodesic bending: a = -1.5 * Rs * h^2 / r^5 * pos
        const hVec = cross(pos, dir);
        const h2 = dot(hVec, hVec);
        const r5 = max(pow(r, 5.0), 0.14);
        const grav = uRs.mul(1.5).mul(uLensing).mul(h2).div(r5);
        dir.assign(normalize(dir.sub(pos.mul(grav.mul(stepSize)))));
        pos.addAssign(dir.mul(stepSize));

        // Exact equatorial plane-crossing interpolation (eliminates all raymarching stripes!)
        If(prevPos.y.mul(pos.y).lessThanEqual(0.0), () => {
          const tHit = abs(prevPos.y).div(max(abs(prevPos.y).add(abs(pos.y)), 0.0001));
          const hitPos = mix(prevPos, pos, tHit);
          const rHit = length(hitPos);

          If(rHit.greaterThan(rInner.mul(0.88)).and(rHit.lessThan(rOuter)), () => {
            const radialNorm = clamp(rHit.sub(rInner).div(rOuter.sub(rInner)), 0.0, 1.0);
            const innerFade = smoothstep(rInner.mul(0.88), rInner.mul(1.22), rHit);
            const outerFade = float(1.0).sub(smoothstep(rOuter.mul(0.55), rOuter, rHit));

            // Keplerian differential shear
            const angle = atan(hitPos.z, hitPos.x);
            const omega = uDiskSpeed.mul(3.1).div(pow(max(rHit, 0.6), 1.35));
            const swirl = angle.add(uTime.mul(omega)).add(float(4.5).div(max(rHit, 0.5)));

            // Smooth swirling plasma filaments
            const pUV = vec2(cos(swirl).mul(rHit).mul(0.62), sin(swirl).mul(rHit).mul(0.62));
            const turb = plasmaFbm(pUV.add(vec2(uTime.mul(0.14), 0.0)));
            const rings = sin(rHit.mul(3.6).sub(uTime.mul(0.9)).add(turb.mul(4.5))).mul(0.5).add(0.5);
            const filament = smoothstep(0.05, 0.95, turb.mul(0.84).add(rings.mul(0.16)));

            // Relativistic Doppler beaming
            const velDir = normalize(vec3(hitPos.z.negate(), 0.0, hitPos.x));
            const dopplerCos = dot(velDir, dir.negate());
            const beta = clamp(sqrt(uRs.div(max(rHit, uRs))).mul(0.52), 0.0, 0.62);
            const gamma = float(1.0).div(sqrt(float(1.0).sub(beta.mul(beta))));
            const doppler = float(1.0).div(gamma.mul(float(1.0).sub(beta.mul(dopplerCos))));
            const beaming = pow(clamp(doppler, 0.38, 1.85), 1.9);

            // Rich unclipped blackbody palette
            const hotColor = vec3(1.12, 0.88, 0.64);
            const midColor = vec3(0.98, 0.44, 0.12);
            const coolColor = vec3(0.45, 0.09, 0.03);
            const dopplerBlue = vec3(0.70, 0.88, 1.28);

            const baseTemp = mix(hotColor, mix(midColor, coolColor, radialNorm), smoothstep(0.0, 0.68, radialNorm));
            const shiftedColor = mix(baseTemp, dopplerBlue, clamp(dopplerCos.mul(0.42), 0.0, 0.5));

            const alpha = clamp(innerFade.mul(outerFade).mul(filament.mul(0.82).add(0.28)), 0.0, 0.96);
            const emission = shiftedColor.mul(beaming).mul(uDiskIntensity).mul(alpha);

            accum.addAssign(emission.mul(transmittance));
            transmittance.mulAssign(float(1.0).sub(alpha.mul(0.88)));
          });
        });
      });

      // Photon Ring occluded naturally by foreground disk transmittance
      const photonDist = abs(minR.sub(uRs.mul(1.06)));
      const photonRing = exp(photonDist.mul(-18.0)).mul(float(1.0).sub(captured)).mul(0.55);
      const ringColor = vec3(1.20, 0.84, 0.45).mul(photonRing).mul(transmittance);

      // Lensed starfield for escaping rays (pure black inside event horizon)
      const bg = sampleStars(dir).mul(float(1.0).sub(captured)).mul(transmittance);

      return vec4(accum.add(ringColor).add(bg), 1.0);
    })();
  }

  update(dt, elapsed) {
    this.uTime.value = elapsed;

    if (this.horizonMesh) {
      const s = this.uRs.value / 1.65;
      this.horizonMesh.scale.setScalar(s);
    }

    if (this.particles && this.engine) {
      this.particles.update(dt, this.engine.camera);
    }

    for (const item of this.debrisItems) {
      const a = item.angle + elapsed * item.speed * this.uDiskSpeed.value;
      const x = Math.cos(a) * item.r;
      const z = Math.sin(a) * item.r;
      const y = Math.sin(a) * item.r * Math.sin(item.incl);
      item.mesh.position.set(x, y, z);
      item.mesh.rotation.x = elapsed * 0.8;
      item.mesh.rotation.y = elapsed * 1.1;
    }
  }

  onQualityChange(cfg) {
    this.uSteps.value = cfg.raymarchSteps;
    this.particles?.setActiveCount(cfg.particleCount);
  }

  getCameraPresets() {
    return [
      { id: 'cinema', label: 'Cinema Orbit', theta: 0.42, phi: 1.36, radius: 13.5, target: [0, 0, 0] },
      { id: 'edge', label: 'Edge-On Lensing', theta: 0.0, phi: 1.54, radius: 11.8, target: [0, 0, 0] },
      { id: 'polar', label: 'Polar Jet', theta: 0.8, phi: 0.42, radius: 15.0, target: [0, 0, 0] },
      { id: 'horizon', label: 'Event Horizon', theta: 0.25, phi: 1.44, radius: 6.4, target: [0, 0, 0] }
    ];
  }

  getControlsSchema() {
    return [
      {
        id: 'mass',
        label: 'Black Hole Mass (Rs)',
        min: 1.1,
        max: 2.3,
        step: 0.05,
        value: this.uRs.value,
        onChange: (v) => {
          this.uRs.value = v;
          this.particles?.setPhysicsParams({ mass: v / 1.65 });
        }
      },
      {
        id: 'lensing',
        label: 'Gravitational Lensing',
        min: 0.0,
        max: 1.8,
        step: 0.05,
        value: this.uLensing.value,
        onChange: (v) => {
          this.uLensing.value = v;
        }
      },
      {
        id: 'speed',
        label: 'Accretion Speed',
        min: 0.0,
        max: 2.5,
        step: 0.05,
        value: this.uDiskSpeed.value,
        onChange: (v) => {
          this.uDiskSpeed.value = v;
          this.particles?.setPhysicsParams({ speed: v });
        }
      },
      {
        id: 'intensity',
        label: 'Plasma Luminosity',
        min: 0.4,
        max: 2.2,
        step: 0.05,
        value: this.uDiskIntensity.value,
        onChange: (v) => {
          this.uDiskIntensity.value = v;
        }
      }
    ];
  }

  dispose() {
    if (this.skyMesh) {
      this.engine.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      this.skyMesh.material.dispose();
    }
    if (this.horizonMesh) {
      this.engine.scene.remove(this.horizonMesh);
      this.horizonMesh.geometry.dispose();
      this.horizonMesh.material.dispose();
    }
    this.particles?.dispose();
    if (this.debrisGroup) {
      this.engine.scene.remove(this.debrisGroup);
    }
  }
}
