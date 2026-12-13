/**
 * Aero Parallax — Photorealistic WebGL Three.js PBR Aerospace Studio
 * Powered by Three.js r147 (local vendor bundle) + Shot Director Guided Camera Tours.
 * Features:
 *  - Procedural PMREM Studio Softbox Reflections (brushed titanium, anodized Al, GaAs solar cells)
 *  - Multi-Part Exploded-View Assembly Separation & Clickable Subsystem Isolation
 *  - 3 Lighting / Render Modes: Photoreal PBR, CAD Wireframe, Luminescence X-Ray
 *  - 4 Directed Documentary Camera Shots per Assembly (Shot Director Choreography)
 */
(function (global) {
  "use strict";

  const SHOT_LISTS = {
    turbofan: [
      {
        code: "SHOT 01 · ESTABLISHING ORBIT",
        title: "High-Bypass Turbofan Architecture",
        caption: "Cutaway composite nacelle reveals concentric bypass and core propulsion ducts engineered for modern commercial transport efficiency.",
        yaw: -0.68, pitch: 0.26, dist: 5.1, explode: 0.0, part: "all", duration: 4.8,
      },
      {
        code: "SHOT 02 · DOLLY-IN · ROTOR",
        title: "Titanium Intake Fan Assembly",
        caption: "Sixteen twisted Ti-6Al-4V fan blades accelerate high-mass bypass air, generating approximately 75% of total cruise thrust.",
        yaw: -0.28, pitch: 0.14, dist: 3.6, explode: 0.32, part: "fan", duration: 4.8,
      },
      {
        code: "SHOT 03 · EXPLODED CUTAWAY",
        title: "Axial Compressor & Annular Combustor",
        caption: "Multi-stage compressor rotors raise core pressure 32:1 before continuous ignition inside the 1,650 K annular combustion chamber.",
        yaw: -1.18, pitch: 0.28, dist: 5.5, explode: 0.92, part: "combustor", duration: 5.2,
      },
      {
        code: "SHOT 04 · HERO PULL-BACK",
        title: "Convergent Exhaust Nozzle & Core Flow",
        caption: "High-enthalpy gases expand through the Inconel exhaust cone while bypass airflow merges smoothly around the core jet.",
        yaw: 0.72, pitch: 0.22, dist: 4.8, explode: 0.25, part: "nozzle", duration: 4.8,
      },
    ],
    airfoil: [
      {
        code: "SHOT 01 · ESTABLISHING PROFILE",
        title: "NACA 2412 Cambered Wing Section",
        caption: "Classic 2% maximum camber at 40% chord with 12% thickness—widely used on student RC trainers and general aviation aircraft.",
        yaw: -0.45, pitch: 0.24, dist: 4.8, explode: 0.0, part: "all", duration: 4.6,
      },
      {
        code: "SHOT 02 · LOW-ANGLE TRACK",
        title: "Upper Suction Surface & Circulation",
        caption: "Curved upper skin accelerates freestream flow, creating the low-pressure suction zone responsible for two-thirds of wing lift.",
        yaw: -0.18, pitch: 0.42, dist: 3.9, explode: 0.28, part: "upper_skin", duration: 4.6,
      },
      {
        code: "SHOT 03 · EXPLODED STRUCTURAL",
        title: "Quarter-Chord Load Spar & Airfoil Ribs",
        caption: "Internal I-beam primary spar at 0.25c carries bending moments while contoured ribs maintain precise aerodynamic profile under load.",
        yaw: -0.92, pitch: 0.32, dist: 5.2, explode: 0.9, part: "spar", duration: 5.0,
      },
      {
        code: "SHOT 04 · TRAILING EDGE FOCUS",
        title: "Articulated Aileron Control Surface",
        caption: "Deflecting the hinged trailing edge alters local camber and lift distribution to deliver responsive roll authority.",
        yaw: 0.62, pitch: 0.22, dist: 4.2, explode: 0.35, part: "aileron", duration: 4.6,
      },
    ],
    cubesat: [
      {
        code: "SHOT 01 · ORBITAL ESTABLISHING",
        title: "1U CubeSat Engineering Bus (10×10×10 cm)",
        caption: "Standardized 1.33 kg nanosatellite platform co-developed by Aero Parallax and Srinivas Lakshya Innovation Centre.",
        yaw: -0.62, pitch: 0.34, dist: 4.7, explode: 0.0, part: "all", duration: 4.6,
      },
      {
        code: "SHOT 02 · LATERAL PAN",
        title: "Deployable Triple-Junction Solar Wings",
        caption: "Spring-hinged GaAs photovoltaic arrays deploy immediately after orbital separation, supplying 6.4 W peak bus power.",
        yaw: -0.14, pitch: 0.48, dist: 4.1, explode: 0.38, part: "solar", duration: 4.6,
      },
      {
        code: "SHOT 03 · EXPLODED AVIONICS",
        title: "Stacked PC/104 EPS, OBC & Comms Bus",
        caption: "Modular internal stack separates electrical power regulation, STM32 flight computer, and 437 MHz LoRa/UHF transceiver boards.",
        yaw: -1.05, pitch: 0.28, dist: 5.1, explode: 0.95, part: "avionics", duration: 5.2,
      },
      {
        code: "SHOT 04 · TELEMETRY REVEAL",
        title: "UHF Dipole Beacon & Orbital Downlink",
        caption: "Burn-wire released tape-spring dipole transmits attitude, thermal, and battery telemetry packets to SIT's ground station.",
        yaw: 0.55, pitch: 0.16, dist: 4.2, explode: 0.22, part: "antenna", duration: 4.6,
      },
    ],
  };

  const SUBSYSTEMS_META = {
    turbofan: [
      { id: "fan", name: "Intake Fan Rotor", metric: "16 Ti-6Al-4V Blades · BPR 9:1", spec: "Accelerates high-mass bypass air generating ~75% of net cruise thrust." },
      { id: "nacelle", name: "Acoustic Nacelle Cowl", metric: "Composite Cutaway Shell", spec: "Aerodynamic intake lip and sound-attenuating bypass duct housing." },
      { id: "compressor", name: "Axial Compressor", metric: "Pressure Ratio 32:1", spec: "Multi-stage rotor/stator stages compressing core airflow prior to ignition." },
      { id: "combustor", name: "Annular Combustor", metric: "TIT ~1,650 K", spec: "Continuous constant-pressure fuel-air combustion chamber driving the turbine." },
      { id: "nozzle", name: "Exhaust Core Nozzle", metric: "Mach 0.88 Exit Jet", spec: "Convergent Inconel exhaust cone accelerating core gases for residual thrust." },
    ],
    airfoil: [
      { id: "upper_skin", name: "Upper Suction Skin", metric: "2% Camber @ 40%c", spec: "Generates low-pressure acceleration zone providing ~65% of wing lift." },
      { id: "lower_skin", name: "Lower Compression Skin", metric: "12% Thickness Ratio", spec: "Carries positive aerodynamic pressure and tensile bending loads." },
      { id: "spar", name: "Primary Spar & Ribs", metric: "Quarter-Chord (0.25c)", spec: "Spanwise I-beam spar and 5 contoured ribs resisting bending & torsional shear." },
      { id: "aileron", name: "Trailing Aileron", metric: "Roll & Flap Authority", spec: "Articulated trailing control surface modifying effective camber for roll control." },
    ],
    cubesat: [
      { id: "chassis", name: "6061-T6 1U Frame", metric: "10×10×10 cm · 1.33 kg", spec: "CNC-machined anodized aluminum rails complying with Cal Poly CubeSat CDS." },
      { id: "avionics", name: "EPS / OBC / Comms Stack", metric: "3-Board PC/104 Bus", spec: "Electrical Power System, Flight Computer (STM32), and LoRa/UHF transceiver." },
      { id: "solar", name: "Deployable Solar Wings", metric: "Triple-Junction GaAs · 6.4 W", spec: "Spring-hinged solar panels deploying post-P-POD orbital separation." },
      { id: "antenna", name: "UHF Dipole Telemetry", metric: "437 MHz Amateur Band", spec: "Burn-wire released tape-spring antenna transmitting beacon packets to SIT." },
    ],
  };

  function createSolarPanelTexture(THREE) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#0b1e4d";
    g.fillRect(0, 0, 256, 256);

    // Individual GaAs cells with silver collector fingers
    const rows = 4;
    const cols = 4;
    const cw = 256 / cols;
    const ch = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cw + 3;
        const y = r * ch + 3;
        const grad = g.createLinearGradient(x, y, x + cw, y + ch);
        grad.addColorStop(0, "#12327a");
        grad.addColorStop(0.5, "#1d4ed8");
        grad.addColorStop(1, "#0f2966");
        g.fillStyle = grad;
        g.fillRect(x, y, cw - 6, ch - 6);
        g.strokeStyle = "rgba(191, 219, 254, 0.55)";
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 0.5, cw - 7, ch - 7);
        // Fine micro-grid lines
        g.strokeStyle = "rgba(147, 197, 253, 0.25)";
        for (let k = 1; k < 4; k++) {
          g.beginPath();
          g.moveTo(x + (cw - 6) * (k / 4), y);
          g.lineTo(x + (cw - 6) * (k / 4), y + ch - 6);
          g.stroke();
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createStudioEnvironment(THREE, renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x091326);

    // Overhead cool white softbox panel
    const topPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide })
    );
    topPanel.position.set(0, 9, 0);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    // Key sky-cyan side softbox
    const leftPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    leftPanel.position.set(-10, 3, 5);
    leftPanel.lookAt(0, 0, 0);
    envScene.add(leftPanel);

    // Warm aerospace gold rim softbox
    const rightPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 7),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide })
    );
    rightPanel.position.set(10, 2, -5);
    rightPanel.lookAt(0, 0, 0);
    envScene.add(rightPanel);

    // Subtle deep cobalt ground bounce
    const botPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    botPanel.position.set(0, -8, 0);
    botPanel.rotation.x = -Math.PI / 2;
    envScene.add(botPanel);

    const envRT = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return envRT;
  }

  class AerospaceViewerPBR {
    constructor(canvas, options = {}) {
      const THREE = global.THREE;
      if (!THREE) throw new Error("Three.js not loaded");
      this.THREE = THREE;
      this.canvas = canvas;
      this.modelKey = options.modelKey || "turbofan";
      this.renderMode = options.renderMode || "shaded"; // 'shaded' | 'wireframe' | 'luminescence'
      this.showAirflow = true;
      this.autoRotate = true;
      this.onTourUpdate = options.onTourUpdate || null;

      this.explode = 0;
      this.explodeTarget = 0;
      this.activePart = "all";

      this.yaw = -0.62;
      this.pitch = 0.28;
      this.dist = 4.9;
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this.targetDist = this.dist;

      this.tourActive = false;
      this.tourIndex = 0;
      this.tourElapsed = 0;

      this.time = 0;
      this.dragging = false;
      this.lastX = 0;
      this.lastY = 0;
      this.rafId = null;

      // WebGLRenderer with Filmic Tone Mapping
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.18;
      this.renderer.outputEncoding = THREE.sRGBEncoding;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x061024);
      this.scene.fog = new THREE.FogExp2(0x061024, 0.045);

      this.envRT = createStudioEnvironment(THREE, this.renderer);
      this.scene.environment = this.envRT.texture;

      this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);

      // Studio 3-Point Aerospace Lighting
      this.hemiLight = new THREE.HemisphereLight(0xbfe8ff, 0x0f172a, 0.75);
      this.scene.add(this.hemiLight);

      this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
      this.keyLight.position.set(5, 7, 6);
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
      this.rimLight.position.set(-6, 3, -5);
      this.scene.add(this.rimLight);

      this.warmRim = new THREE.PointLight(0xfbbf24, 1.35, 16);
      this.warmRim.position.set(4, -2, -4);
      this.scene.add(this.warmRim);

      // Studio Scale Reference Floor Grid (Shot Director geography anchor)
      this.floorGrid = new THREE.GridHelper(14, 28, 0x1e40af, 0x1e293b);
      this.floorGrid.position.y = -1.62;
      this.floorGrid.material.opacity = 0.36;
      this.floorGrid.material.transparent = true;
      this.scene.add(this.floorGrid);

      // Build all 3 high-detail PBR assemblies
      this.assemblies = {
        turbofan: this._buildTurbofan(),
        airfoil: this._buildAirfoil(),
        cubesat: this._buildCubeSat(),
      };
      this.rootGroup = new THREE.Group();
      this.scene.add(this.rootGroup);
      this._mountActiveAssembly();

      this._bindEvents();
      this._resize();
      this._applyRenderStyle();
      this._loop();
    }

    get engineName() {
      return "WebGL PBR";
    }

    getSubsystems() {
      return SUBSYSTEMS_META[this.modelKey] || [];
    }

    getShots() {
      return SHOT_LISTS[this.modelKey] || [];
    }

    setModel(key) {
      if (!this.assemblies[key]) return;
      this.stopGuidedTour();
      this.modelKey = key;
      this.activePart = "all";
      this.targetYaw = key === "airfoil" ? -0.45 : -0.62;
      this.targetPitch = key === "airfoil" ? 0.24 : 0.3;
      this.targetDist = 4.9;
      this._mountActiveAssembly();
      this._applyRenderStyle();
    }

    setRenderMode(mode) {
      if (["shaded", "wireframe", "luminescence"].includes(mode)) {
        this.renderMode = mode;
        this.scene.background = new this.THREE.Color(mode === "luminescence" ? 0x020612 : 0x061024);
        this._applyRenderStyle();
      }
    }

    setWireframe(flag) {
      this.setRenderMode(flag ? "wireframe" : "shaded");
    }

    setAirflow(flag) {
      this.showAirflow = Boolean(flag);
      const asm = this.assemblies[this.modelKey];
      if (asm && asm.airflowGroup) asm.airflowGroup.visible = this.showAirflow;
    }

    setExplode(val) {
      this.explodeTarget = Math.max(0, Math.min(1, Number(val) || 0));
    }

    setActivePart(partId) {
      this.activePart = partId || "all";
      this._applyRenderStyle();
    }

    adjustZoom(delta) {
      this.stopGuidedTour();
      this.targetDist = Math.max(2.7, Math.min(8.2, this.targetDist - delta * 2.2));
    }

    startGuidedTour(startIdx = 0) {
      const shots = this.getShots();
      if (!shots.length) return;
      this.tourActive = true;
      this.autoRotate = false;
      this.goToShot(startIdx);
    }

    goToShot(idx) {
      const shots = this.getShots();
      if (!shots.length) return;
      this.tourIndex = ((idx % shots.length) + shots.length) % shots.length;
      this.tourElapsed = 0;
      const s = shots[this.tourIndex];
      this.targetYaw = s.yaw;
      this.targetPitch = s.pitch;
      this.targetDist = s.dist;
      this.explodeTarget = s.explode;
      this.activePart = s.part;
      this._applyRenderStyle();
      if (typeof this.onTourUpdate === "function") {
        this.onTourUpdate({
          active: this.tourActive,
          index: this.tourIndex,
          total: shots.length,
          shot: s,
        });
      }
    }

    stopGuidedTour() {
      if (!this.tourActive) return;
      this.tourActive = false;
      if (typeof this.onTourUpdate === "function") {
        this.onTourUpdate({ active: false, index: this.tourIndex, total: this.getShots().length, shot: null });
      }
    }

    _mountActiveAssembly() {
      while (this.rootGroup.children.length) {
        this.rootGroup.remove(this.rootGroup.children[0]);
      }
      const asm = this.assemblies[this.modelKey];
      if (asm) {
        this.rootGroup.add(asm.group);
        if (asm.airflowGroup) asm.airflowGroup.visible = this.showAirflow;
      }
    }

    _registerPart(partGroup, partId, explodeVec, basePos = [0, 0, 0]) {
      partGroup.userData.partId = partId;
      partGroup.userData.explodeVec = explodeVec;
      partGroup.userData.basePos = basePos;
      partGroup.position.set(basePos[0], basePos[1], basePos[2]);
      return partGroup;
    }

    _buildTurbofan() {
      const THREE = this.THREE;
      const group = new THREE.Group();
      const parts = [];

      // 1. Cutaway Composite Nacelle Cowl (245° arc)
      const nacelleGrp = this._registerPart(new THREE.Group(), "nacelle", [0, 0.72, 0]);
      const cowlPts = [
        new THREE.Vector2(0.88, -1.75),
        new THREE.Vector2(1.02, -1.42),
        new THREE.Vector2(1.12, -0.78),
        new THREE.Vector2(1.08, 0.1),
        new THREE.Vector2(0.9, 0.92),
        new THREE.Vector2(0.64, 1.48),
      ];
      const cowlGeo = new THREE.LatheGeometry(cowlPts, 36, -0.45, Math.PI * 1.42);
      cowlGeo.rotateX(Math.PI / 2);
      const cowlMat = new THREE.MeshStandardMaterial({
        color: 0x3b2f6e,
        metalness: 0.76,
        roughness: 0.28,
        side: THREE.DoubleSide,
      });
      nacelleGrp.add(new THREE.Mesh(cowlGeo, cowlMat));

      // Intake metallic silver lip ring (matching cutaway)
      const lipGeo = new THREE.TorusGeometry(0.95, 0.045, 14, 36, Math.PI * 1.42);
      lipGeo.rotateZ(-0.45 + Math.PI / 2);
      const lipMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.94, roughness: 0.16 });
      const lipMesh = new THREE.Mesh(lipGeo, lipMat);
      lipMesh.position.z = -1.72;
      nacelleGrp.add(lipMesh);
      group.add(nacelleGrp);
      parts.push(nacelleGrp);

      // 2. Titanium 16-Blade Intake Fan Rotor (spins continuously!)
      const fanGrp = this._registerPart(new THREE.Group(), "fan", [0, 0, -1.05]);
      const rotorHub = new THREE.Group();
      const spinnerGeo = new THREE.ConeGeometry(0.27, 0.56, 28);
      spinnerGeo.rotateX(-Math.PI / 2);
      const spinnerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.2 });
      const spinner = new THREE.Mesh(spinnerGeo, spinnerMat);
      spinner.position.z = -1.52;
      rotorHub.add(spinner);

      const bladeGeo = new THREE.BoxGeometry(0.14, 0.74, 0.028);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, metalness: 0.92, roughness: 0.18 });
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.rotation.z = ang;
        const b = new THREE.Mesh(bladeGeo, bladeMat.clone());
        b.position.set(0, 0.56, -1.22);
        b.rotation.y = 0.42;
        pivot.add(b);
        rotorHub.add(pivot);
      }
      fanGrp.add(rotorHub);
      group.add(fanGrp);
      parts.push(fanGrp);

      // 3. Axial Compressor Core & Central Shaft
      const compGrp = this._registerPart(new THREE.Group(), "compressor", [0, 0, -0.35]);
      const shaftGeo = new THREE.CylinderGeometry(0.12, 0.12, 3.25, 20);
      shaftGeo.rotateX(Math.PI / 2);
      compGrp.add(new THREE.Mesh(shaftGeo, new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.2 })));

      for (let st = 0; st < 4; st++) {
        const z = -0.92 + st * 0.22;
        const r = 0.52 - st * 0.03;
        const disk = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r, 0.09, 28),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.88, roughness: 0.22 })
        );
        disk.rotation.x = Math.PI / 2;
        disk.position.z = z;
        compGrp.add(disk);
      }
      group.add(compGrp);
      parts.push(compGrp);

      // 4. Glowing Annular Combustion Chamber
      const combGrp = this._registerPart(new THREE.Group(), "combustor", [0, 0, 0.35]);
      const combGeo = new THREE.CylinderGeometry(0.45, 0.48, 0.68, 28);
      combGeo.rotateX(Math.PI / 2);
      const combMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.65,
        metalness: 0.65,
        roughness: 0.32,
      });
      const combMesh = new THREE.Mesh(combGeo, combMat);
      combMesh.position.z = 0.28;
      combGrp.add(combMesh);

      const coreLight = new THREE.PointLight(0xf97316, 1.5, 4);
      coreLight.position.set(0, 0, 0.28);
      combGrp.add(coreLight);
      group.add(combGrp);
      parts.push(combGrp);

      // 5. Inconel Exhaust Core Nozzle Cone
      const nozGrp = this._registerPart(new THREE.Group(), "nozzle", [0, 0, 1.05]);
      const nozGeo = new THREE.CylinderGeometry(0.24, 0.44, 0.85, 28, 1, true);
      nozGeo.rotateX(Math.PI / 2);
      const nozMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        metalness: 0.9,
        roughness: 0.28,
        side: THREE.DoubleSide,
      });
      const nozMesh = new THREE.Mesh(nozGeo, nozMat);
      nozMesh.position.z = 1.05;
      nozGrp.add(nozMesh);

      const plugGeo = new THREE.ConeGeometry(0.22, 0.72, 24);
      plugGeo.rotateX(Math.PI / 2);
      const plugMesh = new THREE.Mesh(plugGeo, new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.92, roughness: 0.22 }));
      plugMesh.position.z = 1.56;
      nozGrp.add(plugMesh);
      group.add(nozGrp);
      parts.push(nozGrp);

      // Animated 3D Axial Airflow Stream Capsules
      const airflowGroup = new THREE.Group();
      const flowTokens = [];
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.015, 0.015, 0.34, 6),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 })
        );
        m.rotation.x = Math.PI / 2;
        airflowGroup.add(m);
        flowTokens.push({ mesh: m, ang, phase: i / 18 });
      }
      group.add(airflowGroup);

      return { group, parts, airflowGroup, flowTokens, rotorHub, type: "turbofan" };
    }

    _buildAirfoil() {
      const THREE = this.THREE;
      const group = new THREE.Group();
      const parts = [];

      // Accurate NACA 2412 coordinates
      const m = 0.02, p = 0.4, t = 0.12, n = 26, chord = 2.8;
      const upperPts = [];
      const lowerPts = [];
      for (let i = 0; i <= n; i++) {
        const beta = (i / n) * Math.PI;
        const x = 0.5 * (1 - Math.cos(beta));
        const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * Math.pow(x, 4));
        const yc = x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
        const dyc = x < p ? ((2 * m) / (p * p)) * (p - x) : ((2 * m) / ((1 - p) * (1 - p))) * (p - x);
        const th = Math.atan(dyc);
        const ox = (x - 0.48) * chord;
        upperPts.push(new THREE.Vector2(ox - yt * Math.sin(th) * chord, (yc + yt * Math.cos(th)) * chord));
        lowerPts.push(new THREE.Vector2(ox + yt * Math.sin(th) * chord, (yc - yt * Math.cos(th)) * chord));
      }

      // 1. Upper Suction Skin (Main Box 0..75% chord)
      const upShape = new THREE.Shape();
      const splitIdx = Math.floor(n * 0.72);
      upShape.moveTo(upperPts[0].x, upperPts[0].y);
      for (let i = 1; i <= splitIdx; i++) upShape.lineTo(upperPts[i].x, upperPts[i].y);
      upShape.lineTo(upperPts[splitIdx].x, 0.01);
      upShape.lineTo(upperPts[0].x, 0.0);
      const upGeo = new THREE.ExtrudeGeometry(upShape, { depth: 2.3, bevelEnabled: false });
      upGeo.translate(0, 0, -1.15);
      const upGrp = this._registerPart(new THREE.Group(), "upper_skin", [0, 0.58, 0]);
      upGrp.add(new THREE.Mesh(upGeo, new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.78, roughness: 0.24 })));
      group.add(upGrp);
      parts.push(upGrp);

      // 2. Lower Compression Skin
      const loShape = new THREE.Shape();
      loShape.moveTo(lowerPts[0].x, 0);
      loShape.lineTo(lowerPts[splitIdx].x, 0.01);
      for (let i = splitIdx; i >= 0; i--) loShape.lineTo(lowerPts[i].x, lowerPts[i].y);
      const loGeo = new THREE.ExtrudeGeometry(loShape, { depth: 2.3, bevelEnabled: false });
      loGeo.translate(0, 0, -1.15);
      const loGrp = this._registerPart(new THREE.Group(), "lower_skin", [0, -0.58, 0]);
      loGrp.add(new THREE.Mesh(loGeo, new THREE.MeshStandardMaterial({ color: 0x6366f1, metalness: 0.75, roughness: 0.3 })));
      group.add(loGrp);
      parts.push(loGrp);

      // 3. Primary Load Spar & 5 Internal Ribs (revealed beautifully on Exploded View!)
      const sparGrp = this._registerPart(new THREE.Group(), "spar", [0, 0, -0.55]);
      const sparMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 });
      const sparBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 2.55), sparMat);
      sparBeam.position.set(-0.56, 0.02, 0);
      sparGrp.add(sparBeam);

      const ribShape = new THREE.Shape();
      ribShape.moveTo(upperPts[0].x, upperPts[0].y);
      for (let i = 1; i <= splitIdx; i++) ribShape.lineTo(upperPts[i].x, upperPts[i].y);
      for (let i = splitIdx; i >= 0; i--) ribShape.lineTo(lowerPts[i].x, lowerPts[i].y);
      const ribGeo = new THREE.ExtrudeGeometry(ribShape, { depth: 0.04, bevelEnabled: false });
      for (let rz = -1.0; rz <= 1.01; rz += 0.5) {
        const rib = new THREE.Mesh(ribGeo, new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.26 }));
        rib.position.z = rz - 0.02;
        sparGrp.add(rib);
      }
      group.add(sparGrp);
      parts.push(sparGrp);

      // 4. Trailing Aileron Control Surface
      const ailShape = new THREE.Shape();
      ailShape.moveTo(upperPts[splitIdx].x, upperPts[splitIdx].y);
      for (let i = splitIdx + 1; i <= n; i++) ailShape.lineTo(upperPts[i].x, upperPts[i].y);
      for (let i = n; i >= splitIdx; i--) ailShape.lineTo(lowerPts[i].x, lowerPts[i].y);
      const ailGeo = new THREE.ExtrudeGeometry(ailShape, { depth: 2.26, bevelEnabled: false });
      ailGeo.translate(0, 0, -1.13);
      const ailGrp = this._registerPart(new THREE.Group(), "aileron", [0.68, -0.06, 0]);
      ailGrp.add(new THREE.Mesh(ailGeo, new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.8, roughness: 0.25 })));
      group.add(ailGrp);
      parts.push(ailGrp);

      // Animated 3D Streamline Tracer Ribbons
      const airflowGroup = new THREE.Group();
      const flowTokens = [];
      for (let i = 0; i < 16; i++) {
        const isUp = i % 2 === 0;
        const z = -0.9 + ((i % 4) / 3) * 1.8;
        const mDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 8, 8),
          new THREE.MeshBasicMaterial({ color: isUp ? 0x38bdf8 : 0xa78bfa })
        );
        airflowGroup.add(mDot);
        flowTokens.push({ mesh: mDot, isUp, z, phase: i / 16 });
      }
      group.add(airflowGroup);

      return { group, parts, airflowGroup, flowTokens, type: "airfoil" };
    }

    _buildCubeSat() {
      const THREE = this.THREE;
      const group = new THREE.Group();
      const parts = [];

      // 1. 6061-T6 1U Structural Rail Chassis
      const chassisGrp = this._registerPart(new THREE.Group(), "chassis", [0, 0, 0]);
      const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.2 });
      const s = 1.05;
      const rThick = 0.08;
      // 4 vertical corner rails
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(rThick, s, rThick), railMat);
          rail.position.set(sx * (s / 2), 0, sz * (s / 2));
          chassisGrp.add(rail);
        }
      }
      // Top & bottom perimeter frames
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(s + rThick, rThick, rThick), railMat);
          bar.position.set(0, sy * (s / 2), sz * (s / 2));
          chassisGrp.add(bar);
        }
        for (const sx of [-1, 1]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(rThick, rThick, s), railMat);
          bar.position.set(sx * (s / 2), sy * (s / 2), 0);
          chassisGrp.add(bar);
        }
      }
      // Translucent side enclosure panels
      const bodyCore = new THREE.Mesh(
        new THREE.BoxGeometry(s - 0.08, s - 0.08, s - 0.08),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.35, transparent: true, opacity: 0.42 })
      );
      chassisGrp.add(bodyCore);
      group.add(chassisGrp);
      parts.push(chassisGrp);

      // 2. Internal Stacked PC/104 Avionics Boards (EPS, OBC, Comms)
      const avGrp = this._registerPart(new THREE.Group(), "avionics", [0, 0.92, 0]);
      const boards = [
        { y: -0.26, col: 0x10b981 }, // EPS Power
        { y: 0.0, col: 0xf59e0b },   // OBC Flight Computer
        { y: 0.26, col: 0x0ea5e9 },  // Comms Transceiver
      ];
      boards.forEach((b) => {
        const pcb = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.055, 0.84),
          new THREE.MeshStandardMaterial({ color: b.col, metalness: 0.45, roughness: 0.35 })
        );
        pcb.position.y = b.y;
        avGrp.add(pcb);
        const ic = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.04, 0.24),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 })
        );
        ic.position.set(0, b.y + 0.045, 0);
        avGrp.add(ic);
      });
      group.add(avGrp);
      parts.push(avGrp);

      // 3. Deployable GaAs Photovoltaic Solar Array Wings
      const solarGrp = this._registerPart(new THREE.Group(), "solar", [0, 0, 0]);
      const solarTex = createSolarPanelTexture(THREE);
      const solarMat = new THREE.MeshPhysicalMaterial({
        map: solarTex,
        metalness: 0.55,
        roughness: 0.16,
        clearcoat: 0.88,
        clearcoatRoughness: 0.12,
      });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.22 });

      const leftWing = this._registerPart(new THREE.Group(), "solar", [-0.75, 0, 0]);
      const lwPanel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.036, 0.92), solarMat);
      lwPanel.position.set(-1.26, 0, 0);
      leftWing.add(lwPanel);
      const lwHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 10), frameMat);
      lwHinge.rotation.x = Math.PI / 2;
      lwHinge.position.set(-0.58, 0, 0);
      leftWing.add(lwHinge);

      const rightWing = this._registerPart(new THREE.Group(), "solar", [0.75, 0, 0]);
      const rwPanel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.036, 0.92), solarMat);
      rwPanel.position.set(1.26, 0, 0);
      rightWing.add(rwPanel);
      const rwHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 10), frameMat);
      rwHinge.rotation.x = Math.PI / 2;
      rwHinge.position.set(0.58, 0, 0);
      rightWing.add(rwHinge);

      solarGrp.add(leftWing, rightWing);
      group.add(solarGrp);
      parts.push(leftWing, rightWing);

      // 4. UHF Dipole Telemetry Antenna & Beacon
      const antGrp = this._registerPart(new THREE.Group(), "antenna", [0, 0.72, 0]);
      const antMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, metalness: 0.88, roughness: 0.2, emissive: 0xbe185d, emissiveIntensity: 0.35 });
      const rod1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.98, 10), antMat);
      rod1.position.set(0.28, 0.92, 0.12);
      rod1.rotation.z = -0.45;
      const rod2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.98, 10), antMat);
      rod2.position.set(-0.28, 0.92, -0.12);
      rod2.rotation.z = 0.45;
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      beacon.position.set(0, 0.56, 0);
      antGrp.add(rod1, rod2, beacon);
      group.add(antGrp);
      parts.push(antGrp);

      // Orbital LEO Ring & Satellite Beacon Flow
      const airflowGroup = new THREE.Group();
      const ringGeo = new THREE.TorusGeometry(2.25, 0.01, 8, 64);
      ringGeo.rotateX(Math.PI / 2 + 0.18);
      airflowGroup.add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 })));
      const satDot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
      airflowGroup.add(satDot);
      group.add(airflowGroup);

      return { group, parts, airflowGroup, satDot, type: "cubesat" };
    }

    _applyRenderStyle() {
      const asm = this.assemblies[this.modelKey];
      if (!asm) return;
      const isWire = this.renderMode === "wireframe";
      const isLum = this.renderMode === "luminescence";
      const isolated = this.activePart !== "all";

      asm.parts.forEach((pGrp) => {
        const pid = pGrp.userData.partId;
        const selected = !isolated || pid === this.activePart;
        pGrp.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return;
          const mat = obj.material;
          if (!mat.userData._orig) {
            mat.userData._orig = {
              opacity: mat.opacity !== undefined ? mat.opacity : 1,
              transparent: Boolean(mat.transparent),
              emissiveIntensity: mat.emissiveIntensity || 0,
              emissiveHex: mat.emissive ? mat.emissive.getHex() : 0x000000,
            };
          }
          const orig = mat.userData._orig;
          mat.wireframe = isWire || isLum;
          if (selected) {
            mat.transparent = orig.transparent || isLum;
            mat.opacity = isLum ? 0.92 : orig.opacity;
            if (mat.emissive) {
              if (isLum) {
                mat.emissive.setHex(mat.color ? mat.color.getHex() : 0x38bdf8);
                mat.emissiveIntensity = 0.85;
              } else if (isolated) {
                mat.emissive.setHex(mat.color ? mat.color.getHex() : 0x38bdf8);
                mat.emissiveIntensity = Math.max(orig.emissiveIntensity, 0.25);
              } else {
                mat.emissive.setHex(orig.emissiveHex);
                mat.emissiveIntensity = orig.emissiveIntensity;
              }
            }
          } else {
            mat.transparent = true;
            mat.opacity = 0.14;
            if (mat.emissive) mat.emissiveIntensity = 0;
          }
          mat.needsUpdate = true;
        });
      });
    }

    _bindEvents() {
      this._onResize = () => this._resize();
      window.addEventListener("resize", this._onResize);

      this.canvas.addEventListener("pointerdown", (e) => {
        this.dragging = true;
        this.autoRotate = false;
        this.stopGuidedTour();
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
        this.targetYaw -= dx * 0.009;
        this.targetPitch = Math.max(-1.05, Math.min(1.15, this.targetPitch + dy * 0.008));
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
          this.stopGuidedTour();
          this.targetDist = Math.max(2.7, Math.min(8.2, this.targetDist + (e.deltaY > 0 ? 0.3 : -0.3)));
        },
        { passive: false }
      );
    }

    _resize() {
      const parent = this.canvas.parentElement;
      const w = Math.max(320, Math.floor((parent && parent.clientWidth) || 720));
      const h = Math.max(300, Math.floor((parent && parent.clientHeight) || 400));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    _loop() {
      const dt = 0.016;
      this.time += dt;

      // Shot Director Guided Tour Clock
      if (this.tourActive) {
        const shots = this.getShots();
        const cur = shots[this.tourIndex];
        if (cur) {
          this.tourElapsed += dt;
          // Gentle subtle director drift during each shot
          this.targetYaw += 0.0018;
          if (this.tourElapsed >= cur.duration) {
            this.goToShot(this.tourIndex + 1);
          }
        }
      } else if (this.autoRotate && !this.dragging) {
        this.targetYaw += 0.0045;
      }

      // Smooth cubic-like camera & explode damping
      this.yaw += (this.targetYaw - this.yaw) * 0.08;
      this.pitch += (this.targetPitch - this.pitch) * 0.08;
      this.dist += (this.targetDist - this.dist) * 0.08;
      this.explode += (this.explodeTarget - this.explode) * 0.1;

      const cx = Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist;
      const cy = Math.sin(this.pitch) * this.dist;
      const cz = Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 0, 0);

      // Update active assembly parts & dynamic animations
      const asm = this.assemblies[this.modelKey];
      if (asm) {
        asm.parts.forEach((pGrp) => {
          const [bx, by, bz] = pGrp.userData.basePos || [0, 0, 0];
          const [ex, ey, ez] = pGrp.userData.explodeVec || [0, 0, 0];
          pGrp.position.set(bx + ex * this.explode, by + ey * this.explode, bz + ez * this.explode);
        });

        if (asm.type === "turbofan") {
          if (asm.rotorHub) asm.rotorHub.rotation.z = this.time * 2.8;
          if (this.showAirflow && asm.flowTokens) {
            asm.flowTokens.forEach((ft) => {
              const p = (this.time * 0.55 + ft.phase) % 1;
              const z = -2.4 + p * 4.8;
              const r = z < 0 ? 0.68 : Math.max(0.28, 0.68 - z * 0.22);
              ft.mesh.position.set(Math.cos(ft.ang) * r, Math.sin(ft.ang) * r, z);
              ft.mesh.material.color.setHex(z > 0.15 ? 0xfb923c : 0x38bdf8);
            });
          }
        } else if (asm.type === "airfoil" && this.showAirflow && asm.flowTokens) {
          asm.flowTokens.forEach((ft) => {
            const p = (this.time * 0.42 + ft.phase) % 1;
            const x = -2.1 + p * 4.2;
            const bump = Math.exp(-Math.pow((x + 0.1) / 0.9, 2)) * (ft.isUp ? 0.42 : -0.14);
            ft.mesh.position.set(x, (ft.isUp ? 0.28 : -0.26) + bump, ft.z);
          });
        } else if (asm.type === "cubesat" && this.showAirflow && asm.satDot) {
          const a = this.time * 0.85;
          asm.satDot.position.set(Math.cos(a) * 2.25, -Math.sin(a) * Math.sin(0.18) * 2.25, Math.sin(a) * Math.cos(0.18) * 2.25);
        }
      }

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(() => this._loop());
    }

    destroy() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener("resize", this._onResize);
      if (this.envRT) this.envRT.dispose();
      if (this.renderer) this.renderer.dispose();
    }
  }

  global.AerospaceViewerPBR = AerospaceViewerPBR;
})(window);
