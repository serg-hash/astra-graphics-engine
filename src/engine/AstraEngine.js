import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { QualityManager } from './QualityManager.js';
import { TouchController } from './TouchController.js';
import { LightingSystem } from './LightingSystem.js';
import { VideoExporter } from './VideoExporter.js';

export class AstraEngine {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
    this.renderer = null;
    this.renderPipeline = null;
    this.bloomNode = null;

    this.quality = new QualityManager(options.quality || 'auto');
    this.lighting = new LightingSystem(this.scene);
    this.controls = null;
    this.videoExporter = null;

    this.activeScene = null;
    this.backendName = 'Initializing...';
    this.isPaused = false;

    this._rafId = null;
    this._lastTime = 0;
    this._elapsed = 0;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this.currentFPS = 60;
    this.currentFrameMs = 16.67;

    this._statsCallbacks = new Set();
    this._onResize = this.resize.bind(this);
  }

  async init() {
    // WebGPURenderer automatically uses WebGPU when navigator.gpu is available,
    // and falls back seamlessly to WebGL 2 otherwise.
    this.renderer = new THREE.WebGPURenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });

    await this.renderer.init();

    const isWebGPU = Boolean(this.renderer.backend?.isWebGPUBackend);
    this.backendName = isWebGPU ? 'WebGPU' : 'WebGL 2';

    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.container.appendChild(this.renderer.domElement);

    // Post-processing pipeline (works on both WebGPU & WebGL 2 via TSL)
    const cfg = this.quality.config;
    this.renderPipeline = new THREE.RenderPipeline(this.renderer);
    const scenePass = pass(this.scene, this.camera);
    const scenePassColor = scenePass.getTextureNode('output');
    this.bloomNode = bloom(scenePassColor, cfg.bloomStrength, cfg.bloomRadius, cfg.bloomThreshold);
    this.renderPipeline.outputNode = scenePassColor.add(this.bloomNode);

    this.lighting.init();
    this.controls = new TouchController(this.camera, this.renderer.domElement, {
      theta: 0.42,
      phi: 1.36,
      radius: 13.5,
      minRadius: 4.0,
      maxRadius: 36.0
    });
    this.videoExporter = new VideoExporter(this.renderer.domElement);

    this.quality.onChange((newCfg) => this._applyQuality(newCfg));
    window.addEventListener('resize', this._onResize);
    this.resize();
    this._applyQuality(cfg);

    return this;
  }

  _applyQuality(cfg) {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(cfg.effectivePixelRatio);
    if (this.bloomNode) {
      this.bloomNode.strength.value = cfg.bloomStrength;
      this.bloomNode.radius.value = cfg.bloomRadius;
      this.bloomNode.threshold.value = cfg.bloomThreshold;
    }
    this.activeScene?.onQualityChange(cfg);
  }

  async setScene(sceneInstance) {
    if (this.activeScene) {
      this.activeScene.dispose();
    }
    this.activeScene = sceneInstance;
    await this.activeScene.init(this);
    this.activeScene.onQualityChange(this.quality.config);
  }

  resize() {
    if (!this.renderer || !this.container) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  onStats(fn) {
    this._statsCallbacks.add(fn);
    return () => this._statsCallbacks.delete(fn);
  }

  start() {
    if (this._rafId !== null) return;
    this._lastTime = performance.now();

    const loop = (now) => {
      this._rafId = requestAnimationFrame(loop);

      const rawMs = now - this._lastTime;
      this._lastTime = now;
      const dt = Math.min(rawMs / 1000, 0.05);

      if (!this.isPaused) {
        this._elapsed += dt;
        this.lighting.update(this._elapsed);
        this.activeScene?.update(dt, this._elapsed);
      }

      this.controls?.update(dt);

      if (this.quality.config.enablePost && this.renderPipeline) {
        this.renderPipeline.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      this.quality.recordFrameTime(rawMs);

      this._fpsFrames++;
      this._fpsAccum += rawMs;
      if (this._fpsAccum >= 400) {
        this.currentFPS = Math.round((this._fpsFrames * 1000) / this._fpsAccum);
        this.currentFrameMs = this._fpsAccum / this._fpsFrames;
        this._fpsFrames = 0;
        this._fpsAccum = 0;
        const stats = {
          fps: this.currentFPS,
          frameMs: this.currentFrameMs,
          backend: this.backendName,
          quality: this.quality.config
        };
        for (const fn of this._statsCallbacks) fn(stats);
      }
    };

    this._rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    this.activeScene?.dispose();
    this.controls?.dispose();
    this.lighting.dispose();
    this.renderer?.dispose();
  }
}
