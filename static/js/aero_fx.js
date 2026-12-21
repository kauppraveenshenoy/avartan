/**
 * Avartan Pure-Code Aerospace FX & Real-Time Physics Engines
 * Inspired by Antigravity pure-code builds (#7, #8, #19, #20):
 *  1) AvartanHeroFX     — Interactive parallax starfield & orbital flight-path telemetry canvas
 *  2) AvartanWindTunnel — Live NACA 4-digit airfoil aerodynamic wind-tunnel & stall physics simulator
 */
(function (global) {
  "use strict";

  const REDUCED_MOTION =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // =========================================================================
  // 1. INTERACTIVE HERO TELEMETRY PARALLAX CANVAS (#19 / #20)
  // =========================================================================
  class AvartanHeroFX {
    constructor(heroEl, clubCtx = "hub") {
      this.heroEl = heroEl;
      this.clubCtx = clubCtx;
      this.canvas = document.createElement("canvas");
      this.canvas.className = "hero-fx-canvas";
      this.canvas.setAttribute("aria-hidden", "true");
      heroEl.insertBefore(this.canvas, heroEl.firstChild);
      this.ctx = this.canvas.getContext("2d");

      const palettes = {
        hub: { primary: [56, 189, 248], gold: [253, 230, 138] },
        saosc: { primary: [45, 212, 191], gold: [125, 211, 252] },
        lakshya: { primary: [251, 146, 60], gold: [253, 224, 71] },
        parallax: { primary: [167, 139, 250], gold: [34, 211, 238] },
        alumni: { primary: [217, 119, 6], gold: [253, 230, 138] },
      };
      this.palette = palettes[clubCtx] || palettes.hub;

      this.mouseX = 0.5;
      this.mouseY = 0.5;
      this.smoothX = 0.5;
      this.smoothY = 0.5;
      this.time = 0;
      this.rafId = null;

      this.stars = Array.from({ length: 48 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.8 + Math.random() * 1.7,
        depth: 0.3 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 0.00018,
        vy: (Math.random() - 0.5) * 0.00012,
        warm: Math.random() > 0.72,
      }));

      this.trajectories = [
        { x0: -0.05, y0: 0.85, cx: 0.42, cy: 0.14, x1: 1.05, y1: 0.42, speed: 0.09, offset: 0.15 },
        { x0: 0.12, y0: 1.06, cx: 0.58, cy: 0.24, x1: 1.08, y1: 0.18, speed: 0.065, offset: 0.62 },
      ];

      this._onResize = () => {
        this._resize();
        if (REDUCED_MOTION) this._render();
      };
      this._onPointerMove = (e) => {
        const rect = this.heroEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        this.mouseX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        this.mouseY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      };

      window.addEventListener("resize", this._onResize);
      heroEl.addEventListener("pointermove", this._onPointerMove);
      this._resize();
      this._render();
    }

    _resize() {
      const rect = this.heroEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(320, Math.floor(rect.width || 1200));
      this.h = Math.max(220, Math.floor(rect.height || 400));
      this.canvas.width = this.w * dpr;
      this.canvas.height = this.h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _quadPt(tr, t, px, py) {
      const mt = 1 - t;
      const x = mt * mt * tr.x0 + 2 * mt * t * tr.cx + t * t * tr.x1;
      const y = mt * mt * tr.y0 + 2 * mt * t * tr.cy + t * t * tr.y1;
      return [x * this.w + px * 0.5, y * this.h + py * 0.5];
    }

    _render() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      this.time += 0.016;
      this.smoothX += (this.mouseX - this.smoothX) * 0.06;
      this.smoothY += (this.mouseY - this.smoothY) * 0.06;

      const px = (this.smoothX - 0.5) * -22;
      const py = (this.smoothY - 0.5) * -14;
      const [pr, pg, pb] = this.palette.primary;
      const [gr, gg, gb] = this.palette.gold;

      ctx.clearRect(0, 0, w, h);

      // Soft ambient cursor luminescence
      const glowX = this.smoothX * w;
      const glowY = this.smoothY * h;
      const rad = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, 260);
      rad.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0.10)`);
      rad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      // Curved orbital flight-path trajectories with gliding telemetry beacons
      for (const tr of this.trajectories) {
        ctx.save();
        ctx.setLineDash([5, 8]);
        ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.16)`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        const [sx, sy] = this._quadPt(tr, 0, px, py);
        const [cx, cy] = [tr.cx * w + px * 0.5, tr.cy * h + py * 0.5];
        const [ex, ey] = this._quadPt(tr, 1, px, py);
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();
        ctx.restore();

        const prog = (this.time * tr.speed + tr.offset) % 1;
        const [bx, by] = this._quadPt(tr, prog, px, py);
        const [tx, ty] = this._quadPt(tr, Math.max(0, prog - 0.055), px, py);
        const trail = ctx.createLinearGradient(tx, ty, bx, by);
        trail.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0)`);
        trail.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0.85)`);
        ctx.strokeStyle = trail;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.fillStyle = `rgba(${gr}, ${gg}, ${gb}, 0.95)`;
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(${gr}, ${gg}, ${gb}, 0.35)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Drifting parallax telemetry nodes + faint constellation links
      const screenPts = [];
      for (const st of this.stars) {
        if (!REDUCED_MOTION) {
          st.x = (st.x + st.vx + 1) % 1;
          st.y = (st.y + st.vy + 1) % 1;
        }
        const x = st.x * w + px * st.depth;
        const y = st.y * h + py * st.depth;
        const twinkle = 0.28 + 0.32 * Math.sin(this.time * 1.4 + st.phase);
        const col = st.warm ? `${gr}, ${gg}, ${gb}` : `${pr}, ${pg}, ${pb}`;
        ctx.fillStyle = `rgba(${col}, ${twinkle.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, st.r, 0, Math.PI * 2);
        ctx.fill();
        screenPts.push({ x, y, col });
      }

      // Subtle telemetry mesh between nearby nodes
      ctx.lineWidth = 0.7;
      for (let i = 0; i < screenPts.length; i++) {
        const a = screenPts[i];
        const dm = Math.hypot(a.x - glowX, a.y - glowY);
        if (dm < 170) {
          ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${(0.22 * (1 - dm / 170)).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(glowX, glowY);
          ctx.stroke();
        }
        for (let j = i + 1; j < screenPts.length; j++) {
          const b = screenPts[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 105) {
            ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${(0.12 * (1 - d / 105)).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      if (!REDUCED_MOTION) {
        this.rafId = requestAnimationFrame(() => this._render());
      }
    }

    destroy() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener("resize", this._onResize);
      this.heroEl.removeEventListener("pointermove", this._onPointerMove);
      if (this.canvas && this.canvas.parentNode) {
        this.canvas.parentNode.removeChild(this.canvas);
      }
    }
  }

  // =========================================================================
  // 2. LIVE NACA 4-DIGIT AERODYNAMIC WIND-TUNNEL SIMULATOR (#7 / #8)
  // =========================================================================
  class AvartanWindTunnel {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.onTelemetry = options.onTelemetry || null;

      this.aoaDeg = options.aoaDeg !== undefined ? options.aoaDeg : 6;
      this.airspeed = options.airspeed !== undefined ? options.airspeed : 42; // m/s
      this.camberPct = options.camberPct !== undefined ? options.camberPct : 2; // 0..6%
      this.showPressure = true;
      this.showVectors = true;
      this.paused = false;

      this.time = 0;
      this.rafId = null;
      this.dragging = false;
      this.dragStartY = 0;
      this.dragStartAoA = 0;

      // Initialize laminar ribbon smoke particles
      this.ribbonCount = 15;
      this.particles = [];
      for (let r = 0; r < this.ribbonCount; r++) {
        const yNorm = (r + 0.5) / this.ribbonCount;
        for (let k = 0; k < 56; k++) {
          this.particles.push({
            xNorm: k / 56 + Math.random() * 0.015,
            yBase: yNorm,
            ribbon: r,
            jitter: Math.random() * Math.PI * 2,
          });
        }
      }

      // Free turbulent vortex particles for post-stall wake
      this.vortices = Array.from({ length: 46 }, (_, i) => ({
        phase: (i / 46) * Math.PI * 2,
        xOff: Math.random(),
        rad: 6 + Math.random() * 14,
      }));

      this._onResize = () => {
        this._resize();
        if (REDUCED_MOTION) this._drawFrame();
      };
      window.addEventListener("resize", this._onResize);
      this._bindCanvasDrag();
      this._resize();
      this._emitTelemetry();
      this._loop();
    }

    setParams({ aoaDeg, airspeed, camberPct, showPressure, showVectors, paused }) {
      if (aoaDeg !== undefined) this.aoaDeg = Math.max(-6, Math.min(22, Number(aoaDeg)));
      if (airspeed !== undefined) this.airspeed = Math.max(10, Math.min(85, Number(airspeed)));
      if (camberPct !== undefined) this.camberPct = Math.max(0, Math.min(6, Number(camberPct)));
      if (showPressure !== undefined) this.showPressure = Boolean(showPressure);
      if (showVectors !== undefined) this.showVectors = Boolean(showVectors);
      if (paused !== undefined) this.paused = Boolean(paused);
      this._emitTelemetry();
      if (REDUCED_MOTION) this._drawFrame();
    }

    computeAeroStats() {
      const m = this.camberPct / 100;
      const zeroLiftDeg = -m * 105; // Thin-airfoil zero-lift shift
      const alphaEffDeg = this.aoaDeg - zeroLiftDeg;
      const alphaRad = (alphaEffDeg * Math.PI) / 180;
      const stallAngle = 15.2 - this.camberPct * 0.22;
      const isStalled = this.aoaDeg > stallAngle;

      let cl;
      let stallFactor = 0;
      if (!isStalled) {
        cl = 2 * Math.PI * Math.sin(alphaRad) * 0.92;
      } else {
        const over = this.aoaDeg - stallAngle;
        stallFactor = Math.min(1, over / 7.0);
        const clPeak = 2 * Math.PI * Math.sin(((stallAngle - zeroLiftDeg) * Math.PI) / 180) * 0.92;
        cl = Math.max(0.42, clPeak * (1 - 0.52 * stallFactor));
      }

      const cd0 = 0.014 + m * 0.14;
      const cdInduced = (cl * cl) / (Math.PI * 7.2 * 0.84);
      const cdStall = isStalled ? 0.34 * Math.pow(stallFactor, 1.4) : 0;
      const cd = cd0 + cdInduced + cdStall;
      const ld = cl / Math.max(0.008, cd);
      const chordM = 0.28;
      const reynolds = (this.airspeed * chordM) / 1.48e-5;
      const qDyn = 0.5 * 1.225 * this.airspeed * this.airspeed;
      const liftN = qDyn * 0.34 * cl;

      let regime = "Attached Laminar";
      if (isStalled) regime = "STALL — Vortex Separation";
      else if (this.aoaDeg >= 11) regime = "High-Lift (Near Stall)";
      else if (this.aoaDeg < 0) regime = "Negative Lift / Dive";

      const nacaCode = `NACA ${Math.round(this.camberPct)}${this.camberPct > 0 ? 4 : 0}12`;
      return {
        nacaCode,
        aoaDeg: this.aoaDeg,
        airspeed: this.airspeed,
        camberPct: this.camberPct,
        cl,
        cd,
        ld,
        reynolds,
        liftN,
        isStalled,
        stallFactor,
        regime,
      };
    }

    _emitTelemetry() {
      if (typeof this.onTelemetry === "function") {
        this.onTelemetry(this.computeAeroStats());
      }
    }

    _bindCanvasDrag() {
      this.canvas.addEventListener("pointerdown", (e) => {
        this.dragging = true;
        this.dragStartY = e.clientY;
        this.dragStartAoA = this.aoaDeg;
        this.canvas.setPointerCapture(e.pointerId);
      });
      this.canvas.addEventListener("pointermove", (e) => {
        if (!this.dragging) return;
        const dy = this.dragStartY - e.clientY;
        const next = Math.max(-6, Math.min(22, Math.round((this.dragStartAoA + dy * 0.12) * 2) / 2));
        if (next !== this.aoaDeg) {
          this.aoaDeg = next;
          this._emitTelemetry();
          if (REDUCED_MOTION) this._drawFrame();
        }
      });
      const stop = () => {
        this.dragging = false;
      };
      this.canvas.addEventListener("pointerup", stop);
      this.canvas.addEventListener("pointercancel", stop);
    }

    _resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(320, Math.floor(rect.width || 720));
      this.h = Math.max(280, Math.floor(rect.height || 360));
      this.canvas.width = this.w * dpr;
      this.canvas.height = this.h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _buildAirfoilPts(cx, cy, chordPx, aoaRad) {
      const m = this.camberPct / 100;
      const p = 0.4;
      const t = 0.12;
      const steps = 32;
      const upper = [];
      const lower = [];

      for (let i = 0; i <= steps; i++) {
        const beta = (i / steps) * Math.PI;
        const x = 0.5 * (1 - Math.cos(beta));
        const yt =
          5 *
          t *
          (0.2969 * Math.sqrt(x) -
            0.126 * x -
            0.3516 * x * x +
            0.2843 * x * x * x -
            0.1015 * Math.pow(x, 4));
        let yc = 0;
        let dyc = 0;
        if (m > 0) {
          if (x < p) {
            yc = (m / (p * p)) * (2 * p * x - x * x);
            dyc = ((2 * m) / (p * p)) * (p - x);
          } else {
            yc = (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
            dyc = ((2 * m) / ((1 - p) * (1 - p))) * (p - x);
          }
        }
        const th = Math.atan(dyc);
        const ux = x - yt * Math.sin(th);
        const uy = -(yc + yt * Math.cos(th));
        const lx = x + yt * Math.sin(th);
        const ly = -(yc - yt * Math.cos(th));

        // Pivot around quarter-chord (0.25c)
        const rot = (px, py) => {
          const rx = (px - 0.35) * chordPx;
          const ry = py * chordPx;
          const cos = Math.cos(aoaRad);
          const sin = Math.sin(aoaRad);
          return [cx + rx * cos - ry * sin, cy + rx * sin + ry * cos];
        };
        upper.push(rot(ux, uy));
        lower.push(rot(lx, ly));
      }
      return { upper, lower, all: [...upper, ...lower.slice().reverse()] };
    }

    _drawFrame() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      const stats = this.computeAeroStats();

      // Tunnel dark blueprint background
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#040d1e");
      bg.addColorStop(0.55, "#081936");
      bg.addColorStop(1, "#051126");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Precision wind-tunnel calibration grid
      ctx.strokeStyle = "rgba(125, 211, 252, 0.07)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const cx = w * 0.44;
      const cy = h * 0.52;
      const chordPx = Math.min(w * 0.36, 265);
      const aoaRad = (this.aoaDeg * Math.PI) / 180;
      const clNorm = Math.max(-0.8, Math.min(1.8, stats.cl));

      // Bernoulli Pressure Field Glow (Upper Suction Cyan / Lower Compression Amber)
      if (this.showPressure) {
        const upGlow = ctx.createRadialGradient(
          cx - chordPx * 0.05,
          cy - chordPx * 0.22,
          8,
          cx - chordPx * 0.05,
          cy - chordPx * 0.22,
          chordPx * 0.62
        );
        const upAlpha = Math.min(0.36, Math.max(0.05, Math.abs(clNorm) * 0.22));
        upGlow.addColorStop(0, stats.isStalled ? `rgba(248, 113, 113, ${upAlpha})` : `rgba(56, 189, 248, ${upAlpha})`);
        upGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = upGlow;
        ctx.fillRect(0, 0, w, h);

        const loGlow = ctx.createRadialGradient(
          cx + chordPx * 0.02,
          cy + chordPx * 0.22,
          6,
          cx + chordPx * 0.02,
          cy + chordPx * 0.22,
          chordPx * 0.48
        );
        loGlow.addColorStop(0, `rgba(251, 191, 36, ${(upAlpha * 0.72).toFixed(3)})`);
        loGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = loGlow;
        ctx.fillRect(0, 0, w, h);
      }

      // Compute streamline displacement field around the lifting airfoil
      const sampleFlowY = (x, y0) => {
        const dx = (x - cx) / (chordPx * 0.65);
        const dy0 = (y0 - cy) / (chordPx * 0.52);
        const dist2 = dx * dx + dy0 * dy0 + 0.14;
        const influence = Math.exp(-0.62 * (dx * dx + dy0 * dy0 * 0.55));
        // Smooth continuous thickness parting + circulation upwash ahead & downwash behind
        const partSign = Math.tanh(dy0 * 3.2);
        const bodyPush = partSign * 25 * Math.exp(-(dx * dx * 1.15 + dy0 * dy0 * 1.25));
        const upDownWash =
          Math.tanh(dx * 1.25) * clNorm * 16 * Math.exp(-Math.abs(dy0) * 0.72) * Math.exp(-dx * dx * 0.14);
        const trailingDownwash = (0.5 + 0.5 * Math.tanh((dx - 0.35) * 1.8)) * clNorm * 14 * Math.exp(-Math.abs(dy0) * 0.75);
        const stallWave =
          stats.isStalled && dx > -0.15 && dy0 < 0.28 && dy0 > -0.95
            ? Math.sin(dx * 5.2 - this.time * 7.5 + y0 * 0.08) * (14 + 18 * stats.stallFactor) * Math.exp(-Math.max(0, dx - 0.5) * 0.35)
            : 0;
        return y0 + bodyPush + upDownWash * influence + trailingDownwash * 0.55 + stallWave / Math.max(0.7, dist2);
      };

      // Faint continuous streamline guides
      for (let r = 0; r < this.ribbonCount; r++) {
        const y0 = ((r + 0.5) / this.ribbonCount) * h;
        const isUpper = y0 < cy;
        ctx.strokeStyle =
          stats.isStalled && isUpper && Math.abs(y0 - cy) < chordPx * 0.45
            ? "rgba(248, 113, 113, 0.2)"
            : isUpper
            ? "rgba(56, 189, 248, 0.16)"
            : "rgba(253, 230, 138, 0.13)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let sx = 0; sx <= w; sx += 14) {
          const sy = sampleFlowY(sx, y0);
          if (sx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }

      // Luminous animated smoke tracer particles
      const baseStep = (0.0046 * this.airspeed) / 42;
      for (const pt of this.particles) {
        const x = pt.xNorm * w;
        const y0 = pt.yBase * h;
        const dx = (x - cx) / (chordPx * 0.65);
        const dy0 = (y0 - cy) / (chordPx * 0.52);
        const localAccel = dy0 < 0 ? 1 + 0.48 * Math.max(0, clNorm) * Math.exp(-(dx * dx + dy0 * dy0)) : 1 - 0.14 * Math.exp(-(dx * dx + dy0 * dy0));
        if (!this.paused && !REDUCED_MOTION) {
          pt.xNorm += baseStep * Math.max(0.55, localAccel);
          if (pt.xNorm > 1.02) pt.xNorm -= 1.04;
        }
        const px1 = pt.xNorm * w;
        const py1 = sampleFlowY(px1, y0);
        const px0 = px1 - 11 * Math.max(0.6, localAccel);
        const py0 = sampleFlowY(px0, y0);

        const inStallZone = stats.isStalled && dx > -0.1 && dx < 1.9 && dy0 < 0.2 && dy0 > -0.9;
        if (inStallZone) {
          ctx.strokeStyle = "rgba(248, 113, 113, 0.82)";
        } else if (localAccel > 1.16) {
          ctx.strokeStyle = "rgba(56, 224, 248, 0.9)";
        } else if (dy0 > 0 && Math.abs(dx) < 0.9) {
          ctx.strokeStyle = "rgba(253, 224, 71, 0.72)";
        } else {
          ctx.strokeStyle = "rgba(186, 230, 253, 0.58)";
        }
        ctx.lineWidth = localAccel > 1.16 ? 2.1 : 1.5;
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px1, py1);
        ctx.stroke();
      }

      // Post-stall swirling Kármán vortex eddies behind upper surface
      if (stats.isStalled) {
        for (const v of this.vortices) {
          const prog = (v.xOff + this.time * 0.28) % 1;
          const vx = cx + chordPx * (0.08 + prog * 1.45);
          const vy = cy - chordPx * 0.14 + Math.sin(prog * 8 + v.phase) * (20 + 18 * stats.stallFactor);
          const spin = this.time * 5 + v.phase;
          const r = v.rad * (0.55 + prog * 0.85) * stats.stallFactor;
          ctx.strokeStyle = `rgba(251, 113, 133, ${(0.55 * (1 - prog)).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(vx, vy, Math.max(2, r), spin, spin + Math.PI * 1.45);
          ctx.stroke();
        }
      }

      // Draw crisp NACA Airfoil Solid Profile
      const airfoil = this._buildAirfoilPts(cx, cy, chordPx, aoaRad);
      const wingGrad = ctx.createLinearGradient(cx - chordPx * 0.4, cy - 30, cx + chordPx * 0.5, cy + 30);
      wingGrad.addColorStop(0, "#1e3a5f");
      wingGrad.addColorStop(0.5, "#0f2747");
      wingGrad.addColorStop(1, "#07152e");
      ctx.fillStyle = wingGrad;
      ctx.strokeStyle = stats.isStalled ? "#f87171" : "#7dd3fc";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      airfoil.all.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Quarter-chord aerodynamic center reticle + Live Lift & Drag Force Vectors
      const acX = cx - chordPx * 0.1 * Math.cos(aoaRad);
      const acY = cy - chordPx * 0.1 * Math.sin(aoaRad);
      if (this.showVectors) {
        const liftLen = Math.max(-75, Math.min(115, stats.cl * 64));
        const dragLen = Math.max(12, Math.min(95, stats.cd * 220));
        this._drawArrow(ctx, acX, acY, acX, acY - liftLen, "#34d399", `LIFT (CL ${stats.cl.toFixed(2)})`);
        this._drawArrow(ctx, acX, acY, acX + dragLen, acY, "#fb923c", `DRAG`);
      }

      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(acX, acY, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Clean HUD Watermark inside Wind Tunnel
      ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillText(`${stats.nacaCode}  |  α = ${this.aoaDeg.toFixed(1)}°  |  V∞ = ${this.airspeed} m/s`, 16, 22);

      ctx.fillStyle = stats.isStalled ? "#fca5a5" : "#6ee7b7";
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.fillText(`● ${stats.regime.toUpperCase()}`, 16, h - 14);

      ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
      ctx.font = "11px 'Inter', sans-serif";
      const hint = "Drag vertically on canvas to pitch airfoil";
      ctx.fillText(hint, w - ctx.measureText(hint).width - 16, h - 14);
    }

    _loop() {
      const speedNorm = this.airspeed / 42;
      if (!this.paused && !REDUCED_MOTION) {
        this.time += 0.016 * speedNorm;
      }
      this._drawFrame();
      if (REDUCED_MOTION) return;
      this.rafId = requestAnimationFrame(() => this._loop());
    }

    _drawArrow(ctx, x1, y1, x2, y2, color, label) {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const head = 8;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(ang - 0.45), y2 - head * Math.sin(ang - 0.45));
      ctx.lineTo(x2 - head * Math.cos(ang + 0.45), y2 - head * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();

      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(label, x2 + 6, y2 + (y2 < y1 ? 4 : -4));
    }

    destroy() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener("resize", this._onResize);
    }
  }

  global.AvartanHeroFX = AvartanHeroFX;
  global.AvartanWindTunnel = AvartanWindTunnel;
})(window);
