/**
 * Avartan — Interactive Documentary Showcase Reel Player
 * Code-driven 60fps 16:9 animated presentation modeled on Shot Director pacing
 * and Vox / Fern editorial motion graphics. Zero external video files or paid APIs.
 */
(function (global) {
  "use strict";

  const REELS = {
    hub: {
      label: "Department Showcase",
      accent: "#38bdf8",
      gold: "#fde68a",
      scenes: [
        {
          dur: 4.5,
          img: "/static/images/hero-avartan.jpg",
          kicker: "SRINIVAS INSTITUTE OF TECHNOLOGY · MANGALURU",
          title: "AVARTAN — AERONAUTICAL ENGINEERING",
          subtitle: "Department of Aeronautical Engineering · Three Specialized Student Labs",
          statLabel: "ACTIVE LAB ECOSYSTEM",
          statVal: "3 Specialized Centers",
          move: "dolly-in",
        },
        {
          dur: 4.5,
          img: "/static/images/club-saosc.jpg",
          kicker: "SAOSC · SAOSC.AVARTAN.IN",
          title: "OPEN-SOURCE UAVs & AUTONOMOUS FLIGHT",
          subtitle: "Hands-on ArduPilot & PX4 tuning, fixed-wing trainers, and serialized lab hardware vaults.",
          statLabel: "TRACKED HARDWARE",
          statVal: "55+ Serialized Assets",
          move: "pan-right",
        },
        {
          dur: 4.5,
          img: "/static/images/club-lakshya.jpg",
          kicker: "SRINIVAS LAKSHYA & AERO PARALLAX",
          title: "CUBESATS, SOUNDING ROCKETS & SPATIAL XR",
          subtitle: "3D-printed sounding rockets, supervised static-fire DAQ, and WebGL/VR turbine studios.",
          statLabel: "ENGINEERING PROGRAMS",
          statVal: "Space · Propulsion · XR",
          move: "pan-left",
        },
        {
          dur: 4.5,
          img: "/static/images/alumni-circle.jpg",
          kicker: "AVARTAN ALUMNI PORTAL · COMPONENTS & MENTORSHIP",
          title: "COMPONENT SUPPORT, CAREERS & R&D",
          subtitle: "Alumni ship requested lab hardware directly to SIT, share career openings, and receive Avartan Honours.",
          statLabel: "ALUMNI CHARTER",
          statVal: "Components · Careers · R&D",
          move: "dolly-out",
        },
      ],
    },
    saosc: {
      label: "SAOSC Reel",
      accent: "#2dd4bf",
      gold: "#7dd3fc",
      scenes: [
        {
          dur: 4.6,
          img: "/static/images/club-saosc.jpg",
          kicker: "SAOSC · SRINIVAS AERO OPEN SOURCE COMMUNITY",
          title: "BUILD, TUNE & FLY AUTONOMOUS DRONES",
          subtitle: "Campus UAV & RC flight center mastering Pixhawk 6C, LiDAR hold, and fixed-wing flight.",
          statLabel: "AUTONOMOUS STACKS",
          statVal: "ArduPilot · PX4 · Betaflight",
          move: "dolly-in",
        },
        {
          dur: 4.6,
          img: "/static/images/gallery-sensors-kit.jpg",
          kicker: "DIGITAL LAB ACCOUNTABILITY",
          title: "SERIALIZED SENSORS & QR LOGBOOK",
          subtitle: "Every flight controller, IMU, GPS receiver, servo, and BLDC motor logged by serial number.",
          statLabel: "SAOSC VAULT",
          statVal: "55 Serialized Units",
          move: "pan-right",
        },
        {
          dur: 4.8,
          img: "/static/images/flyer-saosc-drone.jpg",
          kicker: "COMPETITIONS & STUDENT WORKSHOPS",
          title: "COASTAL KARNATAKA DRONE CHALLENGE",
          subtitle: "Training undergraduate cohorts from foam wing fabrication to inter-college podium finishes.",
          statLabel: "COMPETITION RECORD",
          statVal: "2nd Place · 18 Colleges",
          move: "dolly-out",
        },
      ],
    },
    lakshya: {
      label: "Srinivas Lakshya Reel",
      accent: "#fb923c",
      gold: "#fde047",
      scenes: [
        {
          dur: 4.6,
          img: "/static/images/club-lakshya.jpg",
          kicker: "SRINIVAS LAKSHYA INNOVATION CENTRE",
          title: "CUBESATS, CANSATS & SOUNDING ROCKETS",
          subtitle: "Additive-manufactured CF-PETG airframes, atmospheric telemetry payloads, and 1U satellite buses.",
          statLabel: "FLIGHT PROGRAMS",
          statVal: "SR-2 · CanSat · 1U Bus",
          move: "dolly-in",
        },
        {
          dur: 4.6,
          img: "/static/images/flyer-lakshya-rocket.jpg",
          kicker: "SUPERVISED PROPULSION TESTING",
          title: "1000 Hz STATIC-FIRE THRUST STAND DAQ",
          subtitle: "Faculty-supervised solid propellant trials capturing real-time thrust-time impulse profiles.",
          statLabel: "PEAK STATIC THRUST",
          statVal: "142 N · 2.4s Burn",
          move: "pan-left",
        },
        {
          dur: 4.8,
          img: "/static/images/gallery-workshop-flight.jpg",
          kicker: "FLIGHT READINESS & ALUMNI MENTORSHIP",
          title: "INDUSTRY DESIGN REVIEWS AT SIT",
          subtitle: "Space-industry alumni review recovery mechanisms, link budgets, and launch safety protocols.",
          statLabel: "RECOVERY PERFORMANCE",
          statVal: "98.6% LoRa Lock @ 1.8 km",
          move: "dolly-out",
        },
      ],
    },
    parallax: {
      label: "Aero Parallax Reel",
      accent: "#a78bfa",
      gold: "#22d3ee",
      scenes: [
        {
          dur: 4.6,
          img: "/static/images/club-parallax.jpg",
          kicker: "AERO PARALLAX · AR/VR IN AERONAUTICAL ENGINEERING",
          title: "SPATIAL DIGITAL TWINS FOR PROPULSION",
          subtitle: "Immersive Meta Quest 3 and browser WebGL modules bringing jet engines into every classroom.",
          statLabel: "RENDER PERFORMANCE",
          statVal: "90 Hz Spatial XR",
          move: "dolly-in",
        },
        {
          dur: 4.6,
          img: "/static/images/gallery-workshop-flight.jpg",
          kicker: "INTERACTIVE COURSEWORK INTEGRATION",
          title: "EXPLODED TURBOFAN & WING DISASSEMBLY",
          subtitle: "Inspect individual titanium blades, compressor stages, wing spars, and aerodynamic streamlines.",
          statLabel: "STUDENTS TRAINED",
          statVal: "60+ Per Semester",
          move: "pan-right",
        },
        {
          dur: 4.8,
          img: "/static/images/hero-avartan.jpg",
          kicker: "PARALLAX × LAKSHYA COLLABORATION",
          title: "VIRTUAL COCKPIT & 1U CUBESAT TWINS",
          subtitle: "Bridging CAD design, CFD visualization, and XR maintenance training across SIT Aero labs.",
          statLabel: "XR WORKSTATIONS",
          statVal: "Live Slot Booking",
          move: "dolly-out",
        },
      ],
    },
  };

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  }

  class AvartanReelPlayer {
    constructor(canvas, reelKey = "hub", callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks;
      this.playing = true;
      this.currentTime = 0;
      this.lastTs = null;
      this.rafId = null;
      this.imgCache = {};

      this.setReel(reelKey);
      this._resize();
      this._onResize = () => this._resize();
      window.addEventListener("resize", this._onResize);
      this._loop(performance.now());
    }

    setReel(key) {
      this.reelKey = REELS[key] ? key : "hub";
      this.reel = REELS[this.reelKey];
      this.totalDuration = this.reel.scenes.reduce((a, s) => a + s.dur, 0);
      this.currentTime = 0;
      this.playing = true;
      this.reel.scenes.forEach((s) => {
        if (!this.imgCache[s.img]) {
          const im = new Image();
          im.src = s.img;
          this.imgCache[s.img] = im;
        }
      });
      this._notify();
    }

    togglePlay() {
      if (this.currentTime >= this.totalDuration - 0.05) {
        this.currentTime = 0;
      }
      this.playing = !this.playing;
      this.lastTs = performance.now();
      this._notify();
    }

    seek(sec) {
      this.currentTime = Math.max(0, Math.min(this.totalDuration, Number(sec) || 0));
      this._notify();
    }

    seekScene(idx) {
      let acc = 0;
      for (let i = 0; i < idx && i < this.reel.scenes.length; i++) {
        acc += this.reel.scenes[i].dur;
      }
      this.seek(acc + 0.02);
    }

    getCurrentSceneInfo() {
      let acc = 0;
      for (let i = 0; i < this.reel.scenes.length; i++) {
        const sc = this.reel.scenes[i];
        if (this.currentTime < acc + sc.dur || i === this.reel.scenes.length - 1) {
          return { index: i, scene: sc, localT: Math.max(0, this.currentTime - acc), progress: Math.min(1, (this.currentTime - acc) / sc.dur) };
        }
        acc += sc.dur;
      }
      return { index: 0, scene: this.reel.scenes[0], localT: 0, progress: 0 };
    }

    _notify() {
      if (typeof this.callbacks.onUpdate === "function") {
        const info = this.getCurrentSceneInfo();
        this.callbacks.onUpdate({
          reelKey: this.reelKey,
          playing: this.playing,
          currentTime: this.currentTime,
          totalDuration: this.totalDuration,
          sceneIndex: info.index,
          scenesCount: this.reel.scenes.length,
        });
      }
    }

    _resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(480, Math.floor(rect.width || 760));
      this.h = Math.max(270, Math.floor(rect.height || 428));
      this.canvas.width = this.w * dpr;
      this.canvas.height = this.h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _drawCoverImage(img, progress, move) {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      if (!img || !img.complete || !img.naturalWidth) {
        ctx.fillStyle = "#06132b";
        ctx.fillRect(0, 0, w, h);
        return;
      }
      let scale = 1.08;
      let tx = 0;
      let ty = 0;
      if (move === "dolly-in") {
        scale = 1.04 + progress * 0.12;
      } else if (move === "dolly-out") {
        scale = 1.16 - progress * 0.11;
      } else if (move === "pan-right") {
        scale = 1.14;
        tx = -26 + progress * 52;
      } else {
        scale = 1.14;
        tx = 26 - progress * 52;
      }
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const canAspect = w / h;
      let dw, dh;
      if (imgAspect > canAspect) {
        dh = h * scale;
        dw = dh * imgAspect;
      } else {
        dw = w * scale;
        dh = dw / imgAspect;
      }
      const dx = (w - dw) / 2 + tx;
      const dy = (h - dh) / 2 + ty;
      ctx.drawImage(img, dx, dy, dw, dh);
    }

    _drawWrappedText(text, x, y, maxW, lineH) {
      const ctx = this.ctx;
      const words = String(text || "").split(" ");
      let line = "";
      let cy = y;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, cy);
          line = word;
          cy += lineH;
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, x, cy);
        cy += lineH;
      }
      return cy;
    }

    _render() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      const info = this.getCurrentSceneInfo();
      const sc = info.scene;
      const p = info.progress;
      const enter = easeOutCubic(Math.min(1, info.localT / 0.72));
      const exitFade = info.localT > sc.dur - 0.35 ? Math.max(0, (sc.dur - info.localT) / 0.35) : 1;

      ctx.clearRect(0, 0, w, h);

      // 1. Shot-directed camera motion over crisp aerospace photography
      this._drawCoverImage(this.imgCache[sc.img], p, sc.move);

      // 2. Editorial documentary gradient & vignette
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "rgba(4, 12, 28, 0.86)");
      grad.addColorStop(0.55, "rgba(6, 18, 40, 0.52)");
      grad.addColorStop(1, "rgba(4, 12, 28, 0.78)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural cinema letterbox hairline & corner HUD brackets
      ctx.strokeStyle = "rgba(125, 211, 252, 0.25)";
      ctx.lineWidth = 1;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Rotating orbital telemetry reticle in upper right
      ctx.save();
      ctx.translate(w - 86, 86);
      ctx.rotate(this.currentTime * 0.45);
      ctx.strokeStyle = this.reel.accent;
      ctx.globalAlpha = 0.36;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 16, 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Top-left documentary scene counter + animated telemetry sparkline
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = this.reel.accent;
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.fillText(`AVARTAN BRIEFING  ·  SCENE 0${info.index + 1} / 0${this.reel.scenes.length}`, 34, 42);

      // Right-hand telemetry callout card (Vox/Fern style data badge)
      const badgeW = 216;
      const badgeX = w - badgeW - 34;
      const badgeY = h - 104;
      ctx.globalAlpha = enter * exitFade;
      ctx.fillStyle = "rgba(6, 17, 38, 0.82)";
      ctx.strokeStyle = "rgba(125, 211, 252, 0.38)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(badgeX, badgeY, badgeW, 66);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 9.5px 'JetBrains Mono', monospace";
      ctx.fillText(sc.statLabel, badgeX + 14, badgeY + 21);

      ctx.fillStyle = this.reel.gold;
      ctx.font = "700 15px 'Space Grotesk', sans-serif";
      ctx.fillText(sc.statVal, badgeX + 14, badgeY + 46);

      // Animated data progress underline inside callout box
      ctx.fillStyle = this.reel.accent;
      ctx.fillRect(badgeX + 14, badgeY + 55, (badgeW - 28) * Math.min(1, p * 1.15), 2.5);
      ctx.restore();

      // Main Editorial Typography Block (kinetic vertical reveal, dynamic line flow)
      ctx.save();
      ctx.globalAlpha = enter * exitFade;
      const yShift = (1 - enter) * 18;
      const textMaxW = Math.max(240, w - badgeW - 96);

      ctx.fillStyle = this.reel.accent;
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.fillText(sc.kicker, 36, h - 158 + yShift);

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 25px 'Space Grotesk', sans-serif";
      const afterTitleY = this._drawWrappedText(sc.title, 36, h - 126 + yShift, textMaxW, 30);

      ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
      ctx.font = "400 13px 'Inter', sans-serif";
      this._drawWrappedText(sc.subtitle, 36, afterTitleY + 4, textMaxW, 18);
      ctx.restore();

      // Bottom ultra-thin playback progress ribbon
      const overall = this.totalDuration > 0 ? this.currentTime / this.totalDuration : 0;
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(18, h - 22, w - 36, 4);
      ctx.fillStyle = this.reel.accent;
      ctx.fillRect(18, h - 22, (w - 36) * overall, 4);
    }

    _loop(now) {
      if (this.lastTs === null) this.lastTs = now;
      const dt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;

      if (this.playing) {
        this.currentTime += dt;
        if (this.currentTime >= this.totalDuration) {
          this.currentTime = 0; // Seamless loop
        }
        this._notify();
      }
      this._render();
      this.rafId = requestAnimationFrame((t) => this._loop(t));
    }

    destroy() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      window.removeEventListener("resize", this._onResize);
    }
  }

  function openShowcaseReelModal(initialKey = "hub") {
    const UI = global.AvartanUI;
    if (!UI) return;
    let player = null;

    UI.openModal({
      title: "Avartan — Animated Department & Lab Showcase Reel",
      wide: true,
      bodyHtml: `
        <div class="reel-shell">
          <div class="reel-toolbar">
            <div class="toolbar-group">
              ${Object.entries(REELS)
                .map(
                  ([k, r]) =>
                    `<button type="button" class="sub-pill ${k === initialKey ? "active" : ""}" data-reel-key="${k}">${UI.esc(r.label)}</button>`
                )
                .join("")}
            </div>
            <span class="mono" id="reel-timecode" style="font-size:0.74rem;color:#7dd3fc;">0:00 / 0:18</span>
          </div>
          <div class="reel-canvas-wrap">
            <canvas id="avartan-reel-canvas"></canvas>
          </div>
          <div class="reel-controls">
            <div class="toolbar-group">
              <button type="button" class="btn btn-hero btn-xs" id="reel-play-btn">❚❚ Pause</button>
              <button type="button" class="btn btn-hero-ghost btn-xs" id="reel-replay-btn">↺ Replay</button>
            </div>
            <input class="sim-range" type="range" id="reel-scrubber" min="0" max="18" step="0.1" value="0" style="flex:1;min-width:140px;" />
            <div class="toolbar-group" id="reel-chapters"></div>
          </div>
        </div>
      `,
      onMount(root) {
        const canvas = root.querySelector("#avartan-reel-canvas");
        const playBtn = root.querySelector("#reel-play-btn");
        const replayBtn = root.querySelector("#reel-replay-btn");
        const scrubber = root.querySelector("#reel-scrubber");
        const timeEl = root.querySelector("#reel-timecode");
        const chaptersEl = root.querySelector("#reel-chapters");

        const renderChapters = (count, activeIdx) => {
          chaptersEl.innerHTML = Array.from(
            { length: count },
            (_, i) => `<button type="button" class="sub-pill ${i === activeIdx ? "active" : ""}" data-reel-scene="${i}">0${i + 1}</button>`
          ).join("");
          chaptersEl.querySelectorAll("[data-reel-scene]").forEach((b) => {
            b.addEventListener("click", () => player && player.seekScene(Number(b.getAttribute("data-reel-scene"))));
          });
        };

        const fmt = (sec) => `0:${String(Math.floor(sec)).padStart(2, "0")}`;
        let lastSceneRendered = -1;
        let lastCountRendered = -1;

        player = new AvartanReelPlayer(canvas, initialKey, {
          onUpdate(st) {
            if (playBtn) playBtn.textContent = st.playing ? "❚❚ Pause" : "▶ Play";
            if (timeEl) timeEl.textContent = `${fmt(st.currentTime)} / ${fmt(st.totalDuration)}`;
            if (scrubber) {
              scrubber.max = st.totalDuration.toFixed(1);
              scrubber.value = st.currentTime.toFixed(1);
            }
            if (st.sceneIndex !== lastSceneRendered || st.scenesCount !== lastCountRendered) {
              lastSceneRendered = st.sceneIndex;
              lastCountRendered = st.scenesCount;
              renderChapters(st.scenesCount, st.sceneIndex);
            }
          },
        });

        playBtn.addEventListener("click", () => player.togglePlay());
        replayBtn.addEventListener("click", () => {
          player.seek(0);
          if (!player.playing) player.togglePlay();
        });
        scrubber.addEventListener("input", () => player.seek(Number(scrubber.value)));

        root.querySelectorAll("[data-reel-key]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const k = btn.getAttribute("data-reel-key");
            root.querySelectorAll("[data-reel-key]").forEach((b) => b.classList.toggle("active", b === btn));
            lastSceneRendered = -1;
            player.setReel(k);
          });
        });

        // Clean up RAF cleanly when modal closes via X, backdrop click, or Escape
        const observer = new MutationObserver(() => {
          if (!document.getElementById("avartan-reel-canvas")) {
            if (player) {
              player.destroy();
              player = null;
            }
            observer.disconnect();
          }
        });
        observer.observe(root, { childList: true, subtree: true });
      },
    });
  }

  global.AvartanReelPlayer = AvartanReelPlayer;
  global.openShowcaseReelModal = openShowcaseReelModal;
})(window);
