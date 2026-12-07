/**
 * js/visualizer.js
 * ---------------------------------------------------------------------------
 * Pure HTML5 Canvas interactive STEM simulations for VGU STEM Studio:
 *   1. Physics 1: Projectile & Vector Lab (2D trajectory, live vx, vy, v vectors)
 *   2. Linear Algebra: 2D Matrix Transformation Lab (draggable i-hat/j-hat, det, eigenvectors)
 *   3. Calculus 1: Derivative & Riemann Sum Lab (custom f(x), tangent line, Riemann rectangles)
 */

export class VisualizerController {
  constructor({ canvas, titleEl, subtitleEl, actionsEl, telemetryEl, controlsEl }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.titleEl = titleEl;
    this.subtitleEl = subtitleEl;
    this.actionsEl = actionsEl;
    this.telemetryEl = telemetryEl;
    this.controlsEl = controlsEl;

    this.activeSubject = null;
    this.rafId = null;
    this.lastFrameTime = 0;

    // Simulation States
    this.physics = {
      v0: 28,
      angleDeg: 48,
      g: 9.81,
      t: 0,
      playing: true,
    };

    this.linalg = {
      a: 1.5,
      b: 0.6,
      c: 0.2,
      d: 1.2,
      showEigen: true,
      dragging: null, // 'i' | 'j' | null
    };

    this.calculus = {
      expr: '0.25*x^2 - 0.5*x + 0.5',
      fn: null,
      error: '',
      x0: 1.5,
      a: -2,
      b: 3,
      n: 10,
      method: 'midpoint', // 'left' | 'right' | 'midpoint'
    };
    this.compileCalcExpr(this.calculus.expr);

    // Bind canvas pointer events (used by Linear Algebra drag-and-drop)
    this.bindCanvasPointerEvents();

    // Responsive HiDPI ResizeObserver
    this.resizeObserver = new ResizeObserver(() => {
      if (this.activeSubject) {
        this.resizeCanvas();
        this.drawCurrent();
      }
    });
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  mount(subjectId) {
    this.pause();
    this.activeSubject = subjectId;
    this.resizeCanvas();

    if (subjectId === 'physics') {
      this.setupPhysicsUI();
      this.physics.playing = true;
      this.startLoop();
    } else if (subjectId === 'linalg') {
      this.setupLinalgUI();
      this.drawCurrent();
    } else if (subjectId === 'calculus') {
      this.setupCalculusUI();
      this.drawCurrent();
    }
  }

  pause() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resizeCanvas() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = rect.width;
    this.height = rect.height;
  }

