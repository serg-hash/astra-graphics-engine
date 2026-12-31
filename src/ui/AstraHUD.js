export class AstraHUD {
  constructor(root, engine) {
    this.root = root;
    this.engine = engine;
    this.hudEl = null;
    this.fpsEl = null;
    this.msEl = null;
    this.backendEl = null;
    this.recBtn = null;
    this.drawerEl = null;
    this.recTimer = null;
  }

  mount(scene) {
    this.hudEl = document.createElement('div');
    this.hudEl.className = 'astra-hud';

    // Top Bar
    const topbar = document.createElement('div');
    topbar.className = 'astra-topbar';

    const brand = document.createElement('div');
    brand.className = 'astra-brand';
    brand.innerHTML = `
      <span class="astra-dot"></span>
      <span class="astra-title">ASTRA ENGINE</span>
      <span class="astra-badge" id="astra-backend">${this.engine.backendName}</span>
    `;

    const metrics = document.createElement('div');
    metrics.className = 'astra-metrics';
    metrics.innerHTML = `
      <span class="astra-fps" id="astra-fps">60 FPS</span>
      <span style="color: var(--astra-muted);" id="astra-ms">16.7ms</span>
      <select class="astra-select" id="astra-quality" aria-label="Quality">
        <option value="auto" selected>Auto 60 FPS</option>
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
        <option value="cinematic">Cinematic</option>
      </select>
      <button class="astra-btn" id="astra-hide-hud" style="padding:4px 9px;font-size:10px;">Hide HUD</button>
    `;

    topbar.append(brand, metrics);

    // Bottom Wrap (Drawer + Dock)
    const bottomWrap = document.createElement('div');
    bottomWrap.className = 'astra-bottom-wrap';

    this.drawerEl = document.createElement('div');
    this.drawerEl.className = 'astra-drawer';
    this._buildControlsDrawer(scene);

    const dock = document.createElement('div');
    dock.className = 'astra-bottom-dock';

    const presets = scene.getCameraPresets();
    presets.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.className = `astra-btn ${idx === 0 ? 'active' : ''}`;
      btn.textContent = p.label;
      btn.onclick = () => {
        dock.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.engine.controls.setPreset(p);
      };
      btn.classList.add('preset-btn');
      dock.appendChild(btn);
    });

    const tuneBtn = document.createElement('button');
    tuneBtn.className = 'astra-btn';
    tuneBtn.textContent = 'Physics';
    tuneBtn.onclick = () => {
      this.drawerEl.classList.toggle('open');
      tuneBtn.classList.toggle('active');
    };
    dock.appendChild(tuneBtn);

    const pauseBtn = document.createElement('button');
    pauseBtn.className = 'astra-btn';
    pauseBtn.textContent = 'Pause';
    pauseBtn.onclick = () => {
      this.engine.isPaused = !this.engine.isPaused;
      pauseBtn.textContent = this.engine.isPaused ? 'Play' : 'Pause';
      pauseBtn.classList.toggle('active', this.engine.isPaused);
    };
    dock.appendChild(pauseBtn);

    this.recBtn = document.createElement('button');
    this.recBtn.className = 'astra-btn rec';
    this.recBtn.textContent = 'REC Video';
    this.recBtn.onclick = () => this._toggleRecord();
    dock.appendChild(this.recBtn);

    bottomWrap.append(this.drawerEl, dock);

    const showFab = document.createElement('button');
    showFab.className = 'astra-cinema-fab';
    showFab.textContent = 'Show HUD';
    showFab.onclick = () => this.hudEl.classList.remove('cinema-hidden');

    this.hudEl.append(topbar, bottomWrap, showFab);
    this.root.appendChild(this.hudEl);

    const hideBtn = this.hudEl.querySelector('#astra-hide-hud');
    hideBtn.onclick = () => this.hudEl.classList.add('cinema-hidden');

    this.fpsEl = this.hudEl.querySelector('#astra-fps');
    this.msEl = this.hudEl.querySelector('#astra-ms');
    this.backendEl = this.hudEl.querySelector('#astra-backend');

    const qualitySel = this.hudEl.querySelector('#astra-quality');
    qualitySel.value = this.engine.quality.mode;
    qualitySel.onchange = (e) => this.engine.quality.setMode(e.target.value);

    this.engine.onStats((s) => {
      this.fpsEl.textContent = `${s.fps} FPS`;
      this.fpsEl.classList.toggle('warn', s.fps < 50);
      this.msEl.textContent = `${s.frameMs.toFixed(1)}ms`;
      this.backendEl.textContent = s.backend;
    });
  }

  _buildControlsDrawer(scene) {
    const schema = scene.getControlsSchema();
    this.drawerEl.innerHTML = '';
    for (const item of schema) {
      const row = document.createElement('div');
      row.className = 'astra-slider-row';

      const head = document.createElement('div');
      head.className = 'astra-slider-head';
      const valSpan = document.createElement('span');
      valSpan.textContent = Number(item.value).toFixed(2);
      head.innerHTML = `<span>${item.label}</span>`;
      head.appendChild(valSpan);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = item.min;
      input.max = item.max;
      input.step = item.step;
      input.value = item.value;
      input.oninput = (e) => {
        const v = parseFloat(e.target.value);
        valSpan.textContent = v.toFixed(2);
        item.onChange(v);
      };

      row.append(head, input);
      this.drawerEl.appendChild(row);
    }
  }

  async _toggleRecord() {
    const exporter = this.engine.videoExporter;
    if (!exporter.isSupported) {
      alert('Video recording is not supported in this browser.');
      return;
    }

    if (!exporter.isRecording) {
      exporter.start(60);
      this.recBtn.classList.add('recording');
      this.recBtn.textContent = 'Stop 0s';
      this.recTimer = setInterval(() => {
        this.recBtn.textContent = `Stop ${Math.floor(exporter.elapsedSeconds)}s`;
      }, 250);
    } else {
      clearInterval(this.recTimer);
      this.recBtn.classList.remove('recording');
      this.recBtn.textContent = 'Saving...';
      await exporter.stop('astra-blackhole');
      this.recBtn.textContent = 'REC Video';
    }
  }
}
