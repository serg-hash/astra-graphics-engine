export class BaseScene {
  constructor(name = 'Untitled Scene') {
    this.name = name;
    this.engine = null;
  }

  /**
   * Called when the scene is mounted into AstraEngine.
   * @param {import('./AstraEngine.js').AstraEngine} engine
   */
  async init(engine) {
    this.engine = engine;
  }

  /**
   * Per-frame update.
   * @param {number} dt - clamped delta seconds
   * @param {number} elapsed - total elapsed seconds
   */
  update(dt, elapsed) {}

  /**
   * Called whenever quality preset or dynamic resolution changes.
   */
  onQualityChange(qualityConfig) {}

  /**
   * Optional camera presets for the HUD.
   */
  getCameraPresets() {
    return [];
  }

  /**
   * Optional interactive parameters for the HUD drawer.
   */
  getControlsSchema() {
    return [];
  }

  dispose() {}
}