  startLoop() {
    this.pause();
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
      this.lastFrameTime = now;

      if (this.activeSubject === 'physics' && this.physics.playing) {
        const tFlight = this.getPhysicsFlightTime();
        this.physics.t += dt;
        if (this.physics.t > tFlight) {
          this.physics.t = 0; // Seamless loop
        }
        const tSlider = document.getElementById('phy-time-slider');
        const tVal = document.getElementById('phy-time-val');
        if (tSlider) tSlider.value = String(this.physics.t.toFixed(2));
        if (tVal) tVal.textContent = `${this.physics.t.toFixed(2)} s`;
      }

      this.drawCurrent();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  drawCurrent() {
    if (!this.width || !this.height) return;
    if (this.activeSubject === 'physics') this.drawPhysics();
    else if (this.activeSubject === 'linalg') this.drawLinalg();
    else if (this.activeSubject === 'calculus') this.drawCalculus();
  }

  /* =========================================================================
     1. PHYSICS 1 — PROJECTILE & VECTOR LAB
     ========================================================================= */

  getPhysicsFlightTime() {
    const rad = (this.physics.angleDeg * Math.PI) / 180;
    return (2 * this.physics.v0 * Math.sin(rad)) / this.physics.g;
  }

  setupPhysicsUI() {
    this.titleEl.textContent = 'Projectile & Vector Lab';
    this.subtitleEl.textContent =
      'Real-time 2D kinematics with live velocity decomposition (vx, vy, and resultant v).';

    this.actionsEl.innerHTML = `
      <button id="phy-btn-toggle" class="btn btn-primary">Pause</button>
      <button id="phy-btn-reset" class="btn btn-secondary">Reset</button>
    `;

    const tFlight = this.getPhysicsFlightTime();
    this.controlsEl.innerHTML = `
      <div class="control-group">
        <div class="control-label-row">
          <span>Initial Velocity (v₀)</span>
          <span id="phy-v0-val" class="control-val">${this.physics.v0} m/s</span>
        </div>
        <input id="phy-v0-slider" type="range" min="8" max="60" step="1" value="${this.physics.v0}" />
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <span>Launch Angle (θ)</span>
          <span id="phy-ang-val" class="control-val">${this.physics.angleDeg}°</span>
        </div>
        <input id="phy-ang-slider" type="range" min="5" max="85" step="1" value="${this.physics.angleDeg}" />
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <span>Gravity (g)</span>
          <span id="phy-g-val" class="control-val">${this.physics.g.toFixed(2)} m/s²</span>
        </div>
        <input id="phy-g-slider" type="range" min="1.6" max="24.8" step="0.1" value="${this.physics.g}" />
        <div class="preset-grid">
          <button class="preset-btn" data-g="9.81">Earth (9.81)</button>
          <button class="preset-btn" data-g="1.62">Moon (1.62)</button>
          <button class="preset-btn" data-g="3.71">Mars (3.71)</button>
          <button class="preset-btn" data-g="24.79">Jupiter (24.8)</button>
        </div>
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <span>Time Scrubber (t)</span>
          <span id="phy-time-val" class="control-val">${this.physics.t.toFixed(2)} s</span>
        </div>
        <input id="phy-time-slider" type="range" min="0" max="${tFlight.toFixed(2)}" step="0.01" value="${this.physics.t.toFixed(2)}" />
      </div>

      <div class="lab-note">
        <strong>Vector Legend:</strong><br/>
        • <span style="color:#38bdf8">Cyan</span> = Total velocity <strong>v</strong> (tangent to path)<br/>
        • <span style="color:#34d399">Emerald</span> = Constant horizontal <strong>vₓ</strong><br/>
        • <span style="color:#fbbf24">Amber</span> = Vertical <strong>vᵧ</strong> (zero at apex)
      </div>
    `;

    const syncFlightSliderMax = () => {
      const maxT = this.getPhysicsFlightTime();
      const s = document.getElementById('phy-time-slider');
      if (s) {
        s.max = maxT.toFixed(2);
        if (this.physics.t > maxT) this.physics.t = 0;
        s.value = this.physics.t.toFixed(2);
      }
    };

    document.getElementById('phy-v0-slider').addEventListener('input', (e) => {
      this.physics.v0 = parseFloat(e.target.value);
      document.getElementById('phy-v0-val').textContent = `${this.physics.v0} m/s`;
      syncFlightSliderMax();
    });

    document.getElementById('phy-ang-slider').addEventListener('input', (e) => {
      this.physics.angleDeg = parseFloat(e.target.value);
      document.getElementById('phy-ang-val').textContent = `${this.physics.angleDeg}°`;
      syncFlightSliderMax();
    });

    document.getElementById('phy-g-slider').addEventListener('input', (e) => {
      this.physics.g = parseFloat(e.target.value);
      document.getElementById('phy-g-val').textContent = `${this.physics.g.toFixed(2)} m/s²`;
      syncFlightSliderMax();
    });

    this.controlsEl.querySelectorAll('[data-g]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.physics.g = parseFloat(btn.dataset.g);
        document.getElementById('phy-g-slider').value = String(this.physics.g);
        document.getElementById('phy-g-val').textContent = `${this.physics.g.toFixed(2)} m/s²`;
        syncFlightSliderMax();
      });
    });

    document.getElementById('phy-time-slider').addEventListener('input', (e) => {
      this.physics.playing = false;
      this.physics.t = parseFloat(e.target.value);
      document.getElementById('phy-time-val').textContent = `${this.physics.t.toFixed(2)} s`;
      document.getElementById('phy-btn-toggle').textContent = 'Play';
      this.drawPhysics();
    });

    document.getElementById('phy-btn-toggle').addEventListener('click', (e) => {
      this.physics.playing = !this.physics.playing;
      e.target.textContent = this.physics.playing ? 'Pause' : 'Play';
    });

    document.getElementById('phy-btn-reset').addEventListener('click', () => {
      this.physics.t = 0;
      this.physics.playing = true;
      document.getElementById('phy-btn-toggle').textContent = 'Pause';
    });
  }

  drawPhysics() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const { v0, angleDeg, g, t } = this.physics;
    const rad = (angleDeg * Math.PI) / 180;

    const vx0 = v0 * Math.cos(rad);
    const vy0 = v0 * Math.sin(rad);
    const tFlight = (2 * vy0) / g;
    const range = vx0 * tFlight;
    const hMax = (vy0 * vy0) / (2 * g);

    // Clear background
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // World bounds with padding
    const padL = 52;
    const padR = 28;
    const padT = 32;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxX = Math.max(range * 1.15, 20);
    const maxY = Math.max(hMax * 1.35, 10);

    // Keep uniform aspect ratio so vectors & angles look geometrically true
    const scale = Math.min(plotW / maxX, plotH / maxY);
    const toPxX = (x) => padL + x * scale;
    const toPxY = (y) => H - padB - y * scale;

    // Grid lines
    const gridStep = this.niceStep(Math.max(maxX, maxY) / 6);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.fillStyle = '#64748b';

    for (let gx = 0; gx * scale <= plotW + 1; gx += gridStep) {
      const px = toPxX(gx);
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, H - padB);
      ctx.stroke();
      ctx.fillText(`${Math.round(gx)}m`, px - 8, H - padB + 16);
    }

    for (let gy = 0; gy * scale <= plotH + 1; gy += gridStep) {
      const py = toPxY(gy);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(W - padR, py);
      ctx.stroke();
      ctx.fillText(`${Math.round(gy)}m`, 8, py + 4);
    }

    // Ground line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, toPxY(0));
    ctx.lineTo(W - padR, toPxY(0));
    ctx.stroke();

    // Full theoretical parabola (dashed)
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const samples = 90;
    for (let i = 0; i <= samples; i++) {
      const ti = (i / samples) * tFlight;
      const xi = vx0 * ti;
      const yi = Math.max(0, vy0 * ti - 0.5 * g * ti * ti);
      if (i === 0) ctx.moveTo(toPxX(xi), toPxY(yi));
      else ctx.lineTo(toPxX(xi), toPxY(yi));
    }
    ctx.stroke();
    ctx.restore();

    // Traversed trajectory (solid glow)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const curSamples = 60;
    for (let i = 0; i <= curSamples; i++) {
      const ti = (i / curSamples) * t;
      const xi = vx0 * ti;
      const yi = Math.max(0, vy0 * ti - 0.5 * g * ti * ti);
      if (i === 0) ctx.moveTo(toPxX(xi), toPxY(yi));
      else ctx.lineTo(toPxX(xi), toPxY(yi));
    }
    ctx.stroke();

    // Apex marker
    const apexX = range / 2;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.beginPath();
    ctx.arc(toPxX(apexX), toPxY(hMax), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(`Hmax=${hMax.toFixed(1)}m`, toPxX(apexX) - 34, toPxY(hMax) - 10);

    // Current particle state
    const curX = vx0 * t;
    const curY = Math.max(0, vy0 * t - 0.5 * g * t * t);
    const curVx = vx0;
    const curVy = vy0 - g * t;
    const curSpeed = Math.hypot(curVx, curVy);

    const px = toPxX(curX);
    const py = toPxY(curY);

    // Draw velocity vectors (scaled cleanly in pixels)
    const vecScale = Math.min(72 / Math.max(v0, 10), 2.8);
    // vx (emerald)
    this.drawArrow(ctx, px, py, px + curVx * vecScale, py, '#34d399', 2.2, 'vx');
    // vy (amber)
    this.drawArrow(ctx, px, py, px, py - curVy * vecScale, '#fbbf24', 2.2, 'vy');
    // total v (cyan)
    this.drawArrow(ctx, px, py, px + curVx * vecScale, py - curVy * vecScale, '#38bdf8', 2.8, 'v');

    // Particle dot
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Update Telemetry
    this.telemetryEl.innerHTML = `
      <div class="telemetry-card">
        <span class="telemetry-label">Position (x, y)</span>
        <span class="telemetry-value">(${curX.toFixed(1)}, ${curY.toFixed(1)}) m</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Velocity (vx, vy)</span>
        <span class="telemetry-value">(${curVx.toFixed(1)}, ${curVy.toFixed(1)}) m/s</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Speed |v|</span>
        <span class="telemetry-value">${curSpeed.toFixed(2)} m/s</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Range / Flight T</span>
        <span class="telemetry-value">${range.toFixed(1)}m / ${tFlight.toFixed(2)}s</span>
      </div>
    `;
  }

  /* =========================================================================
     2. LINEAR ALGEBRA — 2D MATRIX TRANSFORMATION LAB
     ========================================================================= */

  setupLinalgUI() {
    this.titleEl.textContent = '2D Matrix Transformation Lab';
    this.subtitleEl.textContent =
      'Drag basis vectors î (cyan) and ĵ (rose) directly on the grid, or edit the 2×2 matrix entries.';

    this.actionsEl.innerHTML = `
      <button id="la-btn-eigen" class="btn ${this.linalg.showEigen ? 'btn-primary' : 'btn-secondary'}">
        Eigenvectors: ${this.linalg.showEigen ? 'ON' : 'OFF'}
      </button>
      <button id="la-btn-identity" class="btn btn-secondary">Reset Identity</button>
    `;

    this.controlsEl.innerHTML = `
      <div class="control-group">
        <span class="section-label" style="margin-bottom:4px">Transformation Matrix A = [ î'  ĵ' ]</span>
        <div class="matrix-input-box">
          <div class="matrix-cell">
            <label for="la-a">a₁₁ (î'ₓ)</label>
            <input id="la-a" class="input-number" type="number" step="0.1" value="${this.linalg.a}" />
          </div>
          <div class="matrix-cell">
            <label for="la-b">a₁₂ (ĵ'ₓ)</label>
            <input id="la-b" class="input-number" type="number" step="0.1" value="${this.linalg.b}" />
          </div>
          <div class="matrix-cell">
            <label for="la-c">a₂₁ (î'ᵧ)</label>
            <input id="la-c" class="input-number" type="number" step="0.1" value="${this.linalg.c}" />
          </div>
          <div class="matrix-cell">
            <label for="la-d">a₂₂ (ĵ'ᵧ)</label>
            <input id="la-d" class="input-number" type="number" step="0.1" value="${this.linalg.d}" />
          </div>
        </div>
      </div>

      <div class="control-group">
        <span class="section-label" style="margin-bottom:4px">Quick Matrix Presets</span>
        <div class="preset-grid">
          <button class="preset-btn" data-mat="1,0.8,0,1">Horizontal Shear</button>
          <button class="preset-btn" data-mat="0.71,-0.71,0.71,0.71">Rotate 45°</button>
          <button class="preset-btn" data-mat="2,0,0,0.5">Anisotropic Scale</button>
          <button class="preset-btn" data-mat="2,1,1,2">Symmetric (Real λ)</button>
          <button class="preset-btn" data-mat="1,0,0,-1">Reflect X-axis</button>
          <button class="preset-btn" data-mat="1.5,1.5,1,1">Singular (det=0)</button>
        </div>
      </div>

      <div class="lab-note">
        <strong>Interactive Tip:</strong> Click &amp; drag the glowing tips of
        <span style="color:#38bdf8">î'</span> or <span style="color:#f472b6">ĵ'</span> on the canvas.
        Gold dashed lines indicate real <strong>eigenvector spans</strong> where A·v = λv.
      </div>
    `;

    ['a', 'b', 'c', 'd'].forEach((key) => {
      document.getElementById(`la-${key}`).addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (!Number.isNaN(val)) {
          this.linalg[key] = val;
          this.drawLinalg();
        }
      });
    });

    this.controlsEl.querySelectorAll('[data-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [a, b, c, d] = btn.dataset.mat.split(',').map(Number);
        Object.assign(this.linalg, { a, b, c, d });
        this.syncLinalgInputs();
        this.drawLinalg();
      });
    });

    document.getElementById('la-btn-eigen').addEventListener('click', (e) => {
      this.linalg.showEigen = !this.linalg.showEigen;
      e.target.textContent = `Eigenvectors: ${this.linalg.showEigen ? 'ON' : 'OFF'}`;
      e.target.className = `btn ${this.linalg.showEigen ? 'btn-primary' : 'btn-secondary'}`;
      this.drawLinalg();
    });

    document.getElementById('la-btn-identity').addEventListener('click', () => {
      Object.assign(this.linalg, { a: 1, b: 0, c: 0, d: 1 });
      this.syncLinalgInputs();
      this.drawLinalg();
    });
  }

  syncLinalgInputs() {
    ['a', 'b', 'c', 'd'].forEach((k) => {
      const el = document.getElementById(`la-${k}`);
      if (el) el.value = Number(this.linalg[k].toFixed(2));
    });
  }

  getLinalgMetrics() {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const unit = Math.min(this.width, this.height) / 9;
    return {
      cx,
      cy,
      unit,
      toPx: (x, y) => [cx + x * unit, cy - y * unit],
      toWorld: (px, py) => [(px - cx) / unit, (cy - py) / unit],
    };
  }

  computeEigen2x2(a, b, c, d) {
    const trace = a + d;
    const det = a * d - b * c;
    const disc = trace * trace - 4 * det;

    if (disc < -1e-7) {
      const real = trace / 2;
      const imag = Math.sqrt(-disc) / 2;
      return { isReal: false, real, imag, vectors: [] };
    }

    const sqrtD = Math.sqrt(Math.max(0, disc));
    const l1 = (trace + sqrtD) / 2;
    const l2 = (trace - sqrtD) / 2;

    const getVec = (lambda) => {
      // Solve (A - lambda*I)v = 0
      const r1x = a - lambda;
      const r1y = b;
      const r2x = c;
      const r2y = d - lambda;

      let vx, vy;
      if (Math.hypot(r1x, r1y) >= Math.hypot(r2x, r2y) && Math.hypot(r1x, r1y) > 1e-6) {
        vx = -r1y;
        vy = r1x;
      } else if (Math.hypot(r2x, r2y) > 1e-6) {
        vx = -r2y;
        vy = r2x;
      } else {
        // Scalar multiple of identity: every vector is an eigenvector
        return null;
      }
      const norm = Math.hypot(vx, vy);
      return norm > 1e-8 ? [vx / norm, vy / norm] : null;
    };

    const vectors = [];
    const v1 = getVec(l1);
    if (v1) vectors.push({ lambda: l1, vec: v1 });
    if (Math.abs(l1 - l2) > 1e-5) {
      const v2 = getVec(l2);
      if (v2) vectors.push({ lambda: l2, vec: v2 });
    }

    return { isReal: true, l1, l2, vectors };
  }

  drawLinalg() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const { a, b, c, d, showEigen } = this.linalg;
    const { cx, cy, toPx } = this.getLinalgMetrics();

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // 1. Original faint background grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i++) {
      const [x1, y1] = toPx(i, -8);
      const [x2, y2] = toPx(i, 8);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const [hx1, hy1] = toPx(-8, i);
      const [hx2, hy2] = toPx(8, i);
      ctx.beginPath();
      ctx.moveTo(hx1, hy1);
      ctx.lineTo(hx2, hy2);
      ctx.stroke();
    }

    // 2. Transformed Grid Lines
    const transform = (x, y) => [a * x + b * y, c * x + d * y];
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.22)';
    ctx.lineWidth = 1.2;
    for (let i = -6; i <= 6; i++) {
      const [tx1, ty1] = toPx(...transform(i, -6));
      const [tx2, ty2] = toPx(...transform(i, 6));
      ctx.beginPath();
      ctx.moveTo(tx1, ty1);
      ctx.lineTo(tx2, ty2);
      ctx.stroke();

      const [thx1, thy1] = toPx(...transform(-6, i));
      const [thx2, thy2] = toPx(...transform(6, i));
      ctx.beginPath();
      ctx.moveTo(thx1, thy1);
      ctx.lineTo(thx2, thy2);
      ctx.stroke();
    }

    // Main Axes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(W, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, H);
    ctx.stroke();

    // 3. Transformed Unit Square Parallelogram (shows |det(A)| area)
    const det = a * d - b * c;
    const [p0x, p0y] = toPx(0, 0);
    const [pix, piy] = toPx(a, c);
    const [pijx, pijy] = toPx(a + b, c + d);
    const [pjx, pjy] = toPx(b, d);

    ctx.fillStyle =
      Math.abs(det) < 1e-4
        ? 'rgba(251, 191, 36, 0.25)'
        : det > 0
        ? 'rgba(167, 139, 250, 0.22)'
        : 'rgba(248, 113, 113, 0.22)';
    ctx.strokeStyle = det >= 0 ? 'rgba(167, 139, 250, 0.7)' : 'rgba(248, 113, 113, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(pix, piy);
    ctx.lineTo(pijx, pijy);
    ctx.lineTo(pjx, pjy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Real Eigenvectors & Eigenlines
    const eigen = this.computeEigen2x2(a, b, c, d);
    if (showEigen && eigen.isReal && eigen.vectors.length > 0) {
      eigen.vectors.forEach(({ lambda, vec }, idx) => {
        const [vx, vy] = vec;
        const [lx1, ly1] = toPx(-vx * 10, -vy * 10);
        const [lx2, ly2] = toPx(vx * 10, vy * 10);

        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.48)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lx1, ly1);
        ctx.lineTo(lx2, ly2);
        ctx.stroke();
        ctx.restore();

        // Draw unit eigenvector and scaled A*v
        const [evx, evy] = toPx(vx, vy);
        this.drawArrow(ctx, p0x, p0y, evx, evy, '#fbbf24', 2.2, `v${idx + 1} (λ=${lambda.toFixed(2)})`);
      });
    }

    // 5. Basis Vectors i-hat' and j-hat' with interactive handles
    this.drawArrow(ctx, p0x, p0y, pix, piy, '#38bdf8', 3, `î' (${a.toFixed(1)}, ${c.toFixed(1)})`);
    this.drawArrow(ctx, p0x, p0y, pjx, pjy, '#f472b6', 3, `ĵ' (${b.toFixed(1)}, ${d.toFixed(1)})`);

    // Drag handles
    [
      { x: pix, y: piy, color: '#38bdf8' },
      { x: pjx, y: pjy, color: '#f472b6' },
    ].forEach((h) => {
      ctx.beginPath();
      ctx.arc(h.x, h.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#090e1a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = h.color;
      ctx.stroke();
    });

    // Update Telemetry
    const eigenStr = eigen.isReal
      ? `λ₁=${eigen.l1.toFixed(2)}, λ₂=${eigen.l2.toFixed(2)}`
      : `${eigen.real.toFixed(2)} ± ${eigen.imag.toFixed(2)}i`;

    const statusStr =
      Math.abs(det) < 1e-3
        ? 'Singular (Rank < 2)'
        : det > 0
        ? 'Invertible (+Orient)'
        : 'Invertible (Flipped)';

    this.telemetryEl.innerHTML = `
      <div class="telemetry-card">
        <span class="telemetry-label">Determinant det(A)</span>
        <span class="telemetry-value">${det.toFixed(3)}</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Trace tr(A)</span>
        <span class="telemetry-value">${(a + d).toFixed(2)}</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Eigenvalues</span>
        <span class="telemetry-value">${eigenStr}</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Space Status</span>
        <span class="telemetry-value">${statusStr}</span>
      </div>
    `;
  }

  bindCanvasPointerEvents() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top];
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.activeSubject !== 'linalg') return;
      const [px, py] = getPos(e);
      const { toPx } = this.getLinalgMetrics();
      const [ix, iy] = toPx(this.linalg.a, this.linalg.c);
      const [jx, jy] = toPx(this.linalg.b, this.linalg.d);

      if (Math.hypot(px - ix, py - iy) < 20) {
        this.linalg.dragging = 'i';
        this.canvas.setPointerCapture(e.pointerId);
      } else if (Math.hypot(px - jx, py - jy) < 20) {
        this.linalg.dragging = 'j';
        this.canvas.setPointerCapture(e.pointerId);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.activeSubject !== 'linalg') return;
      const [px, py] = getPos(e);

      if (!this.linalg.dragging) {
        const { toPx } = this.getLinalgMetrics();
        const [ix, iy] = toPx(this.linalg.a, this.linalg.c);
        const [jx, jy] = toPx(this.linalg.b, this.linalg.d);
        const nearHandle = Math.hypot(px - ix, py - iy) < 20 || Math.hypot(px - jx, py - jy) < 20;
        this.canvas.style.cursor = nearHandle ? 'grab' : 'default';
        return;
      }

      this.canvas.style.cursor = 'grabbing';
      const { toWorld } = this.getLinalgMetrics();
      const [wx, wy] = toWorld(px, py);
      // Snap gently to 0.1 increments
      const rx = Math.max(-4, Math.min(4, Math.round(wx * 10) / 10));
      const ry = Math.max(-4, Math.min(4, Math.round(wy * 10) / 10));

      if (this.linalg.dragging === 'i') {
        this.linalg.a = rx;
        this.linalg.c = ry;
      } else if (this.linalg.dragging === 'j') {
        this.linalg.b = rx;
        this.linalg.d = ry;
      }
      this.syncLinalgInputs();
      this.drawLinalg();
    });

    const endDrag = () => {
      this.linalg.dragging = null;
      this.canvas.style.cursor = 'default';
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  /* =========================================================================
     3. CALCULUS 1 — DERIVATIVE & RIEMANN SUM LAB
     ========================================================================= */

  compileCalcExpr(rawExpr) {
    try {
      // Allow only safe mathematical symbols & function names
      const cleaned = rawExpr
        .replace(/\^/g, '**')
        .replace(/\b(sin|cos|tan|exp|log|sqrt|abs)\b/g, 'Math.$1')
        .replace(/\bpi\b/gi, 'Math.PI')
        .replace(/\be\b/g, 'Math.E');

      // Basic whitelist validation
      const stripped = cleaned
        .replace(/Math\.(sin|cos|tan|exp|log|sqrt|abs|PI|E)/g, '')
        .replace(/[0-9x+\-*/().\s]/g, '');

      if (stripped.length > 0) {
        throw new Error(`Unsupported token: "${stripped}"`);
      }

      // eslint-disable-next-line no-new-func
      const fn = new Function('x', `return ${cleaned};`);
      const testVal = fn(1);
      if (typeof testVal !== 'number') throw new Error('Expression did not evaluate to a number.');

      this.calculus.expr = rawExpr;
      this.calculus.fn = fn;
      this.calculus.error = '';
      return true;
    } catch (err) {
      this.calculus.error = err.message;
      return false;
    }
  }

  setupCalculusUI() {
    this.titleEl.textContent = 'Derivative & Riemann Sum Lab';
    this.subtitleEl.textContent =
      'Explore tangent slope f\'(x₀) and Riemann rectangle approximations for definite integrals.';

    this.actionsEl.innerHTML = `
      <select id="calc-method-select" class="input-select" style="width:auto">
        <option value="left" ${this.calculus.method === 'left' ? 'selected' : ''}>Left Riemann</option>
        <option value="midpoint" ${this.calculus.method === 'midpoint' ? 'selected' : ''}>Midpoint Riemann</option>
        <option value="right" ${this.calculus.method === 'right' ? 'selected' : ''}>Right Riemann</option>
      </select>
    `;

    this.controlsEl.innerHTML = `
      <div class="control-group">
        <label class="control-label-row" for="calc-expr-input">
          <span>Function f(x)</span>
          <span class="control-val">JS / Math syntax</span>
        </label>
        <input id="calc-expr-input" class="input-text" type="text" value="${this.calculus.expr}" />
        <div id="calc-expr-error" class="lab-error">${this.calculus.error}</div>
        <div class="preset-grid">
          <button class="preset-btn" data-fn="0.25*x^2 - 0.5*x + 0.5">Quadratic</button>
          <button class="preset-btn" data-fn="sin(x) + 1.5">sin(x) + 1.5</button>
          <button class="preset-btn" data-fn="0.15*x^3 - x + 1">Cubic</button>
          <button class="preset-btn" data-fn="2.5*exp(-0.3*x^2)">Gaussian Bell</button>
        </div>
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <span>Tangent Point (x₀)</span>
          <span id="calc-x0-val" class="control-val">${this.calculus.x0.toFixed(2)}</span>
        </div>
        <input id="calc-x0-slider" type="range" min="-4.5" max="4.5" step="0.05" value="${this.calculus.x0}" />
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <span>Riemann Rectangles (n)</span>
          <span id="calc-n-val" class="control-val">${this.calculus.n}</span>
        </div>
        <input id="calc-n-slider" type="range" min="2" max="60" step="1" value="${this.calculus.n}" />
      </div>

      <div class="control-group">
        <div class="control-label-row">
          <span>Integral Bounds [a, b]</span>
          <span id="calc-bounds-val" class="control-val">[${this.calculus.a}, ${this.calculus.b}]</span>
        </div>
        <div class="preset-grid">
          <input id="calc-a-input" class="input-number" type="number" step="0.5" min="-5" max="4.5" value="${this.calculus.a}" />
          <input id="calc-b-input" class="input-number" type="number" step="0.5" min="-4.5" max="5" value="${this.calculus.b}" />
        </div>
      </div>

      <div class="lab-note">
        <strong>Visual Guide:</strong> Slide <strong>x₀</strong> to move the gold tangent line, and increase <strong>n</strong> to watch the Riemann sum converge to the exact definite integral.
      </div>
    `;

    document.getElementById('calc-method-select').addEventListener('change', (e) => {
      this.calculus.method = e.target.value;
      this.drawCalculus();
    });

    const exprInput = document.getElementById('calc-expr-input');
    const exprError = document.getElementById('calc-expr-error');
    exprInput.addEventListener('input', (e) => {
      const ok = this.compileCalcExpr(e.target.value);
      exprError.textContent = ok ? '' : this.calculus.error;
      if (ok) this.drawCalculus();
    });

    this.controlsEl.querySelectorAll('[data-fn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exprInput.value = btn.dataset.fn;
        this.compileCalcExpr(btn.dataset.fn);
        exprError.textContent = '';
        this.drawCalculus();
      });
    });

    document.getElementById('calc-x0-slider').addEventListener('input', (e) => {
      this.calculus.x0 = parseFloat(e.target.value);
      document.getElementById('calc-x0-val').textContent = this.calculus.x0.toFixed(2);
      this.drawCalculus();
    });

    document.getElementById('calc-n-slider').addEventListener('input', (e) => {
      this.calculus.n = parseInt(e.target.value, 10);
      document.getElementById('calc-n-val').textContent = String(this.calculus.n);
      this.drawCalculus();
    });

    const updateBounds = () => {
      const a = parseFloat(document.getElementById('calc-a-input').value);
      const b = parseFloat(document.getElementById('calc-b-input').value);
      if (!Number.isNaN(a) && !Number.isNaN(b) && b > a) {
        this.calculus.a = a;
        this.calculus.b = b;
        document.getElementById('calc-bounds-val').textContent = `[${a}, ${b}]`;
        this.drawCalculus();
      }
    };
    document.getElementById('calc-a-input').addEventListener('input', updateBounds);
    document.getElementById('calc-b-input').addEventListener('input', updateBounds);
  }

  drawCalculus() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const { fn, x0, a, b, n, method } = this.calculus;
    if (!fn) return;

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    const xMin = -5.5;
    const xMax = 5.5;
    const yMin = -3.5;
    const yMax = 4.5;

    const toPxX = (x) => ((x - xMin) / (xMax - xMin)) * W;
    const toPxY = (y) => H - ((y - yMin) / (yMax - yMin)) * H;

    // Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 1;
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.fillStyle = '#64748b';

    for (let gx = Math.ceil(xMin); gx <= Math.floor(xMax); gx++) {
      const px = toPxX(gx);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, H);
      ctx.stroke();
      if (gx !== 0) ctx.fillText(String(gx), px + 3, toPxY(0) + 14);
    }

    for (let gy = Math.ceil(yMin); gy <= Math.floor(yMax); gy++) {
      const py = toPxY(gy);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();
      if (gy !== 0) ctx.fillText(String(gy), toPxX(0) + 6, py - 3);
    }

    // Axes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, toPxY(0));
    ctx.lineTo(W, toPxY(0));
    ctx.moveTo(toPxX(0), 0);
    ctx.lineTo(toPxX(0), H);
    ctx.stroke();

    // 1. Riemann Sum Rectangles on [a, b]
    const dx = (b - a) / n;
    let riemannSum = 0;
    const yZero = toPxY(0);

    for (let i = 0; i < n; i++) {
      const xl = a + i * dx;
      const xr = xl + dx;
      const xs = method === 'left' ? xl : method === 'right' ? xr : (xl + xr) / 2;
      const ys = fn(xs);
      if (!Number.isFinite(ys)) continue;
      riemannSum += ys * dx;

      const pxL = toPxX(xl);
      const pxR = toPxX(xr);
      const pyVal = toPxY(ys);

      const isPos = ys >= 0;
      ctx.fillStyle = isPos ? 'rgba(52, 211, 153, 0.22)' : 'rgba(248, 113, 113, 0.22)';
      ctx.strokeStyle = isPos ? 'rgba(52, 211, 153, 0.7)' : 'rgba(248, 113, 113, 0.7)';
      ctx.lineWidth = 1;

      const rectTop = Math.min(yZero, pyVal);
      const rectH = Math.abs(pyVal - yZero);
      ctx.fillRect(pxL, rectTop, pxR - pxL, rectH);
      ctx.strokeRect(pxL, rectTop, pxR - pxL, rectH);
    }

    // Exact Integral via Simpson's Rule (N = 200)
    const exactIntegral = this.simpsonIntegrate(fn, a, b, 200);

    // 2. Plot Function Curve y = f(x)
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    let started = false;
    const steps = 320;
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      const y = fn(x);
      if (!Number.isFinite(y) || Math.abs(y) > 50) {
        started = false;
        continue;
      }
      const px = toPxX(x);
      const py = toPxY(y);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();

    // 3. Tangent Line at x0 (central finite difference)
    const h = 1e-4;
    const y0 = fn(x0);
    const slope = (fn(x0 + h) - fn(x0 - h)) / (2 * h);

    if (Number.isFinite(y0) && Number.isFinite(slope)) {
      const span = 2.4;
      const tx1 = x0 - span;
      const ty1 = y0 + slope * -span;
      const tx2 = x0 + span;
      const ty2 = y0 + slope * span;

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(toPxX(tx1), toPxY(ty1));
      ctx.lineTo(toPxX(tx2), toPxY(ty2));
      ctx.stroke();

      // Point (x0, f(x0))
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(toPxX(x0), toPxY(y0), 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090e1a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Update Telemetry
    const absErr = Math.abs(riemannSum - exactIntegral);
    this.telemetryEl.innerHTML = `
      <div class="telemetry-card">
        <span class="telemetry-label">f(x₀) &amp; Slope f'(x₀)</span>
        <span class="telemetry-value">${Number.isFinite(y0) ? y0.toFixed(2) : '—'} / ${Number.isFinite(slope) ? slope.toFixed(2) : '—'}</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Riemann Sum (n=${n})</span>
        <span class="telemetry-value">${riemannSum.toFixed(4)}</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Exact Integral ∫</span>
        <span class="telemetry-value">${exactIntegral.toFixed(4)}</span>
      </div>
      <div class="telemetry-card">
        <span class="telemetry-label">Approx. Error |Δ|</span>
        <span class="telemetry-value">${absErr.toFixed(4)}</span>
      </div>
    `;
  }

  simpsonIntegrate(fn, a, b, segments = 200) {
    const N = segments % 2 === 0 ? segments : segments + 1;
    const h = (b - a) / N;
    let sum = (fn(a) || 0) + (fn(b) || 0);
    for (let i = 1; i < N; i++) {
      const val = fn(a + i * h);
      if (Number.isFinite(val)) {
        sum += (i % 2 === 0 ? 2 : 4) * val;
      }
    }
    return (h / 3) * sum;
  }

  /* =========================================================================
     SHARED DRAWING HELPERS
     ========================================================================= */

  drawArrow(ctx, x1, y1, x2, y2, color, width = 2, label = '') {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return;

    const angle = Math.atan2(dy, dx);
    const headLen = Math.min(10, len * 0.35);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();

    if (label) {
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.fillText(label, x2 + 8, y2 - 6);
    }
    ctx.restore();
  }

  niceStep(rawStep) {
    if (rawStep <= 0) return 1;
    const exp = Math.floor(Math.log10(rawStep));
    const frac = rawStep / Math.pow(10, exp);
    let nice = 1;
    if (frac <= 1.5) nice = 1;
    else if (frac <= 3) nice = 2;
    else if (frac <= 7) nice = 5;
    else nice = 10;
    return nice * Math.pow(10, exp);
  }
}
