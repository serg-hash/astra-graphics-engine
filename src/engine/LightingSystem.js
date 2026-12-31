import * as THREE from 'three/webgpu';

export class LightingSystem {
  constructor(scene) {
    this.scene = scene;
    this.lights = [];
    this.envTexture = null;
  }

  init() {
    this.envTexture = this._createSpaceEnvTexture(256, 128);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 1.25;

    // Subtle cosmic fill
    const hemi = new THREE.HemisphereLight(0x4b74ff, 0x241008, 0.55);
    this.scene.add(hemi);
    this.lights.push(hemi);

    // Primary warm accretion core light
    const coreLight = new THREE.PointLight(0xff9a44, 28, 60, 1.5);
    coreLight.position.set(1.8, 0.4, 1.2);
    this.scene.add(coreLight);
    this.lights.push(coreLight);

    // Doppler-shifted approaching plasma rim light (cool cyan-white)
    const dopplerLight = new THREE.PointLight(0x9bd4ff, 22, 55, 1.5);
    dopplerLight.position.set(-2.6, 0.6, 1.8);
    this.scene.add(dopplerLight);
    this.lights.push(dopplerLight);

    // Backlight for metallic silhouettes
    const rimLight = new THREE.DirectionalLight(0x7aa2ff, 1.2);
    rimLight.position.set(-8, 6, -10);
    this.scene.add(rimLight);
    this.lights.push(rimLight);

    this.coreLight = coreLight;
    this.dopplerLight = dopplerLight;
  }

  _createSpaceEnvTexture(width, height) {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const v = y / (height - 1);
      const theta = (v - 0.5) * Math.PI; // -pi/2 to pi/2
      const eq = Math.exp(-Math.pow(theta * 5.2, 2)); // equatorial accretion glow
      for (let x = 0; x < width; x++) {
        const u = x / (width - 1);
        const phi = u * Math.PI * 2;
        const doppler = 0.5 + 0.5 * Math.sin(phi);

        // Warm amber on one side, cool cyan-blue on approaching side
        const r = Math.min(255, Math.floor(8 + eq * (215 * (1 - doppler * 0.45) + 90 * doppler) + 20 * Math.pow(Math.max(0, Math.cos(phi * 3)), 6)));
        const g = Math.min(255, Math.floor(12 + eq * (125 + 85 * doppler) + 18 * Math.pow(Math.max(0, Math.sin(phi * 2 + 1)), 6)));
        const b = Math.min(255, Math.floor(24 + eq * (60 + 180 * doppler) + 38 * Math.pow(Math.max(0, Math.cos(theta * 2)), 3)));

        const idx = (y * width + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  update(elapsed) {
    if (this.coreLight) {
      this.coreLight.intensity = 28 + Math.sin(elapsed * 3.1) * 2.5 + Math.cos(elapsed * 5.7) * 1.4;
    }
    if (this.dopplerLight) {
      this.dopplerLight.intensity = 22 + Math.cos(elapsed * 2.7) * 2.0;
    }
  }

  dispose() {
    for (const l of this.lights) this.scene.remove(l);
    this.lights = [];
    this.envTexture?.dispose();
  }
}
