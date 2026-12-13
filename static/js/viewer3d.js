/**
 * Aero Parallax — Pure HTML5 Canvas Interactive 3D Aerospace Engineering Viewport.
 * Zero external CDN dependencies. Supports orbit drag, zoom, Exploded-View assembly
 * separation (#13/#14), Clickable Subsystem Isolation (#2), and Shaded / Wireframe /
 * Luminescence X-Ray lighting modes (#20) across 3 aerospace assemblies.
 */
(function (global) {
  "use strict";

  class AerospaceViewer3D {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.modelKey = options.modelKey || "turbofan";
      this.renderMode = options.renderMode || "shaded"; // 'shaded' | 'wireframe' | 'luminescence'
      this.wireframe = this.renderMode === "wireframe";
      this.showAirflow = true;
      this.autoRotate = true;

      this.explodeTarget = 0;
      this.explode = 0;
      this.activePart = "all"; // 'all' or specific subsystem id

      this.rotY = -0.55;
      this.rotX = 0.28;
      this.zoom = 1.05;
      this.time = 0;
      this.dragging = false;
      this.lastX = 0;
      this.lastY = 0;
      this.rafId = null;

      this.models = {
        turbofan: this._buildTurbofan(),
        airfoil: this._buildAirfoil(),
        cubesat: this._buildCubeSat(),
      };

      this._bindEvents();
      this._resize();
      this.start();
    }

    setModel(key) {
      if (this.models[key]) {
        this.modelKey = key;
        this.activePart = "all";
        this.rotY = key === "airfoil" ? -0.42 : -0.58;
        this.rotX = key === "airfoil" ? 0.22 : 0.3;
      }
    }

    getSubsystems() {
      const m = this.models[this.modelKey] || this.models.turbofan;
      return m.subsystems || [];
    }

    setExplode(val) {
      this.explodeTarget = Math.max(0, Math.min(1, Number(val) || 0));
    }

    setActivePart(partId) {
      this.activePart = partId || "all";
    }

    setRenderMode(mode) {
      if (["shaded", "wireframe", "luminescence"].includes(mode)) {
        this.renderMode = mode;
        this.wireframe = mode === "wireframe";
      }
    }

    setWireframe(flag) {
      this.setRenderMode(flag ? "wireframe" : "shaded");
    }

    setAirflow(flag) {
      this.showAirflow = Boolean(flag);
    }

    setAutoRotate(flag) {
      this.autoRotate = Boolean(flag);
    }

    adjustZoom(delta) {
      this.zoom = Math.max(0.55, Math.min(2.1, this.zoom + delta));
    }

    destroy() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener("resize", this._onResize);
    }

    _bindEvents() {
      this._onResize = () => this._resize();
      window.addEventListener("resize", this._onResize);

      this.canvas.addEventListener("pointerdown", (e) => {
        this.dragging = true;
        this.autoRotate = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.canvas.setPointerCapture(e.pointerId);
      });

      this.canvas.addEventListener("pointermove", (e) => {
        if (!this.dragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.rotY += dx * 0.0085;
        this.rotX = Math.max(-1.25, Math.min(1.25, this.rotX + dy * 0.0085));
      });

      const endDrag = () => {
        this.dragging = false;
      };
      this.canvas.addEventListener("pointerup", endDrag);
      this.canvas.addEventListener("pointercancel", endDrag);

      this.canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          this.adjustZoom(e.deltaY > 0 ? -0.08 : 0.08);
        },
        { passive: false }
      );
    }

    _resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width || 600));
      const h = Math.max(260, Math.floor(rect.height || 380));
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.w = w;
      this.h = h;
    }

    _buildRing(z, radius, segs, startAng = 0, endAng = Math.PI * 2) {
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const a = startAng + ((endAng - startAng) * i) / segs;
        pts.push([Math.cos(a) * radius, Math.sin(a) * radius, z]);
      }
      return pts;
    }

    _buildTurbofan() {
      const faces = [];
      const edges = [];

      // Subsystem 1: Cutaway outer nacelle cowl
      const stations = [
        { z: -1.75, r: 0.92 },
        { z: -1.1, r: 1.05 },
        { z: -0.2, r: 1.02 },
        { z: 0.75, r: 0.84 },
        { z: 1.55, r: 0.56 },
      ];
      const segs = 18;
      const startA = -0.35;
      const endA = Math.PI * 1.48;
      const rings = stations.map((s) => this._buildRing(s.z, s.r, segs, startA, endA));
      for (let i = 0; i < rings.length - 1; i++) {
        for (let j = 0; j < segs; j++) {
          faces.push({
            pts: [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]],
            fill: "rgba(109, 40, 217, 0.22)",
            stroke: "rgba(167, 139, 250, 0.76)",
            lum: "rgba(167, 139, 250, 0.95)",
            part: "nacelle",
            explodeVec: [0, -0.58, 0],
          });
        }
      }

      // Subsystems 2, 3, 4: Internal axial compressor, combustor & nozzle cone
      const coreStations = [
        { z: -1.35, r: 0.22, col: "rgba(56, 189, 248, 0.45)", part: "compressor", ex: [0, 0, -0.32], lum: "rgba(56, 189, 248, 0.95)" },
        { z: -0.75, r: 0.44, col: "rgba(56, 189, 248, 0.42)", part: "compressor", ex: [0, 0, -0.32], lum: "rgba(56, 189, 248, 0.95)" },
        { z: 0.0, r: 0.46, col: "rgba(249, 115, 22, 0.58)", part: "combustor", ex: [0, 0, 0.22], lum: "rgba(251, 146, 60, 0.95)" },
        { z: 0.7, r: 0.4, col: "rgba(245, 158, 11, 0.55)", part: "nozzle", ex: [0, 0, 0.75], lum: "rgba(251, 191, 36, 0.95)" },
        { z: 1.65, r: 0.14, col: "rgba(234, 88, 12, 0.42)", part: "nozzle", ex: [0, 0, 0.75], lum: "rgba(251, 191, 36, 0.95)" },
      ];
      const cSegs = 14;
      const cRings = coreStations.map((s) => this._buildRing(s.z, s.r, cSegs));
      for (let i = 0; i < cRings.length - 1; i++) {
        const meta = coreStations[i];
        for (let j = 0; j < cSegs; j++) {
          faces.push({
            pts: [cRings[i][j], cRings[i][j + 1], cRings[i + 1][j + 1], cRings[i + 1][j]],
            fill: meta.col,
            stroke: i >= 2 ? "rgba(251, 146, 60, 0.88)" : "rgba(56, 189, 248, 0.88)",
            lum: meta.lum,
            part: meta.part,
            explodeVec: meta.ex,
          });
        }
      }

      // Subsystem 5: Front Intake Fan Blades (14 twisted rotating blades)
      const blades = [];
      for (let b = 0; b < 14; b++) {
        const a = (b / 14) * Math.PI * 2;
        const a2 = a + 0.18;
        blades.push({
          pts: [
            [Math.cos(a) * 0.22, Math.sin(a) * 0.22, -1.25],
            [Math.cos(a) * 0.94, Math.sin(a) * 0.94, -1.32],
            [Math.cos(a2) * 0.94, Math.sin(a2) * 0.94, -1.16],
            [Math.cos(a2) * 0.22, Math.sin(a2) * 0.22, -1.15],
          ],
          fill: "rgba(34, 211, 238, 0.54)",
          stroke: "rgba(165, 243, 252, 0.95)",
          lum: "rgba(103, 232, 249, 1)",
          part: "fan",
          explodeVec: [0, 0, -0.82],
        });
      }

      edges.push({ a: [0, 0, -2.0], b: [0, 0, 2.0], stroke: "rgba(148, 163, 184, 0.65)", part: "compressor", explodeVec: [0, 0, 0] });

      return {
        label: "High-Bypass Turbofan Cutaway (SIT Propulsion XR)",
        subtitle: "Drag to orbit · Slide Exploded-View · Click any subsystem below to isolate",
        faces,
        edges,
        rotatingBlades: blades,
        flowType: "axial",
        subsystems: [
          { id: "fan", name: "Intake Fan Rotor", metric: "14 Ti-6Al-4V Blades · BPR 9:1", spec: "Accelerates high-mass bypass air generating ~75% of net cruise thrust." },
          { id: "nacelle", name: "Acoustic Nacelle Cowl", metric: "Composite Cutaway Shell", spec: "Aerodynamic intake lip and sound-attenuating bypass duct housing." },
          { id: "compressor", name: "Axial Compressor", metric: "Pressure Ratio 32:1", spec: "Multi-stage rotor/stator stages compressing core airflow prior to ignition." },
          { id: "combustor", name: "Annular Combustor", metric: "TIT ~1,650 K", spec: "Continuous constant-pressure fuel-air combustion chamber driving the turbine." },
          { id: "nozzle", name: "Exhaust Core Nozzle", metric: "Mach 0.88 Exit Jet", spec: "Convergent exhaust cone accelerating core gases for residual jet thrust." },
        ],
      };
    }

    _buildAirfoil() {
      const m = 0.02;
      const p = 0.4;
      const t = 0.12;
      const nPts = 18;
      const upper = [];
      const lower = [];

      for (let i = 0; i <= nPts; i++) {
        const beta = (i / nPts) * Math.PI;
        const x = 0.5 * (1 - Math.cos(beta));
        const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * Math.pow(x, 4));
        let yc = 0;
        let dyc = 0;
        if (x < p) {
          yc = (m / (p * p)) * (2 * p * x - x * x);
          dyc = ((2 * m) / (p * p)) * (p - x);
        } else {
          yc = (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
          dyc = ((2 * m) / ((1 - p) * (1 - p))) * (p - x);
        }
        const theta = Math.atan(dyc);
        const scale = 2.6;
        const ox = (x - 0.5) * scale;
        upper.push([ox - yt * Math.sin(theta) * scale, -(yc + yt * Math.cos(theta)) * scale]);
        lower.push([ox + yt * Math.sin(theta) * scale, -(yc - yt * Math.cos(theta)) * scale]);
      }

      const profile = [...upper, ...lower.slice().reverse()];
      const zSlices = [-1.2, -0.6, 0.0, 0.6, 1.2];
      const faces = [];
      const edges = [];

      for (let s = 0; s < zSlices.length - 1; s++) {
        const z1 = zSlices[s];
        const z2 = zSlices[s + 1];
        for (let i = 0; i < profile.length - 1; i++) {
          const p1 = profile[i];
          const p2 = profile[i + 1];
          const isUpper = i < upper.length - 1;
          const isTrailing = p1[0] > 0.72 || p2[0] > 0.72;
          faces.push({
            pts: [
              [p1[0], p1[1], z1],
              [p2[0], p2[1], z1],
              [p2[0], p2[1], z2],
              [p1[0], p1[1], z2],
            ],
            fill: isTrailing ? "rgba(245, 158, 11, 0.36)" : isUpper ? "rgba(14, 165, 233, 0.34)" : "rgba(139, 92, 246, 0.26)",
            stroke: isTrailing ? "rgba(251, 191, 36, 0.9)" : isUpper ? "rgba(56, 189, 248, 0.88)" : "rgba(167, 139, 250, 0.72)",
            lum: isTrailing ? "rgba(253, 224, 71, 1)" : isUpper ? "rgba(56, 189, 248, 1)" : "rgba(196, 181, 253, 1)",
            part: isTrailing ? "aileron" : isUpper ? "upper_skin" : "lower_skin",
            explodeVec: isTrailing ? [0.58, 0.08, 0] : isUpper ? [0, -0.52, 0] : [0, 0.52, 0],
          });
        }
      }

      edges.push({ a: [-0.45, -0.04, -1.35], b: [-0.45, -0.04, 1.35], stroke: "rgba(251, 191, 36, 0.95)", part: "spar", explodeVec: [0, 0, -0.55] });
      edges.push({ a: [-1.3, 0, 0], b: [1.3, 0, 0], stroke: "rgba(248, 250, 252, 0.45)", part: "spar", explodeVec: [0, 0, 0] });

      return {
        label: "NACA 2412 Cambered Wing Section & Structural Assembly",
        subtitle: "Explode upper/lower skins, main load spar & trailing aileron control surface",
        faces,
        edges,
        rotatingBlades: [],
        flowType: "airfoil",
        subsystems: [
          { id: "upper_skin", name: "Upper Suction Skin", metric: "2% Camber @ 40%c", spec: "Generates low-pressure acceleration zone providing ~65% of wing lift." },
          { id: "lower_skin", name: "Lower Compression Skin", metric: "12% Thickness Ratio", spec: "Carries positive aerodynamic pressure and tensile bending loads." },
          { id: "spar", name: "Primary Load Spar", metric: "Quarter-Chord (0.25c)", spec: "Primary spanwise beam resisting aerodynamic bending & torsional shear." },
          { id: "aileron", name: "Trailing Control Surface", metric: "Roll & Flap Authority", spec: "Articulated trailing section modifying effective camber for roll control." },
        ],
      };
    }

    _buildCubeSat() {
      const faces = [];
      const edges = [];
      const s = 0.68;

      function addBox(cx, cy, cz, sx, sy, sz, fill, stroke, lum, part, explodeVec) {
        const x0 = cx - sx / 2, x1 = cx + sx / 2;
        const y0 = cy - sy / 2, y1 = cy + sy / 2;
        const z0 = cz - sz / 2, z1 = cz + sz / 2;
        const quads = [
          [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
          [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
          [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
          [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
          [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
          [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
        ];
        for (const pts of quads) faces.push({ pts, fill, stroke, lum, part, explodeVec });
      }

      // 1U CubeSat main chassis
      addBox(0, 0, 0, s * 1.4, s * 1.4, s * 1.4, "rgba(30, 41, 59, 0.42)", "rgba(148, 163, 184, 0.92)", "rgba(226, 232, 240, 0.9)", "chassis", [0, 0, 0]);
      // Internal stacked PCBs (EPS, OBC, Comms)
      addBox(0, -0.22, 0, 0.72, 0.08, 0.72, "rgba(16, 185, 129, 0.58)", "rgba(52, 211, 153, 0.95)", "rgba(52, 211, 153, 1)", "avionics", [0, -0.78, 0]);
      addBox(0, 0.02, 0, 0.72, 0.08, 0.72, "rgba(245, 158, 11, 0.58)", "rgba(251, 191, 36, 0.95)", "rgba(251, 191, 36, 1)", "avionics", [0, 0.52, 0]);
      addBox(0, 0.25, 0, 0.72, 0.08, 0.72, "rgba(14, 165, 233, 0.58)", "rgba(56, 189, 248, 0.95)", "rgba(56, 189, 248, 1)", "avionics", [0, 0.95, 0]);

      // Deployable Solar Arrays (Left & Right wings)
      addBox(-1.18, 0, 0, 1.15, 0.04, 0.85, "rgba(37, 99, 235, 0.54)", "rgba(96, 165, 250, 0.95)", "rgba(96, 165, 250, 1)", "solar", [-0.72, 0, 0]);
      addBox(1.18, 0, 0, 1.15, 0.04, 0.85, "rgba(37, 99, 235, 0.54)", "rgba(96, 165, 250, 0.95)", "rgba(96, 165, 250, 1)", "solar", [0.72, 0, 0]);

      // UHF Dipole Antenna rods
      edges.push({ a: [0, -0.48, 0], b: [0.48, -1.06, 0.18], stroke: "rgba(244, 114, 182, 0.95)", part: "antenna", explodeVec: [0, -0.58, 0] });
      edges.push({ a: [0, -0.48, 0], b: [-0.48, -1.06, -0.18], stroke: "rgba(244, 114, 182, 0.95)", part: "antenna", explodeVec: [0, -0.58, 0] });

      return {
        label: "1U CubeSat Bus & Deployable Solar Arrays (Parallax × Lakshya)",
        subtitle: "Explode PC/104 avionics stack, deployable solar wings & UHF dipole comms",
        faces,
        edges,
        rotatingBlades: [],
        flowType: "orbital",
        subsystems: [
          { id: "chassis", name: "6061-T6 1U Frame", metric: "10×10×10 cm · 1.33 kg", spec: "CNC-machined anodized aluminum bus complying with Cal Poly CubeSat CDS." },
          { id: "avionics", name: "EPS / OBC / Comms Stack", metric: "3-Board PC/104 Bus", spec: "Electrical Power System, Flight Computer (STM32), and LoRa/UHF transceiver." },
          { id: "solar", name: "Deployable Solar Wings", metric: "Triple-Junction GaAs · 6.4W", spec: "Spring-hinged solar panels deploying post-P-POD orbital separation." },
          { id: "antenna", name: "UHF Dipole Telemetry", metric: "437 MHz Amateur Band", spec: "Burn-wire released tape-spring antenna transmitting beacon telemetry to SIT." },
        ],
      };
    }

    _offsetPt(pt, vec) {
      if (!vec || this.explode === 0) return pt;
      return [pt[0] + vec[0] * this.explode, pt[1] + vec[1] * this.explode, pt[2] + vec[2] * this.explode];
    }

    _project(pt) {
      let [x, y, z] = pt;
      const cy = Math.cos(this.rotY), sy = Math.sin(this.rotY);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const cx = Math.cos(this.rotX), sx = Math.sin(this.rotX);
      const y2 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;

      const fov = 4.6;
      const dist = 4.35 / this.zoom;
      const scale = (Math.min(this.w, this.h) * 0.41 * fov) / (dist + z2 + 2.1);
      return {
        x: this.w * 0.5 + x1 * scale,
        y: this.h * 0.55 + y2 * scale,
        z: z2,
      };
    }

    _rotateAroundZ(pt, ang) {
      const c = Math.cos(ang), s = Math.sin(ang);
      return [pt[0] * c - pt[1] * s, pt[0] * s + pt[1] * c, pt[2]];
    }

    _drawBackground() {
      const ctx = this.ctx;
      const grad = ctx.createLinearGradient(0, 0, 0, this.h);
      if (this.renderMode === "luminescence") {
        grad.addColorStop(0, "#030712");
        grad.addColorStop(1, "#090d24");
      } else {
        grad.addColorStop(0, "#09142A");
        grad.addColorStop(1, "#111C38");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.w, this.h);

      ctx.strokeStyle = this.renderMode === "luminescence" ? "rgba(56, 189, 248, 0.1)" : "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      const step = 28;
      for (let x = 0; x < this.w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.h);
        ctx.stroke();
      }
      for (let y = 0; y < this.h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(this.w, y);
        ctx.stroke();
      }
    }

    _drawAirflow(model) {
      if (!this.showAirflow) return;
      const ctx = this.ctx;
      const t = this.time;

      if (model.flowType === "axial") {
        for (let s = 0; s < 10; s++) {
          const ang = (s / 10) * Math.PI * 2;
          const phase = (t * 1.1 + s * 0.17) % 1;
          const z = -2.2 + phase * 4.4;
          const r = z < 0 ? 0.62 : Math.max(0.26, 0.62 - z * 0.22);
          const p1 = this._project([Math.cos(ang) * r, Math.sin(ang) * r, z - 0.28]);
          const p2 = this._project([Math.cos(ang) * r, Math.sin(ang) * r, z]);
          ctx.strokeStyle = z > 0.1 ? "rgba(251, 146, 60, 0.85)" : "rgba(34, 211, 238, 0.78)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      } else if (model.flowType === "airfoil") {
        const offsets = [-0.46, -0.26, 0.22, 0.44];
        for (let oi = 0; oi < offsets.length; oi++) {
          const y0 = offsets[oi];
          ctx.strokeStyle = y0 < 0 ? "rgba(34, 211, 238, 0.72)" : "rgba(196, 181, 253, 0.55)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i <= 22; i++) {
            const u = i / 22;
            const x = -1.9 + u * 3.8;
            const bump = Math.exp(-Math.pow((x + 0.1) / 0.85, 2)) * (y0 < 0 ? -0.28 : 0.08);
            const p = this._project([x, y0 + bump, 0]);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();

          const pu = (t * 0.55 + oi * 0.23) % 1;
          const px = -1.9 + pu * 3.8;
          const pbump = Math.exp(-Math.pow((px + 0.1) / 0.85, 2)) * (y0 < 0 ? -0.28 : 0.08);
          const dot = this._project([px, y0 + pbump, 0]);
          ctx.fillStyle = "#38BDF8";
          ctx.beginPath();
          ctx.arc(dot.x, dot.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const p = this._project([Math.cos(a) * 2.05, Math.sin(a) * 0.25, Math.sin(a) * 2.05]);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }

    _drawHUD(model) {
      const ctx = this.ctx;
      ctx.fillStyle = "rgba(248, 250, 252, 0.94)";
      ctx.font = "600 12px 'JetBrains Mono', ui-monospace, monospace";
      ctx.fillText(model.label.toUpperCase(), 16, 24);

      ctx.fillStyle = "rgba(148, 163, 184, 0.88)";
      ctx.font = "11px 'Inter', -apple-system, sans-serif";
      ctx.fillText(model.subtitle, 16, 42);

      const yawDeg = (((this.rotY * 180) / Math.PI) % 360 + 360) % 360;
      const modeName = this.renderMode === "luminescence" ? "LUMINESCENCE X-RAY" : this.renderMode === "wireframe" ? "CAD WIREFRAME" : "CAD SHADED";
      const focusLabel = this.activePart === "all" ? "ALL SUBSYSTEMS" : this.activePart.toUpperCase();
      const telemetry = `YAW ${yawDeg.toFixed(0)}°  |  EXPLODE ${Math.round(this.explode * 100)}%  |  FOCUS ${focusLabel}  |  ${modeName}`;
      ctx.fillStyle = this.renderMode === "luminescence" ? "#fde68a" : "rgba(56, 189, 248, 0.92)";
      ctx.font = "11px 'JetBrains Mono', ui-monospace, monospace";
      ctx.fillText(telemetry, 16, this.h - 14);
    }

    render() {
      const model = this.models[this.modelKey] || this.models.turbofan;
      this.time += 0.016;
      this.explode += (this.explodeTarget - this.explode) * 0.12;
      if (Math.abs(this.explode - this.explodeTarget) < 0.002) this.explode = this.explodeTarget;

      if (this.autoRotate && !this.dragging) {
        this.rotY += 0.0055;
      }

      this._drawBackground();

      const drawList = [];
      for (const f of model.faces) {
        const proj = f.pts.map((p) => this._project(this._offsetPt(p, f.explodeVec)));
        const avgZ = proj.reduce((acc, p) => acc + p.z, 0) / proj.length;
        drawList.push({ proj, avgZ, fill: f.fill, stroke: f.stroke, lum: f.lum, part: f.part });
      }

      const spin = this.time * 2.1;
      for (const b of model.rotatingBlades) {
        const proj = b.pts.map((p) => this._project(this._offsetPt(this._rotateAroundZ(p, spin), b.explodeVec)));
        const avgZ = proj.reduce((acc, p) => acc + p.z, 0) / proj.length;
        drawList.push({ proj, avgZ, fill: b.fill, stroke: b.stroke, lum: b.lum, part: b.part });
      }

      drawList.sort((a, b) => b.avgZ - a.avgZ);

      const ctx = this.ctx;
      const isLum = this.renderMode === "luminescence";
      for (const poly of drawList) {
        const isIsolated = this.activePart !== "all";
        const isSelected = !isIsolated || poly.part === this.activePart;
        ctx.save();
        ctx.globalAlpha = isSelected ? 1 : 0.14;
        if (isLum && isSelected) {
          ctx.shadowColor = poly.lum || poly.stroke;
          ctx.shadowBlur = 10;
        }
        ctx.beginPath();
        poly.proj.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        if (this.renderMode === "shaded") {
          ctx.fillStyle = poly.fill;
          ctx.fill();
        } else if (isLum) {
          ctx.fillStyle = isSelected ? "rgba(14, 165, 233, 0.1)" : "rgba(15, 23, 42, 0.04)";
          ctx.fill();
        }
        ctx.strokeStyle = isLum ? poly.lum || poly.stroke : poly.stroke;
        ctx.lineWidth = isSelected && isIsolated ? 1.7 : this.wireframe || isLum ? 1.25 : 0.95;
        ctx.stroke();
        ctx.restore();
      }

      for (const e of model.edges) {
        const isSelected = this.activePart === "all" || e.part === this.activePart;
        const p1 = this._project(this._offsetPt(e.a, e.explodeVec));
        const p2 = this._project(this._offsetPt(e.b, e.explodeVec));
        ctx.save();
        ctx.globalAlpha = isSelected ? 1 : 0.18;
        ctx.strokeStyle = e.stroke;
        ctx.lineWidth = isSelected && this.activePart !== "all" ? 2.4 : 1.6;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      }

      this._drawAirflow(model);
      this._drawHUD(model);

      this.rafId = requestAnimationFrame(() => this.render());
    }

    start() {
      if (!this.rafId) this.render();
    }
  }

  global.AerospaceViewer3D = AerospaceViewer3D;
})(window);
