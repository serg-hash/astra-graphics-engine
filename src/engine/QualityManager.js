export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: 'Low (Battery)',
    pixelRatioMax: 0.8,
    raymarchSteps: 36,
    particleCount: 250,
    bloomStrength: 0.25,
    bloomRadius: 0.3,
    bloomThreshold: 0.95,
    enablePost: true
  },
  medium: {
    id: 'medium',
    label: 'Medium (60 FPS)',
    pixelRatioMax: 1.15,
    raymarchSteps: 48,
    particleCount: 500,
    bloomStrength: 0.32,
    bloomRadius: 0.36,
    bloomThreshold: 0.9,
    enablePost: true
  },
  high: {
    id: 'high',
    label: 'High',
    pixelRatioMax: 1.5,
    raymarchSteps: 64,
    particleCount: 800,
    bloomStrength: 0.38,
    bloomRadius: 0.4,
    bloomThreshold: 0.85,
    enablePost: true
  },
  cinematic: {
    id: 'cinematic',
    label: 'Cinematic',
    pixelRatioMax: 2.0,
    raymarchSteps: 84,
    particleCount: 1200,
    bloomStrength: 0.42,
    bloomRadius: 0.44,
    bloomThreshold: 0.82,
    enablePost: true
  }
};

export class QualityManager {
  constructor(initialMode = 'auto') {
    this.mode = initialMode;
    this.targetFPS = 60;
    this.dynamicScale = 1.0;
    this.avgFrameMs = 16.67;
    this.cooldownFrames = 0;
    this.listeners = new Set();

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    this.activeTier = initialMode === 'auto' ? (isMobile ? 'medium' : 'high') : initialMode;
  }

  get config() {
    const base = QUALITY_PRESETS[this.activeTier] || QUALITY_PRESETS.high;
    const dpr = Math.min(window.devicePixelRatio || 1, base.pixelRatioMax);
    const effectivePixelRatio = Math.max(0.55, Math.min(2.0, dpr * (this.mode === 'auto' ? this.dynamicScale : 1.0)));
    return {
      ...base,
      mode: this.mode,
      effectivePixelRatio
    };
  }

  setMode(mode) {
    if (mode !== 'auto' && !QUALITY_PRESETS[mode]) return;
    this.mode = mode;
    if (mode === 'auto') {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      this.activeTier = isMobile ? 'medium' : 'high';
      this.dynamicScale = 1.0;
    } else {
      this.activeTier = mode;
      this.dynamicScale = 1.0;
    }
    this.emit();
  }

  recordFrameTime(ms) {
    this.avgFrameMs = this.avgFrameMs * 0.9 + ms * 0.1;
    if (this.mode !== 'auto') return false;

    if (this.cooldownFrames > 0) {
      this.cooldownFrames--;
      return false;
    }

    let changed = false;
    if (this.avgFrameMs > 19.0 && this.dynamicScale > 0.6) {
      this.dynamicScale = Math.max(0.58, this.dynamicScale - 0.1);
      this.cooldownFrames = 20;
      changed = true;
    } else if (this.avgFrameMs < 13.0 && this.dynamicScale < 1.0) {
      this.dynamicScale = Math.min(1.0, this.dynamicScale + 0.05);
      this.cooldownFrames = 40;
      changed = true;
    }

    if (changed) this.emit();
    return changed;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const cfg = this.config;
    for (const fn of this.listeners) fn(cfg);
  }
}
