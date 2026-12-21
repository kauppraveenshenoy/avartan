/**
 * Avartan Unified Platform — Subdomain-Aware Frontend Controller.
 * Unifies:
 *   - avartan.in (Department Hub + Recruiter Talent Showcase + Non-Monetary Alumni Circle + HOD Center)
 *   - saosc.avartan.in (About Us, What We Do, Workshops & Flyers, Associated Members, Login-Protected Sensor Vault)
 *   - lakshya.avartan.in (About Us, What We Do, Workshops & Flyers, Associated Members, Login-Protected Rocketry Vault)
 *   - parallax.avartan.in (About Us, What We Do [3D WebXR Studio + XR Booking], Workshops & Flyers, Associated Members)
 */
(function (global) {
  "use strict";

  const API = global.AvartanAPI;
  const UI = global.AvartanUI;
  const esc = UI.esc;
  const clubAccent = UI.accessibleClubAccent || ((c, fb) => (c && c.accent_color) || c || fb || "#0f766e");

  const CLUB_IMAGES = {
    saosc: "/static/images/club-saosc.jpg",
    lakshya: "/static/images/club-lakshya.jpg",
    parallax: "/static/images/club-parallax.jpg",
  };

  const CLUB_CALLOUT_PINS = {
    saosc: [
      { left: "26%", top: "64%", align: "align-left", tag: "AUTOPILOT", title: "Pixhawk 6C + ArduPilot 4.5", desc: "Dual-redundant IMU flight controller with MAVLink telemetry & GPS-denied hold." },
      { left: "72%", top: "52%", align: "align-right", tag: "PROPULSION", title: "2212 Brushless & Fixed-Wing Rig", desc: "Student-tuned ESCs, Pitot airspeed calibration & competition UAV frames." },
    ],
    lakshya: [
      { left: "31%", top: "56%", align: "align-left", tag: "SOUNDING ROCKET", title: "CF-PETG 3D-Printed Airframe", desc: "Modular ogive nosecone, swept fins & faculty-cleared solid/liquid static tests." },
      { left: "69%", top: "58%", align: "align-right", tag: "SPACE BUS", title: "1U CubeSat Engineering Bus", desc: "10×10×10 cm anodized structure with stacked EPS/OBC boards & LoRa downlink." },
    ],
    parallax: [
      { left: "28%", top: "62%", align: "align-left", tag: "SPATIAL XR", title: "Meta Quest 3 Mixed-Reality Rig", desc: "6-DoF interactive aircraft cockpit walkthroughs & virtual teardown labs." },
      { left: "74%", top: "48%", align: "align-right", tag: "DIGITAL TWIN", title: "Holographic Turbofan Assembly", desc: "Real-time exploded-view jet propulsion & aerodynamic flow visualization." },
    ],
  };

  const MISSION_TIMELINE = [
    { year: "2019", short: "SAOSC Founded", club: "SAOSC", metric: "First Open-Source RC Lab", title: "Srinivas Aero Open Source Community Launches", desc: "Student-led open-source UAV & RC flight training center established inside SIT Mangaluru with hands-on soldering, airframe building, and Pixhawk flight testing." },
    { year: "2021", short: "Autonomous UAVs", club: "SAOSC", metric: "18+ Inter-College Flights", title: "Autonomous ArduPilot Fleet & Competition Debut", desc: "Students transition from manual RC trainers to GPS-waypoint and LiDAR-guided quadcopters, competing across Karnataka engineering challenges." },
    { year: "2023", short: "Lakshya Centre", club: "Srinivas Lakshya", metric: "1U CubeSat & CanSat", title: "Srinivas Lakshya Innovation Centre Established", desc: "Department expands into space systems—building CanSat atmospheric probes, 1U CubeSat buses, and 3D-printed sounding rockets with supervised static-fire testing." },
    { year: "2024", short: "Aero Parallax XR", club: "Aero Parallax", metric: "Interactive 3D & VR", title: "Aero Parallax Spatial AR/VR Studio Opens", desc: "Immersive AR/VR lab brings exploded turbofan engines, airfoil flow visualization, and virtual aircraft maintenance directly into aeronautical coursework." },
    { year: "2025", short: "Serialized Vaults", club: "Dept. Wide", metric: "84+ QR Serial Assets", title: "Digitized Serialized Lab Vaults & Verified Talent", desc: "Every sensor, servo, Pitot tube, and thrust-stand DAQ receives individual serial tracking, QR shelf labels, and HOD-verified student recruiter portfolios." },
    { year: "2026", short: "Avartan & Honours", club: "Avartan Portal", metric: "Alumni Mentorship Portal", title: "Avartan Unified Platform & Orbital Honours Live", desc: "All three student labs unite under avartan.in alongside a dedicated Alumni Portal for Careers, R&D collaborations with the Head of Department, Technical Workshops, and Kármán Laureate Citations." },
  ];

  function detectInitialContext() {
    try {
      const params = new URLSearchParams(window.location.search || "");
      const qClub = (params.get("club") || "").trim().toLowerCase();
      if (["hub", "saosc", "lakshya", "parallax", "alumni"].includes(qClub)) return qClub;
    } catch (_) {
      /* ignore */
    }
    const injected = global.__INITIAL_HOST_CLUB__;
    if (["saosc", "lakshya", "parallax", "alumni"].includes(injected)) return injected;
    const seg = (window.location.pathname || "/").replace(/^\/+/, "").split("/")[0].toLowerCase();
    if (["saosc", "lakshya", "parallax", "alumni"].includes(seg)) return seg;
    return "hub";
  }

  function detectInitialTab(ctx) {
    try {
      const params = new URLSearchParams(window.location.search || "");
      const view = (params.get("view") || "").trim().toLowerCase();
      if (ctx === "alumni") {
        if (["directory", "qa", "components", "jobs", "rd", "workshops", "challenges", "honours", "governance"].includes(view)) {
          return view;
        }
        return "directory";
      }
      if (ctx === "hub" && ["overview", "equipment", "alumni", "idt", "contributors", "apply", "governance"].includes(view)) {
        return view;
      }
      if (ctx !== "hub" && ["overview", "whatwedo", "workshops", "members", "inventory", "alumni"].includes(view)) {
        return view;
      }
    } catch (_) {
      /* ignore */
    }
    return ctx === "alumni" ? "directory" : "overview";
  }

  const initialContext = detectInitialContext();
  const initialTab = detectInitialTab(initialContext);
  const state = {
    context: initialContext, // 'hub' | 'saosc' | 'lakshya' | 'parallax' | 'alumni'
    tab: initialTab,
    invSubtab: "catalog",
    invSearch: "",
    invCategory: "all",
    galleryFilter: "All",
    eventFilter: "All",
    memberSearch: "",
    alumniSubtab: initialContext === "alumni" && initialTab !== "governance" ? initialTab : "directory", // 'directory' | 'qa' | 'components' | 'jobs' | 'rd' | 'workshops' | 'challenges' | 'honours'
    alumniDirClubFilter: "all",
    alumniDirDomainFilter: "all",
    alumniDirOpenOnly: false,
    alumniDirSearch: "",
    qaCategoryFilter: "All",
    compClubFilter: "all",
    compStatusFilter: "all",
    challengeClubFilter: "all",
    challengeStatusFilter: "all",
    challengeTrackFilter: "all",
    playbookClubFilter: "all",
    playbookCategoryFilter: "all",
    playbookSearch: "",
    idtStageFilter: "all",
    idtClubFilter: "all",
    idtSearch: "",
    jobFilter: "All",
    noDuesQuery: "",
    bootstrap: null,
    hubData: null,
    hubContributors: null,
    alumniPortalData: null,
    idtData: null,
    borrowData: null,
    borrowSubtab: "catalog", // 'catalog' | 'mine' | 'queue'
    borrowClubFilter: "all",
    borrowCatFilter: "all",
    borrowSearch: "",
    clubData: null,
    govData: null,
    noDuesData: null,
    viewerInstance: null,
    viewerModel: "turbofan",
    viewerRenderMode: "shaded",
    viewerExplode: 0,
    viewerActivePart: "all",
    heroFxInstances: [],
    windTunnelInstance: null,
    timelineIndex: 5,
    timelinePlaying: false,
    timelineTimer: null,
    revealObserver: null,
  };

  function userCanGovern(user) {
    if (!user) return false;
    if (user.global_role === "hod" || user.global_role === "faculty") return true;
    return (user.memberships || []).some(
      (m) => m.status === "active" && ["club_lead", "custodian", "faculty_coordinator"].includes(m.club_role)
    );
  }

  function destroyViewer() {
    if (state.viewerInstance) {
      state.viewerInstance.destroy();
      state.viewerInstance = null;
    }
    if (state.windTunnelInstance) {
      state.windTunnelInstance.destroy();
      state.windTunnelInstance = null;
    }
    if (state.heroFxInstances && state.heroFxInstances.length) {
      state.heroFxInstances.forEach((fx) => fx.destroy());
      state.heroFxInstances = [];
    }
    if (state.timelineTimer) {
      clearInterval(state.timelineTimer);
      state.timelineTimer = null;
      state.timelinePlaying = false;
    }
  }

  function initScrollReveal() {
    if (state.revealObserver) {
      state.revealObserver.disconnect();
      state.revealObserver = null;
    }
    const els = document.querySelectorAll(".reveal");
    if (!els.length) return;
    if (typeof IntersectionObserver === "undefined") {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    state.revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            state.revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: "120px 0px 180px 0px" }
    );
    els.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + 140) {
        el.classList.add("is-visible");
      } else {
        state.revealObserver.observe(el);
      }
    });
  }

  function applyTheme(ctx) {
    document.documentElement.setAttribute("data-club", ctx);
    const titles = {
      hub: "Avartan — Department of Aeronautical Engineering, SIT Mangaluru",
      saosc: "SAOSC · saosc.avartan.in — Open-Source Drones & RC Laboratory",
      lakshya: "Srinivas Lakshya Innovation Centre · lakshya.avartan.in",
      parallax: "Aero Parallax · parallax.avartan.in — AR/VR in Aerospace",
      alumni: "Avartan Alumni Portal · alumni.avartan.in — SIT Aeronautical Alumni & Mentorship",
    };
    document.title = titles[ctx] || titles.hub;
  }

  async function switchContext(newCtx, newTab = null, pushUrl = true) {
    destroyViewer();
    const resolvedTab = newTab || (newCtx === "alumni" ? "directory" : "overview");
    state.context = newCtx;
    state.tab = resolvedTab;
    if (newCtx === "alumni" && resolvedTab !== "governance") {
      state.alumniSubtab = resolvedTab;
    }
    state.invSubtab = "catalog";
    state.invSearch = "";
    state.invCategory = "all";
    state.galleryFilter = "All";
    state.eventFilter = "All";
    state.memberSearch = "";
    applyTheme(newCtx);

    if (pushUrl && window.history && window.history.pushState) {
      const targetPath = newCtx === "hub" ? "/" : `/${newCtx}`;
      try {
        window.history.pushState({ context: newCtx, tab: resolvedTab }, "", targetPath);
      } catch (_) {}
    }
    await loadAllAndRender();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function switchTab(newTab) {
    destroyViewer();
    if (state.context === "hub" && newTab === "alumni") {
      await switchContext("alumni", "directory");
      return;
    }
    state.tab = newTab;
    if (state.context === "alumni" && newTab !== "governance") {
      state.alumniSubtab = newTab;
      if (!state.alumniPortalData) {
        try {
          state.alumniPortalData = await API.alumniPortal();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      }
    }
    if (newTab === "governance") {
      await loadGovernance();
    } else if (state.context === "hub" && newTab === "contributors" && !state.hubContributors) {
      try {
        const res = await API.contributors();
        state.hubContributors = res.contributors || [];
      } catch (err) {
        UI.showToast(err.message, "error");
      }
    } else if (state.context === "hub" && newTab === "idt") {
      try {
        state.idtData = await API.idtProjects();
      } catch (err) {
        UI.showToast(err.message, "error");
      }
    } else if (state.context === "hub" && newTab === "equipment") {
      if (state.bootstrap && state.bootstrap.user) {
        try {
          state.borrowData = await API.borrowCatalog();
        } catch (err) {
          state.borrowData = null;
          UI.showToast(err.message, "error");
        }
      } else {
        state.borrowData = null;
      }
    }
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function loadGovernance() {
    if (!userCanGovern(state.bootstrap && state.bootstrap.user)) {
      state.govData = null;
      return;
    }
    try {
      const [gov, noDues] = await Promise.all([
        API.governanceDashboard(),
        API.noDuesReport(state.noDuesQuery),
      ]);
      state.govData = gov;
      state.noDuesData = noDues;
    } catch (err) {
      UI.showToast(err.message, "error");
    }
  }

  function renderOfflineFallback(err) {
    const app = document.getElementById("app");
    if (!app) return;
    const message =
      err && err.message
        ? err.message
        : "Unable to reach the Avartan server. Reconnect and retry.";
    app.innerHTML = `
      <div class="offline-fallback-stage">
        <div class="offline-fallback-card" role="alert" aria-live="polite">
          <div class="brand-lockup">
            <div class="brand-crest" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(-28 12 12)"/>
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(28 12 12)" opacity="0.65"/>
                <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
                <circle cx="19.2" cy="8.2" r="1.4" fill="#38BDF8" stroke="none"/>
              </svg>
            </div>
            <div>
              <h2 class="brand-title" style="flex-wrap:wrap;">Avartan<span class="brand-sanskrit">आवर्तन</span></h2>
              <p class="brand-sub">Department of Aeronautical Engineering · SIT Mangaluru</p>
            </div>
          </div>
          <span class="offline-status-pill">Avartan Chrome App · Offline</span>
          <h1 class="offline-fallback-title">Connection Unavailable</h1>
          <p class="offline-fallback-msg">${esc(message)}</p>
          <p class="offline-fallback-hint">Reconnect to the campus or internet network to synchronize live sensor vaults, alumni mentorship, and departmental portals.</p>
          <button type="button" id="btn-offline-retry" class="btn offline-retry-btn">Retry Connection</button>
        </div>
      </div>
    `;
    const retryBtn = document.getElementById("btn-offline-retry");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        app.innerHTML = `
          <div class="boot-loader">
            <div class="boot-spinner"></div>
            <p>Initializing Avartan Platform…</p>
          </div>
        `;
        loadAllAndRender();
      });
    }
  }

  async function loadAllAndRender() {
    try {
      state.bootstrap = await API.bootstrap(state.context);
      if (state.context === "alumni") {
        state.alumniPortalData = await API.alumniPortal();
        state.clubData = null;
        state.hubContributors = null;
      } else if (state.context === "hub") {
        state.hubData = await API.hubOverview();
        state.clubData = null;
        if (state.tab === "contributors") {
          state.hubContributors = (await API.contributors()).contributors || [];
        } else {
          state.hubContributors = null;
          if (state.tab === "alumni") {
            state.alumniPortalData = await API.alumniPortal();
          } else if (state.tab === "idt") {
            state.idtData = await API.idtProjects();
          } else if (state.tab === "equipment") {
            state.borrowData = state.bootstrap.user ? await API.borrowCatalog() : null;
          } else if (state.tab === "overview" && state.bootstrap.user) {
            try {
              state.borrowData = await API.borrowCatalog();
            } catch (_) {
              state.borrowData = null;
            }
          }
        }
      } else {
        state.clubData = await API.clubDetail(state.context);
        state.hubData = null;
        state.hubContributors = null;
      }
      if (state.tab === "governance") {
        await loadGovernance();
      }
      render();
      checkDeepLinkProfile();
    } catch (err) {
      const app = document.getElementById("app");
      if (!state.bootstrap || (app && app.querySelector(".boot-loader"))) {
        state.bootstrap = null;
        renderOfflineFallback(err);
      }
      UI.showToast(err.message, "error");
    }
  }

  let deepLinkHandledHash = "";
  async function checkDeepLinkProfile() {
    const hash = window.location.hash || "";
    if (!hash.startsWith("#profile/") || hash === deepLinkHandledHash) return;
    deepLinkHandledHash = hash;
    try {
      const key = decodeURIComponent(hash.slice("#profile/".length));
      if (!key) return;
      const data = await API.contributorDossier(key);
      UI.openRecruiterDossierModal(data.dossier);
    } catch (err) {
      if (err instanceof URIError) {
        UI.showToast("Invalid profile link hash.", "error");
        return;
      }
      UI.showToast(err.message || "Unable to load profile.", "error");
    }
  }

  function heroOrbitSVG() {
    const ticks = Array.from({ length: 24 }, (_, i) => {
      const deg = i * 15;
      const major = i % 3 === 0;
      return `<line x1="200" y1="${major ? 10 : 14}" x2="200" y2="${major ? 22 : 19}" stroke="white" stroke-width="${major ? 1.4 : 0.9}" opacity="${major ? 0.75 : 0.4}" transform="rotate(${deg} 200 200)"/>`;
    }).join("");
    return `
      <svg class="hero-orbit-ring" viewBox="0 0 400 400" fill="none" aria-hidden="true">
        <circle cx="200" cy="200" r="186" stroke="white" stroke-width="1" stroke-dasharray="4 8" opacity="0.65"/>
        <circle cx="200" cy="200" r="168" stroke="#7DD3FC" stroke-width="0.9" opacity="0.4"/>
        ${ticks}
        <g class="hero-orbit-inner">
          <ellipse cx="200" cy="200" rx="172" ry="70" transform="rotate(-24 200 200)" stroke="#7DD3FC" stroke-width="1.35"/>
          <ellipse cx="200" cy="200" rx="148" ry="54" transform="rotate(28 200 200)" stroke="#FDE68A" stroke-width="1.15"/>
          <circle cx="348" cy="134" r="4.5" fill="#7DD3FC"/>
          <circle cx="348" cy="134" r="10" stroke="#7DD3FC" stroke-width="0.9" opacity="0.5"/>
          <circle cx="69" cy="132" r="3.5" fill="#FDE68A"/>
        </g>
        <circle cx="200" cy="200" r="32" stroke="white" stroke-width="0.8" stroke-dasharray="3 5" opacity="0.4"/>
      </svg>
      <svg class="hero-orbit-secondary" viewBox="0 0 300 300" fill="none" aria-hidden="true">
        <circle cx="150" cy="150" r="130" stroke="#7DD3FC" stroke-width="1" stroke-dasharray="6 10"/>
        <circle cx="150" cy="150" r="92" stroke="white" stroke-width="0.8" opacity="0.55"/>
        <line x1="150" y1="8" x2="150" y2="292" stroke="white" stroke-width="0.6" stroke-dasharray="4 8" opacity="0.35"/>
        <line x1="8" y1="150" x2="292" y2="150" stroke="white" stroke-width="0.6" stroke-dasharray="4 8" opacity="0.35"/>
      </svg>`;
  }

  // ---------------------------------------------------------------------------
  // Domain-Tailored Animated Aerospace CAD Blueprint Watermarks
  // ---------------------------------------------------------------------------
  function wmTurbofanSVG() {
    const blades = Array.from({ length: 16 }, (_, i) => {
      const a = i * 22.5;
      return `<path d="M150 150 Q168 102 152 38 Q138 92 150 150 Z" stroke="currentColor" stroke-width="1.25" fill="currentColor" fill-opacity="0.06" transform="rotate(${a} 150 150)"/>`;
    }).join("");
    return `
      <svg viewBox="0 0 300 300" fill="none">
        <circle cx="150" cy="150" r="140" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="150" cy="150" r="128" stroke="currentColor" stroke-width="1" stroke-dasharray="6 5"/>
        <circle cx="150" cy="150" r="116" stroke="currentColor" stroke-width="1.1"/>
        <g class="wm-spin-cw">
          ${blades}
          <circle cx="150" cy="150" r="34" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.08"/>
          <path d="M150 116 L158 150 L150 184 L142 150 Z" stroke="currentColor" stroke-width="1"/>
        </g>
        <line x1="150" y1="2" x2="150" y2="298" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 6" opacity="0.5"/>
        <line x1="2" y1="150" x2="298" y2="150" stroke="currentColor" stroke-width="0.7" stroke-dasharray="4 6" opacity="0.5"/>
      </svg>`;
  }

  function wmAirfoilFlowSVG() {
    return `
      <svg viewBox="0 0 380 230" fill="none" class="wm-float">
        <!-- Aerodynamic laminar streamlines flowing across NACA 2412 cambered airfoil -->
        <path class="wm-stream" d="M10 56 C105 56, 130 28, 210 34 C275 40, 320 56, 370 58" stroke="currentColor" stroke-width="1.3"/>
        <path class="wm-stream" d="M10 88 C95 86, 128 52, 208 58 C275 64, 320 84, 370 86" stroke="currentColor" stroke-width="1.4"/>
        <path class="wm-stream" d="M10 156 C98 158, 146 168, 216 154 C282 142, 326 138, 370 138" stroke="currentColor" stroke-width="1.3"/>
        <path class="wm-stream" d="M10 186 C110 188, 175 190, 245 178 C302 168, 336 166, 370 166" stroke="currentColor" stroke-width="1.15"/>
        <!-- NACA Cambered Wing Airfoil Profile -->
        <path d="M84 122 C84 94, 148 76, 224 88 C276 96, 316 112, 338 118 C286 128, 202 138, 126 136 C96 135, 84 132, 84 122 Z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.09"/>
        <!-- Chord Line & Center of Pressure Crosshair -->
        <line x1="74" y1="120" x2="348" y2="118" stroke="currentColor" stroke-width="0.9" stroke-dasharray="4 4"/>
        <circle cx="152" cy="112" r="7" stroke="currentColor" stroke-width="1.2"/>
        <line x1="152" y1="68" x2="152" y2="156" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3"/>
        <text x="162" y="76" fill="currentColor" font-family="monospace" font-size="10" opacity="0.8">CL · NACA 2412</text>
      </svg>`;
  }

  function wmAircraftPlanformSVG() {
    return `
      <svg viewBox="0 0 340 260" fill="none" class="wm-drift">
        <!-- Swept-wing aircraft technical blueprint -->
        <path d="M170 22 L182 88 L302 154 L302 172 L184 136 L180 198 L226 224 L226 238 L170 222 L114 238 L114 224 L160 198 L156 136 L38 172 L38 154 L158 88 Z" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.07"/>
        <line x1="170" y1="10" x2="170" y2="250" stroke="currentColor" stroke-width="0.9" stroke-dasharray="5 5"/>
        <line x1="20" y1="142" x2="320" y2="142" stroke="currentColor" stroke-width="0.8" stroke-dasharray="4 6"/>
        <path class="wm-stream" d="M38 176 L38 250 M302 176 L302 250" stroke="currentColor" stroke-width="1.1"/>
        <circle cx="170" cy="118" r="14" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3"/>
      </svg>`;
  }

  function wmAstrolabeSVG() {
    return `
      <svg viewBox="0 0 300 300" fill="none">
        <g class="wm-spin-ccw">
          <circle cx="150" cy="150" r="132" stroke="currentColor" stroke-width="1.3" stroke-dasharray="8 6"/>
          <circle cx="150" cy="150" r="106" stroke="currentColor" stroke-width="1"/>
          <ellipse cx="150" cy="150" rx="128" ry="52" transform="rotate(-30 150 150)" stroke="currentColor" stroke-width="1.3"/>
          <ellipse cx="150" cy="150" rx="128" ry="52" transform="rotate(30 150 150)" stroke="currentColor" stroke-width="1.1"/>
          <circle cx="261" cy="86" r="5" fill="currentColor"/>
          <circle cx="39" cy="214" r="4" fill="currentColor"/>
        </g>
        <g class="wm-spin-cw">
          <circle cx="150" cy="150" r="54" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 5"/>
          <polygon points="150,104 162,150 150,196 138,150" stroke="currentColor" stroke-width="1.1"/>
        </g>
      </svg>`;
  }

  function wmQuadcopterSVG() {
    const rotor = (cx, cy) => `
      <g>
        <circle cx="${cx}" cy="${cy}" r="42" stroke="currentColor" stroke-width="1.1" stroke-dasharray="6 5"/>
        <g class="wm-rotor">
          <line x1="${cx - 38}" y1="${cy}" x2="${cx + 38}" y2="${cy}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="${cx}" y1="${cy - 38}" x2="${cx}" y2="${cy + 38}" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="7" stroke="currentColor" stroke-width="1.4" fill="currentColor" fill-opacity="0.15"/>
      </g>`;
    return `
      <svg viewBox="0 0 320 320" fill="none">
        <!-- Carbon X-Frame Arms -->
        <line x1="72" y1="72" x2="248" y2="248" stroke="currentColor" stroke-width="5" stroke-linecap="round" opacity="0.45"/>
        <line x1="248" y1="72" x2="72" y2="248" stroke="currentColor" stroke-width="5" stroke-linecap="round" opacity="0.45"/>
        <!-- Central Pixhawk Avionics Deck -->
        <rect x="130" y="122" width="60" height="76" rx="10" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.1"/>
        <rect x="142" y="136" width="36" height="48" rx="4" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3"/>
        <circle cx="160" cy="160" r="8" stroke="currentColor" stroke-width="1.2"/>
        ${rotor(72, 72)}
        ${rotor(248, 72)}
        ${rotor(72, 248)}
        ${rotor(248, 248)}
      </svg>`;
  }

  function wmSoundingRocketSVG() {
    return `
      <svg viewBox="0 0 260 360" fill="none" class="wm-float">
        <!-- Sounding Rocket Technical Cutaway -->
        <path d="M130 18 C148 56, 152 94, 152 122 L152 252 L108 252 L108 122 C108 94, 112 56, 130 18 Z" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.08"/>
        <!-- Swept Fins -->
        <path d="M108 206 L64 266 L108 252 Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.09"/>
        <path d="M152 206 L196 266 L152 252 Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.09"/>
        <!-- De Laval Nozzle -->
        <path d="M116 252 L110 278 L150 278 L144 252 Z" stroke="currentColor" stroke-width="1.6"/>
        <!-- Internal Avionics / Propellant Bulkheads -->
        <line x1="108" y1="114" x2="152" y2="114" stroke="currentColor" stroke-width="1.1"/>
        <line x1="108" y1="160" x2="152" y2="160" stroke="currentColor" stroke-width="1.1" stroke-dasharray="4 3"/>
        <line x1="108" y1="226" x2="152" y2="226" stroke="currentColor" stroke-width="1.1"/>
        <circle cx="130" cy="136" r="10" stroke="currentColor" stroke-width="1.2"/>
        <!-- Animated Exhaust Shock Stream -->
        <path class="wm-stream" d="M130 282 L130 352 M118 282 L112 344 M142 282 L148 344" stroke="currentColor" stroke-width="1.3"/>
        <line x1="36" y1="18" x2="118" y2="18" stroke="currentColor" stroke-width="0.8" stroke-dasharray="3 4"/>
        <text x="20" y="138" fill="currentColor" font-family="monospace" font-size="10">CG / CP</text>
      </svg>`;
  }

  function wmCubeSatSVG() {
    return `
      <svg viewBox="0 0 340 240" fill="none" class="wm-drift">
        <!-- Deployed Solar Array Wings -->
        <rect x="24" y="88" width="96" height="64" rx="4" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.06"/>
        <line x1="56" y1="88" x2="56" y2="152" stroke="currentColor" stroke-width="0.9"/>
        <line x1="88" y1="88" x2="88" y2="152" stroke="currentColor" stroke-width="0.9"/>
        <line x1="24" y1="120" x2="120" y2="120" stroke="currentColor" stroke-width="0.9"/>
        <rect x="220" y="88" width="96" height="64" rx="4" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.06"/>
        <line x1="252" y1="88" x2="252" y2="152" stroke="currentColor" stroke-width="0.9"/>
        <line x1="284" y1="88" x2="284" y2="152" stroke="currentColor" stroke-width="0.9"/>
        <line x1="220" y1="120" x2="316" y2="120" stroke="currentColor" stroke-width="0.9"/>
        <!-- 1U CubeSat Chassis -->
        <rect x="128" y="72" width="84" height="96" rx="6" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.1"/>
        <circle cx="170" cy="112" r="18" stroke="currentColor" stroke-width="1.4"/>
        <circle cx="170" cy="112" r="7" stroke="currentColor" stroke-width="1.1"/>
        <!-- Dipole Antenna & Streaming RF Downlink Arcs -->
        <line x1="170" y1="72" x2="170" y2="30" stroke="currentColor" stroke-width="1.4"/>
        <path class="wm-stream" d="M132 190 Q170 218 208 190" stroke="currentColor" stroke-width="1.3"/>
        <path class="wm-stream" d="M112 204 Q170 240 228 204" stroke="currentColor" stroke-width="1.1"/>
      </svg>`;
  }

  function wmSpatialGyroSVG() {
    return `
      <svg viewBox="0 0 320 320" fill="none">
        <g class="wm-spin-cw">
          <circle cx="160" cy="160" r="138" stroke="currentColor" stroke-width="1.5" stroke-dasharray="10 6"/>
          <ellipse cx="160" cy="160" rx="134" ry="48" stroke="currentColor" stroke-width="1.3"/>
        </g>
        <g class="wm-spin-ccw">
          <ellipse cx="160" cy="160" rx="116" ry="46" transform="rotate(60 160 160)" stroke="currentColor" stroke-width="1.3"/>
          <ellipse cx="160" cy="160" rx="116" ry="46" transform="rotate(-60 160 160)" stroke="currentColor" stroke-width="1.3"/>
        </g>
        <!-- Isometric Spatial Cube Core -->
        <polygon points="160,118 198,139 198,181 160,202 122,181 122,139" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.09"/>
        <line x1="160" y1="118" x2="160" y2="160" stroke="currentColor" stroke-width="1.2"/>
        <line x1="198" y1="139" x2="160" y2="160" stroke="currentColor" stroke-width="1.2"/>
        <line x1="122" y1="139" x2="160" y2="160" stroke="currentColor" stroke-width="1.2"/>
        <line x1="160" y1="160" x2="160" y2="202" stroke="currentColor" stroke-width="1.2"/>
      </svg>`;
  }

  function wmHudHorizonSVG() {
    return `
      <svg viewBox="0 0 360 240" fill="none" class="wm-float">
        <!-- Avionics AR/VR HUD Pitch Ladder & Attitude Horizon -->
        <path d="M36 42 L36 24 L62 24 M324 42 L324 24 L298 24 M36 198 L36 216 L62 216 M324 198 L324 216 L298 216" stroke="currentColor" stroke-width="1.8"/>
        <line x1="56" y1="120" x2="148" y2="120" stroke="currentColor" stroke-width="1.7"/>
        <line x1="212" y1="120" x2="304" y2="120" stroke="currentColor" stroke-width="1.7"/>
        <circle cx="180" cy="120" r="14" stroke="currentColor" stroke-width="1.5"/>
        <path d="M110 82 L152 82 L152 88 M250 82 L208 82 L208 88" stroke="currentColor" stroke-width="1.3"/>
        <path d="M110 158 L152 158 L152 152 M250 158 L208 158 L208 152" stroke="currentColor" stroke-width="1.3" stroke-dasharray="5 4"/>
        <line class="wm-stream" x1="76" y1="44" x2="284" y2="44" stroke="currentColor" stroke-width="1.1"/>
        <text x="150" y="38" fill="currentColor" font-family="monospace" font-size="10">HDG 270 · XR</text>
      </svg>`;
  }

  function renderAeroWatermarks(ctx) {
    let items = [];
    if (ctx === "saosc") {
      items = [
        { cls: "wm-pos-1", svg: wmQuadcopterSVG() },
        { cls: "wm-pos-6", svg: wmAirfoilFlowSVG() },
        { cls: "wm-pos-2", svg: wmAircraftPlanformSVG() },
        { cls: "wm-pos-3", svg: wmTurbofanSVG() },
        { cls: "wm-pos-4", svg: wmAstrolabeSVG() },
      ];
    } else if (ctx === "lakshya") {
      items = [
        { cls: "wm-pos-1", svg: wmSoundingRocketSVG() },
        { cls: "wm-pos-6", svg: wmCubeSatSVG() },
        { cls: "wm-pos-2", svg: wmAirfoilFlowSVG() },
        { cls: "wm-pos-3", svg: wmTurbofanSVG() },
        { cls: "wm-pos-4", svg: wmAstrolabeSVG() },
      ];
    } else if (ctx === "parallax") {
      items = [
        { cls: "wm-pos-1", svg: wmSpatialGyroSVG() },
        { cls: "wm-pos-6", svg: wmHudHorizonSVG() },
        { cls: "wm-pos-2", svg: wmAircraftPlanformSVG() },
        { cls: "wm-pos-3", svg: wmTurbofanSVG() },
        { cls: "wm-pos-4", svg: wmAstrolabeSVG() },
      ];
    } else {
      items = [
        { cls: "wm-pos-1", svg: wmTurbofanSVG() },
        { cls: "wm-pos-6", svg: wmAirfoilFlowSVG() },
        { cls: "wm-pos-2", svg: wmAircraftPlanformSVG() },
        { cls: "wm-pos-3", svg: wmSoundingRocketSVG() },
        { cls: "wm-pos-4", svg: wmAstrolabeSVG() },
      ];
    }
    return `
      <div class="aero-watermark-stage" aria-hidden="true">
        ${items.map((it) => `<div class="wm-item ${it.cls}">${it.svg}</div>`).join("")}
      </div>
    `;
  }

  function userMonogram(name) {
    return (name || "U")
      .split(/\s+/)
      .filter((w) => w && !/^(dr\.|prof\.|mr\.|ms\.)$/i.test(w))
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }

  // ---------------------------------------------------------------------------
  // Top Subdomain Bar & Header (Decluttered)
  // ---------------------------------------------------------------------------
  function renderTopBar() {
    const user = state.bootstrap.user;
    const subdomains = [
      { key: "hub", label: "avartan.in", dot: "#38BDF8" },
      { key: "saosc", label: "saosc.avartan.in", dot: "#14B8A6" },
      { key: "lakshya", label: "lakshya.avartan.in", dot: "#F97316" },
      { key: "parallax", label: "parallax.avartan.in", dot: "#A78BFA" },
      { key: "alumni", label: "alumni.avartan.in", dot: "#F59E0B" },
    ];

    return `
      <div class="subdomain-bar">
        <div class="container subdomain-bar-inner">
          <div class="subdomain-tabs">
            ${subdomains
              .map(
                (s) => `
              <button type="button" class="sub-pill ${state.context === s.key ? "active" : ""}" data-switch-ctx="${s.key}">
                <span class="sub-dot" style="background:${s.dot}"></span>
                ${s.label}
              </button>`
              )
              .join("")}
          </div>
          <div class="user-bar-actions">
            ${
              global.AvartanPWA && global.AvartanPWA.isStandalone()
                ? `<button type="button" class="sub-pill pwa-active-pill" id="btn-install-chrome-app" title="Running as Installed Avartan Chrome App"><span class="sub-dot" style="background:#34d399"></span>Chrome App</button>`
                : `<button type="button" class="sub-pill pwa-install-pill" id="btn-install-chrome-app" title="Install Avartan as a standalone Google Chrome App">&#8595; Install Chrome App</button>`
            }
            ${
              user
                ? `<button type="button" class="account-pill-dark" id="btn-open-account" aria-label="Account menu">
                    <span class="account-monogram">${esc(userMonogram(user.full_name))}</span>
                    <span>${esc(user.full_name)}</span>
                    <span class="role-tag">${esc(user.global_role)}</span>
                  </button>`
                : `<button type="button" class="sub-pill active" id="btn-open-auth">Sign In</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderHeader() {
    const user = state.bootstrap.user;
    const isHub = state.context === "hub";
    const isAlumniSite = state.context === "alumni";
    const club = state.clubData ? state.clubData.club : null;

    const brandName = isAlumniSite ? "Avartan Alumni" : isHub ? "Avartan" : club.short_name;
    const brandSub = isAlumniSite
      ? "SIT Aeronautical Alumni Network · alumni.avartan.in"
      : isHub
      ? "Department of Aeronautical Engineering · SIT Mangaluru"
      : `${club.name} · ${club.subdomain}`;

    let navItems = [];
    if (isAlumniSite) {
      navItems = [
        { id: "directory", label: "Meet Our Alumni" },
        { id: "qa", label: "Advice & Q&A" },
        { id: "components", label: "Components" },
        { id: "jobs", label: "Careers" },
        { id: "rd", label: "R&D Desk" },
        { id: "workshops", label: "Workshops" },
        { id: "challenges", label: "Challenges & Playbooks" },
        { id: "honours", label: "Honours" },
      ];
    } else if (isHub) {
      navItems = [
        { id: "overview", label: "Department Hub" },
        { id: "equipment", label: "Lab Gear" },
        { id: "alumni", label: "Alumni Portal" },
        { id: "idt", label: "IDT Showcase" },
        { id: "contributors", label: "Talent" },
        { id: "apply", label: "Apply" },
      ];
    } else {
      const vaultLabel =
        club.requires_vault_login
          ? state.clubData.inventory.locked
            ? "Lab Vault"
            : "Lab Inventory"
          : "XR Inventory";
      navItems = [
        { id: "overview", label: "About" },
        { id: "whatwedo", label: "What We Do" },
        { id: "workshops", label: "Workshops" },
        { id: "members", label: "Members" },
        { id: "inventory", label: vaultLabel },
        { id: "alumni", label: "Alumni" },
      ];
    }

    if (userCanGovern(user)) {
      navItems.push({ id: "governance", label: "Governance" });
    }

    return `
      <header class="site-header">
        <div class="container header-inner">
          <div class="brand-lockup" data-switch-ctx="${isHub ? "hub" : state.context}">
            <div class="brand-crest" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(-28 12 12)"/>
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(28 12 12)" opacity="0.65"/>
                <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
                <circle cx="19.2" cy="8.2" r="1.4" fill="#38BDF8" stroke="none"/>
              </svg>
            </div>
            <div>
              <h2 class="brand-title" style="flex-wrap:wrap;">${esc(brandName)}<span class="brand-sanskrit">${isHub || isAlumniSite ? "आवर्तन" : "Avartan · आवर्तन"}</span></h2>
              <p class="brand-sub">${esc(brandSub)}</p>
            </div>
          </div>
          <nav class="main-nav">
            ${navItems
              .map(
                (item) => `
              <button type="button" class="nav-btn ${state.tab === item.id ? "active" : ""}" data-tab="${item.id}">
                ${esc(item.label)}
              </button>`
              )
              .join("")}
          </nav>
        </div>
      </header>
    `;
  }

  // ---------------------------------------------------------------------------
  // Reusable Components: Member Cards, Photo Gallery & Flyer Cards
  // ---------------------------------------------------------------------------
  function renderMemberCard(m, idx = 0) {
    const topContrib = (m.contributions || [])[0];
    const primaryClub = (m.memberships || [])[0];
    const clubLine = primaryClub
      ? `<span class="badge badge-slate" style="border-color:${esc(clubAccent(primaryClub))}44;color:${esc(clubAccent(primaryClub))};margin-top:4px;">${esc(primaryClub.club_short_name)} · ${esc(primaryClub.club_role.replace("_", " "))}</span>`
      : "";
    const profileKey = m.usn || m.id;
    return `
      <div class="member-card reveal" style="--delay:${(idx % 6) * 50}ms">
        <div>
          <div class="member-head">
            ${UI.avatarHtml(m.full_name, m.avatar_url)}
            <div>
              <strong style="display:block;font-size:1.02rem;line-height:1.2;">${esc(m.full_name)}</strong>
              <div class="mono" style="font-size:0.73rem;color:var(--ink-subtle);margin-top:2px;">
                ${m.usn ? esc(m.usn) : esc(m.global_role.toUpperCase())}${m.batch_year ? ` · Batch ${esc(m.batch_year)}` : ""}
              </div>
              ${clubLine}
            </div>
          </div>
          <p style="margin:12px 0 8px;font-size:0.84rem;color:var(--ink-muted);line-height:1.48;">${esc(m.recruiter_headline || m.company_or_title)}</p>
          ${
            (m.skills_list || []).length
              ? `<div class="chip-row" style="margin-top:0;margin-bottom:10px;">
                  ${m.skills_list.slice(0, 3).map((s) => `<span class="chip">${esc(s)}</span>`).join("")}
                </div>`
              : ""
          }
          ${
            topContrib
              ? `<div class="contribution-preview">
                  <div style="font-size:0.69rem;font-weight:700;text-transform:uppercase;color:var(--accent-dark);margin-bottom:2px;">${esc(topContrib.impact_metric)}</div>
                  <strong style="display:block;font-size:0.82rem;color:var(--ink);">${esc(topContrib.title)}</strong>
                </div>`
              : ""
          }
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-top:1px solid var(--border);padding-top:12px;flex-wrap:wrap;">
          ${UI.socialLinksHtml(m)}
          <button type="button" class="btn btn-primary btn-xs" data-open-dossier="${esc(profileKey)}">Portfolio &rarr;</button>
        </div>
      </div>
    `;
  }

  function renderGallerySection(photos, clubSlug, canUpload) {
    const categories = ["All", "Club & Lab", "Sensors & Equipment", "Workshops & Competitions", "Team & People"];
    const filtered = (photos || []).filter((p) => state.galleryFilter === "All" || p.photo_category === state.galleryFilter);
    return `
      <div class="section-header">
        <div>
          <div class="section-kicker">LABORATORY &amp; EQUIPMENT GALLERY</div>
          <h2 class="section-title">Laboratories, Sensors, Workshops &amp; Team Gallery</h2>
          <p class="section-desc">Laboratory facilities, serialized instrumentation, workshops, and project teams. Select any photograph to view in full resolution.</p>
        </div>
        <div class="toolbar-group">
          ${canUpload && clubSlug !== "hub" ? `<button type="button" class="btn btn-primary btn-sm" id="btn-upload-photo">+ Upload Photo</button>` : ""}
        </div>
      </div>
      <div class="toolbar-group" style="margin-bottom:16px;">
        ${categories
          .map(
            (cat) => `
          <button type="button" class="btn btn-xs ${state.galleryFilter === cat ? "btn-primary" : "btn-secondary"}" data-gallery-filter="${esc(cat)}">
            ${esc(cat)}
          </button>`
          )
          .join("")}
      </div>
      <div class="gallery-grid">
        ${
          filtered.length
            ? filtered
                .map(
                  (p, idx) => `
              <div class="gallery-tile reveal" style="--delay:${(idx % 6) * 50}ms" data-open-photo="${p.id}">
                <img src="${esc(p.image_url)}" alt="${esc(p.title)}" loading="lazy" />
                <div class="gallery-overlay">
                  <div style="display:flex;justify-content:space-between;gap:6px;">
                    <span class="club-media-badge" style="position:static;">${esc(p.photo_category)}</span>
                    ${p.club_short_name ? `<span class="club-media-badge" style="position:static;">${esc(p.club_short_name)}</span>` : ""}
                  </div>
                  <div>
                    <div class="gallery-caption-title">${esc(p.title)}</div>
                    <div class="gallery-caption-sub">${esc(p.caption)}</div>
                  </div>
                </div>
              </div>`
                )
                .join("")
            : `<div class="card empty-state" style="grid-column:1/-1;">No photos in this category yet.</div>`
        }
      </div>
    `;
  }

  function renderFlyerCard(ev, idx = 0) {
    return `
      <div class="flyer-card reveal" style="--delay:${(idx % 6) * 55}ms">
        <div class="flyer-poster" data-open-flyer="${ev.id}">
          <img src="${esc(ev.flyer_image_url || "/static/images/hero-avartan.jpg")}" alt="${esc(ev.title)}" loading="lazy" />
          <div class="flyer-poster-scrim">
            <div class="flyer-poster-top">
              <span class="club-media-badge" style="position:static;">${esc(ev.event_type)}</span>
              ${ev.achievement_badge ? `<span class="badge badge-green">${esc(ev.achievement_badge)}</span>` : ""}
            </div>
            <div>
              <div class="flyer-poster-title">${esc(ev.title)}</div>
              <div class="flyer-poster-meta">${esc(ev.event_date)} · ${esc(ev.venue)}</div>
            </div>
          </div>
        </div>
        <div class="flyer-body">
          <div>
            ${ev.subtitle ? `<div style="font-size:0.8rem;font-weight:700;color:var(--accent-dark);margin-bottom:4px;">${esc(ev.subtitle)}</div>` : ""}
            <p style="margin:0;font-size:0.85rem;color:var(--ink-muted);line-height:1.5;">${esc(ev.summary)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;gap:8px;">
            <span class="chip">${ev.participants_count ? `${ev.participants_count} Participants` : esc(ev.club_short_name)}</span>
            <button type="button" class="btn btn-secondary btn-xs" data-open-flyer="${ev.id}">Inspect Brochure / Print &rarr;</button>
          </div>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Interactive Showcase Helpers: Callout Pins, Live Wind Tunnel, Mission Timeline
  // ---------------------------------------------------------------------------
  function renderCalloutPins(clubSlug) {
    const pins = CLUB_CALLOUT_PINS[clubSlug] || [];
    return pins
      .map(
        (p) => `
      <button type="button" class="callout-pin" style="left:${p.left};top:${p.top};" aria-label="${esc(p.title)}">
        <span class="callout-pin-card ${p.align || ""}">
          <span class="callout-pin-tag">${esc(p.tag)}</span>
          <span class="callout-pin-title">${esc(p.title)}</span>
          <span class="callout-pin-desc">${esc(p.desc)}</span>
        </span>
      </button>`
      )
      .join("");
  }

  function renderWindTunnelSection() {
    return `
      <div class="section-header">
        <div>
          <div class="section-kicker">INTERACTIVE AERODYNAMICS LABORATORY</div>
          <h2 class="section-title">Interactive NACA Airfoil Wind Tunnel</h2>
          <p class="section-desc">Adjust Angle of Attack, Airspeed, and Camber in real time—or drag vertically on the canvas—to inspect laminar streamlines, Bernoulli pressure fields, and stall vortex shedding.</p>
        </div>
        <div class="toolbar-group">
          <button type="button" class="btn btn-secondary btn-xs" data-wt-preset="2412">NACA 2412</button>
          <button type="button" class="btn btn-secondary btn-xs" data-wt-preset="0012">NACA 0012</button>
          <button type="button" class="btn btn-secondary btn-xs" data-wt-preset="4415">NACA 4415 High-Lift</button>
          <button type="button" class="btn btn-danger btn-xs" data-wt-preset="stall">Trigger Stall (18°)</button>
        </div>
      </div>

      <div class="sim-studio-card reveal">
        <div class="sim-studio-grid">
          <div class="sim-canvas-pane">
            <canvas id="avartan-wind-tunnel"></canvas>
          </div>
          <div class="sim-controls-pane">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="mono" style="font-size:0.72rem;color:#7dd3fc;font-weight:700;letter-spacing:0.08em;" id="wt-naca-label">NACA 2412</span>
              <span class="sim-regime-pill" id="wt-regime-pill">Attached Laminar</span>
            </div>

            <div class="sim-slider-group">
              <div class="sim-slider-head"><span>Angle of Attack (α)</span><strong id="wt-aoa-val">6.0°</strong></div>
              <input class="sim-range" type="range" id="wt-aoa-slider" min="-6" max="22" step="0.5" value="6" />
            </div>

            <div class="sim-slider-group">
              <div class="sim-slider-head"><span>Freestream Airspeed (V∞)</span><strong id="wt-speed-val">42 m/s</strong></div>
              <input class="sim-range" type="range" id="wt-speed-slider" min="10" max="85" step="1" value="42" />
            </div>

            <div class="sim-slider-group">
              <div class="sim-slider-head"><span>Airfoil Camber</span><strong id="wt-camber-val">2%</strong></div>
              <input class="sim-range" type="range" id="wt-camber-slider" min="0" max="6" step="1" value="2" />
            </div>

            <div class="sim-telemetry-grid">
              <div class="sim-metric"><span>Lift Coeff (CL)</span><strong id="wt-cl-val">0.84</strong></div>
              <div class="sim-metric"><span>Drag Coeff (CD)</span><strong id="wt-cd-val">0.054</strong></div>
              <div class="sim-metric"><span>Glide Ratio (L/D)</span><strong id="wt-ld-val">15.6</strong></div>
              <div class="sim-metric"><span>Reynolds (Re)</span><strong id="wt-re-val">7.9×10⁵</strong></div>
            </div>

            <div class="toolbar-group" style="justify-content:space-between;">
              <button type="button" class="sub-pill active" id="wt-toggle-pressure">Pressure Glow</button>
              <button type="button" class="sub-pill active" id="wt-toggle-vectors">Force Vectors</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderMissionTimelineSection() {
    const idx = Math.max(0, Math.min(MISSION_TIMELINE.length - 1, state.timelineIndex));
    const active = MISSION_TIMELINE[idx];
    const pts = [
      [45, 92],
      [215, 76],
      [385, 58],
      [555, 42],
      [725, 28],
      [895, 16],
    ];
    const fullPath = `M${pts[0][0]},${pts[0][1]} C140,86 290,68 385,58 C490,46 650,34 895,16`;
    const progPts = pts.slice(0, idx + 1);
    const activePoly = progPts.map((p) => `${p[0]},${p[1]}`).join(" ");

    return `
      <div class="section-header">
        <div>
          <div class="section-kicker">DEPARTMENTAL MILESTONES · 2019 — 2026</div>
          <h2 class="section-title">Avartan Aeronautical Trajectory</h2>
          <p class="section-desc">Explore how the Department of Aeronautical Engineering's student laboratories evolved from open-source RC trainers to sounding rockets, AR/VR digital twins, and the Avartan Alumni Portal.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-timeline-play">
          ${state.timelinePlaying ? "❚❚ Pause Evolution" : "▶ Play Evolution"}
        </button>
      </div>

      <div class="timeline-stage-card reveal">
        <div class="timeline-curve-wrap">
          <svg class="timeline-curve-svg" viewBox="0 0 940 112" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="tlGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#38bdf8"/>
                <stop offset="60%" stop-color="#a78bfa"/>
                <stop offset="100%" stop-color="#fde68a"/>
              </linearGradient>
            </defs>
            <path d="${fullPath}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="2" stroke-dasharray="6 6"/>
            ${progPts.length > 1 ? `<polyline points="${activePoly}" fill="none" stroke="url(#tlGrad)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
            ${pts
              .map(
                (p, i) => `
              <circle cx="${p[0]}" cy="${p[1]}" r="${i === idx ? 7 : 4.5}" fill="${i <= idx ? "#fde68a" : "#334155"}" stroke="${i === idx ? "#38bdf8" : "rgba(255,255,255,0.4)"}" stroke-width="${i === idx ? 3 : 1.5}"/>
              ${i === idx ? `<circle cx="${p[0]}" cy="${p[1]}" r="14" fill="none" stroke="#7dd3fc" stroke-width="1.2" opacity="0.65"/>` : ""}`
              )
              .join("")}
          </svg>
        </div>

        <div class="timeline-year-rail">
          ${MISSION_TIMELINE.map(
            (m, i) => `
            <button type="button" class="timeline-node-btn ${i === idx ? "active" : ""}" data-tl-index="${i}">
              <span class="timeline-node-year">${esc(m.year)}</span>
              <span class="timeline-node-label">${esc(m.short)}</span>
            </button>`
          ).join("")}
        </div>

        <div class="timeline-detail-panel">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
              <span class="tier-seal laureate" style="font-size:0.66rem;padding:3px 10px;">${esc(active.year)} · ${esc(active.club)}</span>
              <span class="mono" style="font-size:0.74rem;color:#7dd3fc;">${esc(active.metric)}</span>
            </div>
            <h3 style="margin:0 0 6px;color:#ffffff;font-size:1.2rem;">${esc(active.title)}</h3>
            <p style="margin:0;font-size:0.87rem;color:rgba(226,232,240,0.88);line-height:1.6;">${esc(active.desc)}</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end;">
            <div class="mono" style="font-size:0.72rem;color:#94a3b8;">MILESTONE ${idx + 1} OF ${MISSION_TIMELINE.length}</div>
            <div class="toolbar-group">
              <button type="button" class="btn btn-hero-ghost btn-xs" id="btn-tl-prev" ${idx === 0 ? "disabled" : ""}>&larr; Prev</button>
              <button type="button" class="btn btn-hero btn-xs" id="btn-tl-next" ${idx === MISSION_TIMELINE.length - 1 ? "disabled" : ""}>Next &rarr;</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // HUB VIEWS (avartan.in)
  // ---------------------------------------------------------------------------
  function renderHubHero() {
    const inst = state.bootstrap.institution;
    return `
      <section class="hero">
        <img class="hero-bg-img" src="/static/images/hero-avartan.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Department of Aeronautical Engineering · ${esc(inst.college)}</div>
            <h1><span class="hero-accent-word">Avartan (आवर्तन)</span> — Aeronautical Labs, Talent &amp; Alumni</h1>
            <p>
              The returning cycle of aeronautical engineering wisdom at SIT Valachil—uniting <strong>SAOSC</strong>, <strong>Srinivas Lakshya</strong>, and <strong>Aero Parallax</strong> with verified student portfolios, serialized hardware vaults, and non-monetary alumni mentorship.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" data-tab="alumni">Explore Alumni Portal</button>
              <button type="button" class="btn btn-hero-ghost" id="btn-watch-reel" data-reel-launch="hub">&#9654; Watch Showcase Reel</button>
              <button type="button" class="btn btn-hero-ghost" data-tab="contributors">Recruiter Portfolios</button>
            </div>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">AVARTAN · SIT MANGALURU</div>
            <div class="hero-meta-row"><span>Head of Department</span><strong>${esc(inst.hod)}</strong></div>
            <div class="hero-meta-row"><span>Network</span><strong>avartan.in + 4 Subdomains</strong></div>
            <div class="hero-meta-row"><span>Alumni Charter</span><strong>In-Kind &amp; Mentorship Only</strong></div>
          </div>
        </div>
      </section>
    `;
  }

  function renderHubOverview() {
    const user = state.bootstrap.user;
    const stats = state.bootstrap.stats || {};
    const clubs = state.bootstrap.clubs || [];
    const contributors = state.hubData.featured_contributors || [];
    const flyers = state.hubData.events_media || [];
    const gallery = state.hubData.gallery_preview || [];
    const pulse = state.hubData.pulse || {};
    const latestPost = (state.hubData.progress_posts || [])[0] || null;
    const upcomingSessions = (state.hubData.alumni && state.hubData.alumni.upcoming_sessions) || [];
    const nextWorkshop = upcomingSessions[0] || null;
    const registeredSessions = upcomingSessions.filter((s) => s.is_registered);
    const activeMemberships = user ? (user.memberships || []).filter((m) => m.status === "active") : [];
    const quickBarHtml = user
      ? `<div class="card student-quick-bar animate-in" style="margin-top:20px;margin-bottom:18px;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border-left:4px solid var(--accent);">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="badge badge-blue">${esc(user.full_name)}</span>
            <span class="mono" style="font-size:0.78rem;color:var(--ink-muted);">${esc(user.usn || user.alumni_reg_no || user.global_role)}</span>
            ${
              activeMemberships.length
                ? activeMemberships
                    .map(
                      (m) =>
                        `<button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="${esc(m.club_slug)}">${esc(m.club_short_name)} (${esc(m.club_role.replace("_", " "))})</button>`
                    )
                    .join("")
                : `<button type="button" class="btn btn-secondary btn-xs" data-tab="apply">Not yet in a lab · Apply &rarr;</button>`
            }
            <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="alumni" data-open-tab="workshops">${registeredSessions.length} Registered Workshop${registeredSessions.length === 1 ? "" : "s"}</button>
            <button type="button" class="btn btn-secondary btn-xs" data-tab="equipment">${
              state.borrowData
                ? `${(state.borrowData.summary && state.borrowData.summary.my_pending) || 0} Pending / ${(state.borrowData.my_requests || []).length} Loans`
                : "Check My Loans"
            }</button>
          </div>
          <div class="toolbar-group" style="gap:6px;">
            <button type="button" class="btn btn-primary btn-xs" data-tab="equipment">Lab Gear</button>
            <button type="button" class="btn btn-secondary btn-xs" data-open-dossier="${esc(user.usn || user.id)}">My Dossier</button>
            ${userCanGovern(user) ? `<button type="button" class="btn btn-secondary btn-xs" data-tab="governance">Governance</button>` : ""}
          </div>
        </div>`
      : "";

    const pulseStripHtml = `
      <section class="pulse-strip animate-in" style="margin-top:${user ? "0" : "20px"};margin-bottom:26px;">
        <div class="section-header" style="margin-bottom:12px;">
          <div>
            <div class="section-kicker">LIVE DEPARTMENT FEED · REPEAT-VISIT HUB</div>
            <h2 class="section-title" style="margin-bottom:2px;">Department Pulse — This Week at Avartan</h2>
          </div>
          <span class="badge badge-blue">Updated Live</span>
        </div>
        <div class="pulse-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
          <div class="card card-hover pulse-card" style="padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div class="mono" style="font-size:0.7rem;color:var(--accent-dark);font-weight:700;text-transform:uppercase;">Lab Milestones · ${pulse.latest_posts || 0} Logged</div>
              <strong style="display:block;font-size:0.95rem;margin-top:4px;color:var(--ink);">${latestPost ? esc(latestPost.title) : "Recent Laboratory Progress"}</strong>
              <div style="font-size:0.79rem;color:var(--ink-muted);margin-top:3px;">${latestPost ? `${esc(latestPost.club_short_name)} · ${esc(latestPost.category || "Lab Update")}` : "Explore student builds across SAOSC, Lakshya & Parallax."}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="${latestPost ? esc(latestPost.club_slug) : "saosc"}">Inspect Lab &rarr;</button>
          </div>
          <div class="card card-hover pulse-card" style="padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div class="mono" style="font-size:0.7rem;color:var(--accent-dark);font-weight:700;text-transform:uppercase;">Upcoming Workshops · ${pulse.upcoming_workshops || 0} Open</div>
              <strong style="display:block;font-size:0.95rem;margin-top:4px;color:var(--ink);">${nextWorkshop ? esc(nextWorkshop.title) : "Alumni-Led Technical Sessions"}</strong>
              <div style="font-size:0.79rem;color:var(--ink-muted);margin-top:3px;">${nextWorkshop ? `${esc(nextWorkshop.proposed_date)} · ${esc(nextWorkshop.delivery_mode)}` : "Register seats for upcoming aeronautical talks."}</div>
            </div>
            <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="alumni" data-open-tab="workshops">View Workshops &rarr;</button>
          </div>
          <div class="card card-hover pulse-card" style="padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div class="mono" style="font-size:0.7rem;color:var(--accent-dark);font-weight:700;text-transform:uppercase;">Alumni Design Challenges · ${pulse.open_challenges || 0} Active</div>
              <strong style="display:block;font-size:0.95rem;margin-top:4px;color:var(--ink);">Non-Monetary Skill Briefs &amp; Playbooks</strong>
              <div style="font-size:0.79rem;color:var(--ink-muted);margin-top:3px;">Submit solutions via USN for verified portfolio endorsements.</div>
            </div>
            <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="alumni" data-open-tab="challenges">Open Challenges &rarr;</button>
          </div>
          <div class="card card-hover pulse-card" style="padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div class="mono" style="font-size:0.7rem;color:var(--accent-dark);font-weight:700;text-transform:uppercase;">Careers &amp; Lab Needs</div>
              <strong style="display:block;font-size:0.95rem;margin-top:4px;color:var(--ink);">${pulse.active_jobs || 0} Roles · ${pulse.open_component_needs || 0} Hardware Needs</strong>
              <div style="font-size:0.79rem;color:var(--ink-muted);margin-top:3px;">Internships with verified dossiers and direct lab component requests.</div>
            </div>
            <div class="toolbar-group" style="gap:6px;">
              <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="alumni" data-open-tab="jobs">Careers</button>
              <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="alumni" data-open-tab="components">Components</button>
            </div>
          </div>
        </div>
      </section>
    `;

    return `
      ${renderHubHero()}
      <div class="container page-body page-transition">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Subdomain Labs</div>
            <div class="kpi-value">${stats.clubs_count}</div>
            <div class="kpi-sub">SAOSC · Lakshya · Parallax</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Selected Members</div>
            <div class="kpi-value">${stats.selected_members}</div>
            <div class="kpi-sub">HOD-verified portfolios</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Serialized Hardware</div>
            <div class="kpi-value">${stats.tracked_components}</div>
            <div class="kpi-sub">QR-logged lab assets</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Alumni Sessions</div>
            <div class="kpi-value">${stats.alumni_sessions}</div>
            <div class="kpi-sub">Alumni-led technical workshops</div>
          </div>
        </div>

        ${quickBarHtml}
        ${pulseStripHtml}

        <div class="section-header">
          <div>
            <div class="section-kicker">SUBDOMAIN NETWORK</div>
            <h2 class="section-title">Three Specialized Aerospace Labs</h2>
            <p class="section-desc">Each lab operates its own portal with About Us, Workshops &amp; Brochures, Associated Members, and hardware vault.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-tab="equipment">Apply for Lab Sensors &amp; Actuators &rarr;</button>
        </div>

        <div class="grid-3">
          ${clubs
            .map(
              (c, idx) => `
            <div class="card card-hover club-card reveal" style="--delay:${idx * 60}ms">
              <div class="club-card-media">
                <div class="club-card-media-inner">
                  <img src="${CLUB_IMAGES[c.slug] || "/static/images/hero-avartan.jpg"}" alt="${esc(c.name)}" />
                  <span class="club-media-badge">${esc(c.subdomain)}</span>
                </div>
                ${renderCalloutPins(c.slug)}
              </div>
              <div class="club-card-body">
                <div>
                  <h3>${esc(c.name)}</h3>
                  <p>${esc(c.description)}</p>
                </div>
                <div>
                  <div class="club-metrics">
                    <div><strong>${c.member_count}</strong><span>Members</span></div>
                    <div><strong>${c.asset_count}</strong><span>Assets</span></div>
                    <div><strong>${c.open_needs}</strong><span>Open Needs</span></div>
                  </div>
                  <div style="margin-top:14px;">
                    <button type="button" class="btn btn-primary btn-sm" style="width:100%;background:${esc(clubAccent(c))};box-shadow:none;" data-switch-ctx="${esc(c.slug)}">Explore ${esc(c.short_name)} &rarr;</button>
                  </div>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>

        ${renderWindTunnelSection()}

        <div class="section-header">
          <div>
            <div class="section-kicker">RECRUITER ECOSYSTEM</div>
            <h2 class="section-title">Featured Student Talent</h2>
            <p class="section-desc">HOD-verified engineering records, competition wins, and direct LinkedIn profiles ready for recruiters.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-tab="contributors">View All Talent &rarr;</button>
        </div>

        <div class="member-grid">
          ${contributors.slice(0, 3).map((m, idx) => renderMemberCard(m, idx)).join("")}
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">WORKSHOPS, COMPETITIONS &amp; GALLERY</div>
            <h2 class="section-title">Recent Flyers, Brochures &amp; Laboratory Highlights</h2>
            <p class="section-desc">Documentation from technical workshops, inter-college competitions, and laboratory test benches.</p>
          </div>
        </div>

        <div class="flyer-grid" style="margin-bottom:24px;">
          ${flyers.slice(0, 3).map((ev, idx) => renderFlyerCard(ev, idx)).join("")}
        </div>

        ${
          gallery.length
            ? `<div class="gallery-strip-4">
                ${gallery
                  .slice(0, 4)
                  .map(
                    (p, idx) => `
                  <div class="gallery-tile reveal" style="--delay:${idx * 45}ms" data-open-photo="${p.id}">
                    <img src="${esc(p.image_url)}" alt="${esc(p.title)}" loading="lazy" />
                    <div class="gallery-overlay">
                      <div class="gallery-caption-title">${esc(p.title)}</div>
                      <div class="gallery-caption-sub">${esc(p.photo_category)}</div>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        ${renderMissionTimelineSection()}

        ${renderIdtGlimpseBand(
          state.hubData.idt_preview || [],
          state.hubData.idt_summary || {},
          state.hubData.idt_portal_url || "https://sitmng.ac.in/idt/",
          "Student Innovation & Design Thinking (SITMNG SIDE)"
        )}

        ${renderNonMonetaryBanner("hub")}
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // UNIFIED CROSS-LAB SENSOR & ACTUATOR REQUISITION PORTAL (avartan.in · Lab Gear)
  // ---------------------------------------------------------------------------
  function renderEquipmentBorrowView() {
    const user = state.bootstrap.user;
    const clubs = state.bootstrap.clubs || [];

    if (!user) {
      return `
        <section class="hero hero-compact">
          <img class="hero-bg-img" src="/static/images/gallery-sensors-kit.jpg" alt="" />
          ${heroOrbitSVG()}
          <div class="container hero-inner animate-in">
            <div class="hero-copy">
              <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Unified Sensor &amp; Actuator Requisition Desk · All 3 Laboratories</div>
              <h1>Apply for <span class="hero-accent-word">Laboratory Sensors &amp; Actuators</span></h1>
              <p>
                Browse live stock across <strong>SAOSC</strong>, <strong>Srinivas Lakshya</strong>, and <strong>Aero Parallax</strong>, and submit borrow applications mapped to your SIT USN.
              </p>
              <div class="hero-actions">
                <button type="button" class="btn btn-hero" id="btn-borrow-signin">Sign In with Enrollment Number (USN)</button>
                <button type="button" class="btn btn-hero-ghost" data-tab="apply">Apply for Club Membership</button>
              </div>
            </div>
          </div>
        </section>

        <div class="container page-body page-transition">
          <div class="vault-login-shell animate-in">
            <div class="vault-login-info">
              <div>
                <span class="charter-badge" style="margin-bottom:12px;">Member &amp; Student Requisition Access</span>
                <h2 style="margin:0 0 8px;color:#fff;font-size:1.45rem;">Digitized Sensor &amp; Actuator Borrowing</h2>
                <p style="margin:0;color:rgba(226,232,240,0.88);font-size:0.88rem;line-height:1.58;">
                  Sign in with your <strong>SIT Enrollment Number (USN)</strong>, <strong>Alumni Code</strong>, or institutional email to inspect live quantities, serial units, and No-Dues clearance.
                </p>
              </div>
              <div class="vault-stat-grid">
                <div class="vault-stat-box"><strong>${clubs.length || 3} Labs</strong><span>SAOSC · Lakshya · Parallax</span></div>
                <div class="vault-stat-box"><strong>USN Mapped</strong><span>Zero-Retype Identity</span></div>
                <div class="vault-stat-box"><strong>Serial Tracked</strong><span>QR Digital Logbook</span></div>
                <div class="vault-stat-box"><strong>HOD Oversight</strong><span>Propulsion Safety Sign-Off</span></div>
              </div>
            </div>
            <div class="vault-login-form-pane">
              <h3 style="margin:0 0 8px;font-size:1.15rem;">How Laboratory Borrowing Works</h3>
              <ol style="margin:0 0 18px;padding-left:18px;font-size:0.86rem;color:var(--ink-muted);line-height:1.7;">
                <li>Sign in with your <strong>SIT USN</strong> and filter sensors, actuators, DAQ kits, or XR hardware.</li>
                <li>Submit a requisition specifying dates and project purpose — your profile maps automatically.</li>
                <li>Club Custodians, Leads, or the <strong>Head of Department (HOD)</strong> approve and issue a specific serial unit into the digital logbook.</li>
              </ol>
              <button type="button" class="btn btn-primary" style="width:100%;" id="btn-borrow-signin-card">Sign In to Browse &amp; Apply for Lab Hardware &rarr;</button>
            </div>
          </div>
        </div>
      `;
    }

    const data = state.borrowData;
    if (!data) {
      return `<div class="container page-body"><div class="card empty-state">Loading cross-laboratory sensor and actuator registry…</div></div>`;
    }

    const sum = data.summary || {};
    const items = data.items || [];
    const myReqs = data.my_requests || [];
    const manageReqs = data.manageable_requests || [];
    const managedClubs = data.managed_clubs || [];
    const categories = data.categories || [];

    const clubFilters = [
      { key: "all", label: `All 3 Labs (${items.length})` },
      { key: "saosc", label: "SAOSC" },
      { key: "lakshya", label: "Srinivas Lakshya" },
      { key: "parallax", label: "Aero Parallax" },
    ];

    const q = state.borrowSearch.trim().toLowerCase();
    const filteredItems = items.filter((i) => {
      const clubOk = state.borrowClubFilter === "all" || i.club_slug === state.borrowClubFilter;
      const catOk = state.borrowCatFilter === "all" || i.category === state.borrowCatFilter;
      const searchOk =
        !q ||
        i.asset_tag.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        (i.category || "").toLowerCase().includes(q) ||
        (i.manufacturer || "").toLowerCase().includes(q) ||
        (i.model_number || "").toLowerCase().includes(q) ||
        (i.specs || "").toLowerCase().includes(q) ||
        (i.club_short_name || "").toLowerCase().includes(q);
      return clubOk && catOk && searchOk;
    });

    let subBody = "";
    if (state.borrowSubtab === "catalog") {
      subBody = `
        <div class="toolbar" style="margin-bottom:18px;">
          <div class="toolbar-group">
            ${clubFilters
              .map(
                (f) => `
              <button type="button" class="btn btn-xs ${state.borrowClubFilter === f.key ? "btn-primary" : "btn-secondary"}" data-borrow-club="${esc(f.key)}">
                ${esc(f.label)}
              </button>`
              )
              .join("")}
          </div>
          <div class="toolbar-group">
            <select class="select" style="width:auto;" id="borrow-cat-select">
              <option value="all">All Hardware Categories</option>
              ${categories
                .map((cat) => `<option value="${esc(cat)}" ${state.borrowCatFilter === cat ? "selected" : ""}>${esc(cat)}</option>`)
                .join("")}
            </select>
            <input class="input input-inline" id="borrow-search-input" value="${esc(state.borrowSearch)}" placeholder="Search sensor, servo, Pitot, LiDAR, Quest…" />
          </div>
        </div>

        <div class="grid-2">
          ${
            filteredItems.length
              ? filteredItems
                  .map((i, idx) => {
                    const pct = i.total_qty > 0 ? Math.round((i.available_qty / i.total_qty) * 100) : 0;
                    const barColor = pct === 0 ? "var(--crimson)" : pct < 50 ? "var(--amber)" : "var(--emerald)";
                    const policyClass = i.requires_faculty_signoff
                      ? "badge-red"
                      : i.allow_non_member_borrow
                      ? "badge-green"
                      : "badge-amber";
                    return `
                  <div class="card card-hover reveal" style="--delay:${(idx % 6) * 45}ms;display:flex;flex-direction:column;justify-content:space-between;gap:12px;border-top:3px solid ${esc(clubAccent(i.club_slug || i.accent_color, "var(--accent)"))};">
                    <div>
                      <div style="display:flex;gap:12px;align-items:flex-start;">
                        ${i.image_url ? `<img class="hw-thumb" src="${esc(i.image_url)}" alt="${esc(i.name)}" style="width:68px;height:68px;" />` : ""}
                        <div style="flex:1;min-width:0;">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                            <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                              <span class="asset-tag-pill">${esc(i.asset_tag)}</span>
                              <span class="badge badge-slate" style="color:${esc(clubAccent(i.club_slug || i.accent_color))}">${esc(i.club_short_name)}</span>
                              <span class="chip">${esc(i.category)}</span>
                            </div>
                            ${UI.statusBadge(i.condition_status)}
                          </div>
                          <h3 style="margin:3px 0 2px;font-size:1.02rem;">${esc(i.name)}</h3>
                          <div style="font-size:0.76rem;color:var(--ink-subtle);">
                            ${esc(i.manufacturer || "Laboratory Standard")}${i.model_number ? ` · <span class="mono">${esc(i.model_number)}</span>` : ""} · ${esc(i.bin_location)}
                          </div>
                        </div>
                      </div>

                      ${i.specs ? `<p style="margin:10px 0 8px;font-size:0.82rem;color:var(--ink-muted);line-height:1.5;">${esc(i.specs)}</p>` : ""}

                      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.78rem;margin:8px 0 4px;">
                        <span>Available: <strong style="color:${i.available_qty > 0 ? "var(--emerald)" : "var(--crimson)"}">${i.available_qty}</strong> / ${i.total_qty} ${esc(i.unit)}</span>
                        <span class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">${(i.available_serials || []).length} ready serial(s)</span>
                      </div>
                      <div class="stock-meter" style="margin-bottom:8px;"><div class="stock-meter-fill" style="width:${pct}%;background:${barColor};"></div></div>

                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <span class="badge ${policyClass}">${esc(i.access_note)}</span>
                        ${i.donor_name ? `<span class="donor-chip">★ Contributed by ${esc(i.donor_name)}</span>` : ""}
                      </div>
                    </div>

                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--border);padding-top:10px;">
                      <button type="button" class="btn btn-secondary btn-xs" data-switch-ctx="${esc(i.club_slug)}" data-open-tab="inventory">Open ${esc(i.club_short_name)} Vault</button>
                      <div class="toolbar-group">
                        ${
                          i.can_manage && i.available_qty > 0
                            ? `<button type="button" class="btn btn-secondary btn-xs" data-issue-borrow-hub="${i.id}">Issue Directly</button>`
                            : ""
                        }
                        ${
                          i.can_apply
                            ? `<button type="button" class="btn btn-primary btn-xs" data-apply-borrow-hub="${i.id}">Apply to Borrow</button>`
                            : i.available_qty <= 0
                            ? `<button type="button" class="btn btn-secondary btn-xs" disabled>All Units Out</button>`
                            : `<button type="button" class="btn btn-secondary btn-xs" disabled title="${esc(i.access_note)}">${esc(i.club_short_name)} Members Only</button>`
                        }
                      </div>
                    </div>
                  </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No sensors, actuators, or laboratory equipment match the current filter.</div>`
          }
        </div>
      `;
    } else if (state.borrowSubtab === "mine") {
      subBody = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Requisition Code</th>
                <th>Lab &amp; Hardware</th>
                <th>Qty &amp; Schedule</th>
                <th>Project Purpose</th>
                <th>Status</th>
                <th>Issued Serial / Review Note</th>
              </tr>
            </thead>
            <tbody>
              ${
                myReqs.length
                  ? myReqs
                      .map(
                        (r) => `
                    <tr>
                      <td class="mono" style="font-weight:700;">${esc(r.requisition_code)}</td>
                      <td>
                        <span class="badge badge-slate" style="color:${esc(clubAccent(r.club_slug || r.accent_color))}">${esc(r.club_short_name)}</span>
                        <span class="asset-tag-pill" style="margin-left:4px;">${esc(r.asset_tag)}</span><br/>
                        <strong style="display:block;margin-top:3px;">${esc(r.item_name)}</strong>
                        <small style="color:var(--ink-subtle);">${esc(r.bin_location)}</small>
                      </td>
                      <td class="mono" style="font-size:0.78rem;white-space:nowrap;">
                        ×${r.quantity_requested} ${esc(r.unit)}<br/>
                        ${esc(r.needed_from)} &rarr; ${esc(r.expected_return_date)}
                      </td>
                      <td style="font-size:0.83rem;">${esc(r.project_purpose)}</td>
                      <td>${UI.statusBadge(r.status)}</td>
                      <td style="font-size:0.8rem;">
                        ${r.issued_serial ? `<div class="mono" style="color:var(--emerald);font-weight:700;">S/N: ${esc(r.issued_serial)}</div>` : r.preferred_serial ? `<div class="mono" style="color:var(--ink-subtle);">Pref: ${esc(r.preferred_serial)}</div>` : ""}
                        ${r.issued_due_date ? `<div class="mono" style="font-size:0.74rem;">Due: ${esc(r.issued_due_date)}</div>` : ""}
                        ${r.review_note ? `<div style="color:var(--ink-muted);margin-top:2px;">${esc(r.review_note)}</div>` : r.status === "pending" ? `<span style="color:var(--ink-subtle);">Awaiting Custodian / HOD approval</span>` : "—"}
                      </td>
                    </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="6" class="empty-state">You have not submitted any sensor or actuator borrow applications yet. Browse all 3 labs to apply.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    } else {
      subBody = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Requisition</th>
                <th>Applicant (USN)</th>
                <th>Lab &amp; Hardware</th>
                <th>Schedule &amp; Purpose</th>
                <th>Status</th>
                <th>Custodian / HOD Action</th>
              </tr>
            </thead>
            <tbody>
              ${
                manageReqs.length
                  ? manageReqs
                      .map(
                        (r) => `
                    <tr>
                      <td class="mono" style="font-weight:700;">${esc(r.requisition_code)}</td>
                      <td>
                        <strong>${esc(r.requester_name)}</strong><br/>
                        <button type="button" class="btn btn-secondary btn-xs mono" style="margin-top:3px;padding:2px 7px;" data-open-dossier="${esc(r.requester_usn)}">${esc(r.requester_usn)}</button>
                        ${r.borrower_has_overdue ? `<div style="margin-top:4px;"><span class="badge badge-red">Overdue Loan Active</span></div>` : ""}
                      </td>
                      <td>
                        <span class="badge badge-slate" style="color:${esc(clubAccent(r.club_slug || r.accent_color))}">${esc(r.club_short_name)}</span>
                        <span class="asset-tag-pill" style="margin-left:4px;">${esc(r.asset_tag)}</span><br/>
                        <strong style="display:block;margin-top:3px;">${esc(r.item_name)}</strong>
                        <small style="color:var(--ink-subtle);">Req ×${r.quantity_requested} · Avail ${r.available_qty} ${esc(r.unit)}</small>
                        ${r.requires_faculty_signoff ? `<div style="margin-top:3px;"><span class="badge badge-red">HOD Sign-Off Required</span></div>` : ""}
                      </td>
                      <td style="font-size:0.82rem;">
                        <div class="mono" style="font-size:0.75rem;color:var(--ink-subtle);">${esc(r.needed_from)} &rarr; ${esc(r.expected_return_date)}${r.preferred_serial ? ` · Pref: ${esc(r.preferred_serial)}` : ""}</div>
                        <div style="margin-top:3px;">${esc(r.project_purpose)}</div>
                      </td>
                      <td>
                        ${UI.statusBadge(r.status)}
                        ${r.issued_serial ? `<div class="mono" style="font-size:0.72rem;color:var(--emerald);margin-top:3px;">${esc(r.issued_serial)}</div>` : ""}
                      </td>
                      <td>
                        ${
                          r.status === "pending"
                            ? `<div class="toolbar-group">
                                <button type="button" class="btn btn-success btn-xs" data-review-borrow="${r.id}" data-borrow-decision="approve_and_issue">Approve &amp; Issue</button>
                                <button type="button" class="btn btn-danger btn-xs" data-review-borrow="${r.id}" data-borrow-decision="reject">Decline</button>
                              </div>`
                            : `<span style="font-size:0.78rem;color:var(--ink-subtle);">${esc(r.review_note || "Processed")}</span>`
                        }
                      </td>
                    </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="6" class="empty-state">No pending hardware borrow applications across your supervised laboratories.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      <section class="hero hero-compact">
        <img class="hero-bg-img" src="/static/images/gallery-sensors-kit.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Unified Lab Gear Desk · SAOSC · Srinivas Lakshya · Aero Parallax</div>
            <h1>Sensors, Actuators &amp; <span class="hero-accent-word">Lab Hardware Requisitions</span></h1>
            <p>
              Apply for sensors, servos, flight controllers, DAQ instrumentation, and XR rigs across all three SIT Aeronautical laboratories. Your profile (<strong class="mono">${esc(user.usn || user.alumni_reg_no || user.email)}</strong>) maps automatically with zero re-entry.
            </p>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">LIVE CROSS-LAB AVAILABILITY</div>
            <div class="hero-meta-row"><span>SAOSC Stock Ready</span><strong>${sum.saosc_available || 0} SKUs</strong></div>
            <div class="hero-meta-row"><span>Srinivas Lakshya Ready</span><strong>${sum.lakshya_available || 0} SKUs</strong></div>
            <div class="hero-meta-row"><span>Aero Parallax Ready</span><strong>${sum.parallax_available || 0} SKUs</strong></div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Available Across 3 Labs</div>
            <div class="kpi-value">${sum.available_skus || 0}</div>
            <div class="kpi-sub">of ${sum.total_skus || 0} cataloged hardware SKUs</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">SAOSC Sensors &amp; Actuators</div>
            <div class="kpi-value">${sum.saosc_available || 0}</div>
            <div class="kpi-sub">Pixhawk, LiDAR, Pitot, servos, motors</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Lakshya &amp; Parallax Gear</div>
            <div class="kpi-value">${(sum.lakshya_available || 0) + (sum.parallax_available || 0)}</div>
            <div class="kpi-sub">CubeSat bus, DAQ, Meta Quest 3 rigs</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">${managedClubs.length ? "Pending Approvals" : "My Active Applications"}</div>
            <div class="kpi-value">${managedClubs.length ? sum.manageable_pending || 0 : sum.my_pending || 0}</div>
            <div class="kpi-sub">${managedClubs.length ? "Awaiting Custodian / HOD release" : `${myReqs.length} total requisition(s)`}</div>
          </div>
        </div>

        <div class="subtab-bar">
          <button type="button" class="subtab-btn ${state.borrowSubtab === "catalog" ? "active" : ""}" data-borrow-subtab="catalog">Browse All 3 Labs (${items.length})</button>
          <button type="button" class="subtab-btn ${state.borrowSubtab === "mine" ? "active" : ""}" data-borrow-subtab="mine">My Applications (${myReqs.length})</button>
          ${
            managedClubs.length
              ? `<button type="button" class="subtab-btn ${state.borrowSubtab === "queue" ? "active" : ""}" data-borrow-subtab="queue">Custodian Approval Queue (${sum.manageable_pending || 0} pending)</button>`
              : ""
          }
        </div>

        ${subBody}
      </div>
    `;
  }

  function renderHubContributorsView() {
    const all = state.hubContributors || (state.hubData && state.hubData.featured_contributors) || [];
    const q = state.memberSearch.trim().toLowerCase();
    const filtered = all.filter((m) => {
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        (m.usn || "").toLowerCase().includes(q) ||
        (m.recruiter_headline || "").toLowerCase().includes(q) ||
        (m.skills_list || []).some((s) => s.toLowerCase().includes(q)) ||
        (m.memberships || []).some((mb) => mb.club_short_name.toLowerCase().includes(q))
      );
    });

    return `
      <section class="hero hero-compact">
        <img class="hero-bg-img" src="/static/images/gallery-workshop-flight.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>HOD-Verified Recruiter Ecosystem · SIT Mangaluru</div>
            <h1>Student <span class="hero-accent-word">Talent &amp; Portfolios</span></h1>
            <p>
              Department-verified engineering work across <strong>SAOSC</strong>, <strong>Srinivas Lakshya</strong>, and <strong>Aero Parallax</strong>—complete with shareable recruiter links, PDF dossiers, and LinkedIn profiles.
            </p>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">VERIFIED ROSTER</div>
            <div class="hero-meta-row"><span>Profiles Listed</span><strong>${all.length} Contributors</strong></div>
            <div class="hero-meta-row"><span>Verification Authority</span><strong>Dr. Praveen Shenoy</strong></div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">
        <div class="toolbar">
          <input class="input input-inline" id="member-search-input" value="${esc(state.memberSearch)}" placeholder="Search member, USN, club, or skill (e.g. ArduPilot, Unity, CubeSat)…" />
          <div class="toolbar-group">
            ${state.bootstrap.user ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-edit-profile-inline">Edit My Profile &amp; Social Links</button>` : ""}
          </div>
        </div>

        <div class="member-grid">
          ${filtered.length ? filtered.map((m, idx) => renderMemberCard(m, idx)).join("") : `<div class="card empty-state" style="grid-column:1/-1;">No matching contributors found.</div>`}
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // ALUMNI NON-MONETARY CONTRIBUTION PORTAL
  // ---------------------------------------------------------------------------
  function renderNonMonetaryBanner(targetClub) {
    return `
      <div class="charter-banner reveal">
        <div class="charter-content">
          <span class="charter-badge">Direct In-Kind &amp; Mentorship Charter</span>
          <h3>Support SIT Aeronautical Laboratories with Components &amp; Expertise</h3>
          <p>
            Avartan operates with no monetary transactions. Alumni directly strengthen SAOSC, Srinivas Lakshya Innovation Centre, and Aero Parallax by shipping requested project components to the department, leading technical workshops, sharing career opportunities, and collaborating on research.
          </p>
          <div class="charter-pillars">
            <span class="charter-pillar">Direct Component Support</span>
            <span class="charter-pillar">Career &amp; Internship Openings</span>
            <span class="charter-pillar">Collaborative R&amp;D &amp; Capstones</span>
            <span class="charter-pillar">Avartan Orbital Honours</span>
          </div>
          <div class="toolbar-group" style="margin-top:8px;">
            <button type="button" class="btn btn-hero" data-open-alumni-proposal="${esc(targetClub)}">Propose Workshop / Lecture</button>
            ${
              targetClub === "hub"
                ? `<button type="button" class="btn btn-hero-ghost" data-tab="alumni">Open Alumni Portal &rarr;</button>`
                : `<button type="button" class="btn btn-hero-ghost" data-switch-hub-tab="alumni">View Component Requests &rarr;</button>`
            }
          </div>
        </div>
        <div class="charter-media">
          <img src="/static/images/alumni-circle.jpg" alt="Aerospace blueprints and mentorship craft" loading="lazy" />
        </div>
      </div>
    `;
  }

  const SHIPMENT_STAGES = [
    { key: "pledged", short: "Pledged", label: "Pledge Confirmed" },
    { key: "procured", short: "Ordered", label: "Ordered / Dispatched" },
    { key: "in_transit", short: "In Transit", label: "In Transit to SIT" },
    { key: "arrived_sit", short: "At SIT Desk", label: "Arrived at SIT Department Desk" },
    { key: "inducted", short: "Inducted", label: "HOD Authenticated & Inducted" },
  ];

  function renderShipmentStepper(cc, req) {
    const curKey = cc.shipment_stage || (cc.status === "received" ? "inducted" : cc.status === "in_transit" ? "in_transit" : "pledged");
    const curIdx = Math.max(0, SHIPMENT_STAGES.findIndex((s) => s.key === curKey));
    const stageInfo = SHIPMENT_STAGES[curIdx] || SHIPMENT_STAGES[0];
    const detailText =
      cc.shipment_note ||
      (curKey === "inducted"
        ? `Authenticated by Dr. Praveen Shenoy (${cc.hod_receipt_code || "HOD Verified"}) · Inducted as ${cc.inducted_asset_tag || "Lab Asset"}.`
        : cc.courier_tracking
        ? `Tracking / Ref: ${cc.courier_tracking}${cc.expected_delivery_date ? ` · Expected: ${cc.expected_delivery_date}` : ""}`
        : `Stage: ${stageInfo.label}${cc.expected_delivery_date ? ` · Target: ${cc.expected_delivery_date}` : ""}`);

    return `
      <div class="shipment-stepper" role="list" aria-label="Shipment lifecycle tracker">
        ${SHIPMENT_STAGES.map((st, i) => {
          const cls = i < curIdx ? "done" : i === curIdx ? (curKey === "inducted" ? "done current" : "current") : "";
          const stepLabel = i === 0 && (cc.is_joint_collab || cc.pledge_type === "joint_share") ? "Joint Pledge" : st.short;
          return `
            <button type="button" class="ship-step ${cls}" data-inspect-stage="${cc.id}" data-stage-key="${st.key}" data-req-id="${req.id}" title="${esc(st.label)}">
              <span class="ship-step-dot">${i < curIdx || (i === curIdx && curKey === "inducted") ? "&#10003;" : i + 1}</span>
              <span class="ship-step-lbl">${esc(stepLabel)}</span>
            </button>`;
        }).join("")}
      </div>
      <div class="shipment-telemetry-bar" id="ship-bar-${cc.id}">
        <span><strong style="color:#7dd3fc;">${esc(stageInfo.label)}:</strong> ${esc(detailText)}</span>
        ${
          cc.can_update_stage
            ? `<button type="button" class="btn btn-hero-ghost btn-xs" style="padding:3px 9px;font-size:0.7rem;" data-update-ship-stage="${cc.id}" data-comp-req-id="${req.id}">Update Stage</button>`
            : cc.badge_title
            ? `<button type="button" class="btn btn-hero btn-xs" style="padding:3px 9px;font-size:0.7rem;" data-open-badge-contrib="${cc.id}" data-comp-req-id="${req.id}">★ ${esc(cc.badge_title)}</button>`
            : ""
        }
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // MAIN-DOMAIN ALUMNI PORTAL (avartan.in)
  // Pillars: 1) Component Contributions  2) Orbital Honour Wall
  //          3) Career & Internships     4) R&D Desk  5) Workshops & Mentorship
  // ---------------------------------------------------------------------------
  function renderMainDomainAlumniPortal() {
    const data = state.alumniPortalData;
    if (!data) {
      return `<div class="container page-body"><div class="card empty-state">Loading Avartan Alumni Portal…</div></div>`;
    }
    const user = state.bootstrap.user;
    const isHod = user && (user.global_role === "hod" || user.global_role === "faculty");
    const jobs = data.jobs || [];
    const rds = data.rd_collaborations || [];
    const honours = data.honour_roll || [];
    const tiers = data.recognition_tiers || [];
    const fac = data.faculty_incharge || {};
    const ship = data.shipping_address || {};
    const compReqs = data.component_requests || [];
    const compPatrons = data.component_patrons || [];
    const directory = data.alumni_directory || [];
    const mentorshipReqs = data.mentorship_requests || [];
    const mentorshipStats = data.mentorship_stats || {};
    const qaQuestions = data.qa_questions || [];
    const challenges = data.challenges || [];
    const playbooks = data.playbooks || [];
    const triage = data.action_triage || {};
    const requestableClubs = data.requestable_clubs || [];
    const openCompCount = compReqs.filter((r) => r.approval_status === "published" && r.status !== "received").length;
    const activeSubtab = state.context === "alumni" && state.tab !== "governance" ? state.tab : state.alumniSubtab;

    let pillarHtml = "";
    if (activeSubtab === "directory") {
      const clubFilters = [
        { key: "all", label: "All SIT Aero Alumni" },
        { key: "saosc", label: "SAOSC Roots" },
        { key: "lakshya", label: "Srinivas Lakshya Roots" },
        { key: "parallax", label: "Aero Parallax Roots" },
      ];
      const domainOptions = [
        "all",
        ...Array.from(new Set(directory.map((a) => a.alumni_domain).filter(Boolean))),
      ];
      const ql = (state.alumniDirSearch || "").trim().toLowerCase();
      const filteredDir = directory.filter((a) => {
        const clubOk = state.alumniDirClubFilter === "all" || (a.former_club_slugs || []).includes(state.alumniDirClubFilter);
        const domOk = state.alumniDirDomainFilter === "all" || a.alumni_domain === state.alumniDirDomainFilter;
        const openOk = !state.alumniDirOpenOnly || Boolean(a.open_to_mentorship);
        const qOk =
          !ql ||
          (a.full_name || "").toLowerCase().includes(ql) ||
          (a.company_or_title || "").toLowerCase().includes(ql) ||
          (a.alumni_domain || "").toLowerCase().includes(ql) ||
          (a.mentorship_topics || "").toLowerCase().includes(ql) ||
          (a.alumni_journey || "").toLowerCase().includes(ql) ||
          (a.higher_studies || "").toLowerCase().includes(ql) ||
          String(a.batch_year || "").includes(ql);
        return clubOk && domOk && openOk && qOk;
      });

      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">MEET OUR ALUMNI · INSPIRING JOURNEYS FROM SIT VALACHIL TO INDUSTRY &amp; RESEARCH</div>
            <h2 class="section-title">SIT Aeronautical Alumni Directory &amp; Mentors</h2>
            <p class="section-desc">Explore how SIT Aeronautical Engineering graduates built careers across UAVs, private launch vehicles, CSIR-NAL, XR simulation, and global universities—and connect directly for 1-to-1 guidance using your SIT Enrollment Number (USN).</p>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-primary btn-sm" id="btn-edit-alumni-directory-story">+ Share / Update My Alumni Story</button>
            ${!user ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-alumni-dir-register">Join as Alumni (Get Code)</button>` : ""}
          </div>
        </div>

        <div class="toolbar" style="margin-bottom:18px;gap:10px;">
          <div class="toolbar-group">
            ${clubFilters
              .map(
                (f) => `<button type="button" class="btn btn-xs ${state.alumniDirClubFilter === f.key ? "btn-primary" : "btn-secondary"}" data-almdir-club="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
            <button type="button" class="btn btn-xs ${state.alumniDirOpenOnly ? "btn-success" : "btn-secondary"}" id="btn-almdir-open-only">
              ${state.alumniDirOpenOnly ? "&#10003; Open to Mentorship Only" : "Open to Mentorship"}
            </button>
          </div>
          <div class="toolbar-group" style="flex-wrap:wrap;max-width:100%;">
            <select class="select" id="almdir-domain-select" style="width:auto;min-width:0;max-width:100%;padding:6px 10px;font-size:0.8rem;">
              ${domainOptions
                .map(
                  (d) => `<option value="${esc(d)}" ${state.alumniDirDomainFilter === d ? "selected" : ""}>${d === "all" ? "All Aerospace Domains" : esc(d)}</option>`
                )
                .join("")}
            </select>
            <input class="input input-inline" id="almdir-search-input" value="${esc(state.alumniDirSearch)}" placeholder="Search name, company, GATE, IISc, TUM..." style="flex:1 1 200px;max-width:100%;padding:6px 11px;font-size:0.8rem;" />
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:28px;">
          ${
            filteredDir.length
              ? filteredDir
                  .map((a, idx) => {
                    const clubs = Array.isArray(a.former_clubs_list) ? a.former_clubs_list : [];
                    const topics = Array.isArray(a.mentorship_topics_list) ? a.mentorship_topics_list : [];
                    return `
                  <div class="alumni-story-card reveal" style="--delay:${(idx % 6) * 55}ms;">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
                        <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                          ${a.batch_year ? `<span class="asset-tag-pill">Batch ${esc(a.batch_year)}</span>` : ""}
                          <span class="tier-seal ${esc(a.tier_key || "mentor")}" style="font-size:0.65rem;padding:2px 8px;">${esc(a.tier || "SIT Alumnus")}</span>
                        </div>
                        ${a.open_to_mentorship ? `<span class="badge badge-green" style="font-size:0.66rem;">Open to Mentor</span>` : `<span class="badge badge-slate" style="font-size:0.66rem;">Alumni Member</span>`}
                      </div>

                      <div class="member-head" style="margin-bottom:10px;">
                        ${UI.avatarHtml(a.full_name, a.avatar_url)}
                        <div>
                          <strong style="display:block;font-size:1.04rem;color:var(--ink);">${esc(a.full_name)}</strong>
                          <div style="font-size:0.8rem;color:var(--accent-dark);font-weight:600;">${esc(a.company_or_title || "SIT Aeronautical Alumnus")}</div>
                          <div style="font-size:0.74rem;color:var(--ink-subtle);">
                            ${esc(a.alumni_domain || "Aeronautical Engineering")}${a.alumni_city ? ` · ${esc(a.alumni_city)}` : ""}
                          </div>
                        </div>
                      </div>

                      ${a.higher_studies && !a.higher_studies.startsWith("B.E. Aeronautical") ? `<div style="font-size:0.74rem;color:#0369a1;font-weight:600;margin-bottom:8px;">&#127891; ${esc(a.higher_studies)}</div>` : ""}

                      ${
                        clubs.length
                          ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px;">
                               ${clubs.map((c) => `<span class="badge badge-slate" style="font-size:0.66rem;">Former ${esc(c.label)}</span>`).join("")}
                             </div>`
                          : ""
                      }

                      ${
                        a.alumni_advice
                          ? `<div class="alumni-advice-quote" style="margin-bottom:10px;">“${esc(a.alumni_advice)}”</div>`
                          : ""
                      }

                      ${
                        a.alumni_journey
                          ? `<p style="margin:0 0 10px;font-size:0.79rem;color:var(--ink-muted);line-height:1.55;">${esc(a.alumni_journey.length > 185 ? a.alumni_journey.slice(0, 182) + "…" : a.alumni_journey)}</p>`
                          : ""
                      }

                      ${
                        topics.length
                          ? `<div class="chip-row" style="margin-bottom:8px;">
                               ${topics.slice(0, 4).map((t) => `<span class="chip" style="font-size:0.7rem;padding:2px 8px;">${esc(t)}</span>`).join("")}
                             </div>`
                          : ""
                      }
                    </div>

                    <div style="padding-top:10px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">
                      <div class="mono" style="font-size:0.69rem;color:var(--ink-subtle);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                        <span>${a.components_count || 0} Hardware · ${a.workshops_count || 0} Talks · ${a.qa_answers_count || 0} Q&amp;A</span>
                        ${a.alumni_reg_no ? `<span>${esc(a.alumni_reg_no)}</span>` : ""}
                      </div>
                      <div class="toolbar-group" style="gap:6px;">
                        <button type="button" class="btn btn-secondary btn-xs" data-open-alumni-story="${a.id}">Read Full Journey</button>
                        ${
                          a.open_to_mentorship
                            ? `<button type="button" class="btn btn-primary btn-xs" data-request-mentorship="${a.id}">Request Guidance</button>`
                            : ""
                        }
                        ${a.linkedin_url ? `<a class="btn btn-secondary btn-xs" href="${esc(a.linkedin_url)}" target="_blank" rel="noopener noreferrer">LinkedIn &nearr;</a>` : ""}
                      </div>
                    </div>
                  </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No alumni profiles match the selected filters.</div>`
          }
        </div>
      `;
    } else if (activeSubtab === "qa") {
      const qaCats = [
        "All",
        "Core Aero Careers",
        "UAV & Drones (SAOSC)",
        "Rockets & CubeSats (Lakshya)",
        "AR/VR & Digital Twins (Parallax)",
        "GATE & Higher Studies",
        "Projects & IDT Advice",
      ];
      const filteredQa = qaQuestions.filter((q) => state.qaCategoryFilter === "All" || q.category === state.qaCategoryFilter);

      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">1-TO-1 STUDENT GUIDANCE · DIRECT MENTORSHIP TRACKER</div>
            <h2 class="section-title">Student-to-Alumni Mentorship Desk</h2>
            <p class="section-desc">Structured 1-to-1 guidance requests sent by SIT Aeronautical students via USN—reviewed by the addressed alumnus with departmental oversight by the Head of Department (HOD).</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-alumni-subtab="directory">Pick an Alumnus Mentor &rarr;</button>
        </div>

        <div style="margin-bottom:32px;">
          ${
            !user
              ? `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;padding:18px 20px;">
                   <div>
                     <strong style="display:block;font-size:0.98rem;margin-bottom:3px;">1-to-1 Student Mentorship Requests Are Private Between Student, Alumnus &amp; HOD</strong>
                     <div style="font-size:0.83rem;color:var(--ink-muted);">Sign in with your SIT Enrollment Number (USN), Avartan Alumni Code, or HOD account to view and reply to mentorship threads—or pick any mentor in <strong>Meet Our Alumni</strong> to send a request directly.</div>
                   </div>
                   <div class="toolbar-group">
                     <button type="button" class="btn btn-primary btn-sm" id="btn-ment-signin">Sign In to View My Threads</button>
                     <button type="button" class="btn btn-secondary btn-sm" data-alumni-subtab="directory">Browse Mentors (${mentorshipStats.open_mentors || directory.length})</button>
                   </div>
                 </div>`
              : mentorshipReqs.length
              ? `<div class="grid-2">
                   ${mentorshipReqs
                     .map(
                       (mr) => `
                     <div class="mentorship-row-card ${mr.status === "answered" ? "answered" : ""}">
                       <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                         <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                           <span class="badge badge-blue">${esc(mr.topic_category)}</span>
                           <span class="badge badge-slate">${esc(mr.preferred_mode)}</span>
                         </div>
                         ${UI.statusBadge(mr.status)}
                       </div>
                       <div style="font-size:0.84rem;margin-bottom:6px;">
                         <strong>${esc(mr.student_name)}</strong> (<span class="mono">${esc(mr.student_usn)}</span>)${mr.student_club ? ` · ${esc(mr.student_club)}` : ""}
                         &rarr; <strong>${esc(mr.alumni_name)}</strong>${mr.alumni_reg_no ? ` (<span class="mono">${esc(mr.alumni_reg_no)}</span>)` : ""}
                       </div>
                       <p style="margin:0 0 8px;font-size:0.82rem;color:var(--ink-muted);line-height:1.5;">${esc(mr.question_summary)}</p>
                       ${
                         mr.alumni_reply
                           ? `<div style="background:#ecfdf5;border:1px solid rgba(16,185,129,0.28);border-radius:8px;padding:9px 11px;font-size:0.8rem;color:#065f46;margin-bottom:8px;">
                                <strong>${esc(mr.alumni_name)}'s Guidance:</strong> ${esc(mr.alumni_reply)}
                              </div>`
                           : ""
                       }
                       <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.74rem;color:var(--ink-subtle);">
                         <span>Submitted: ${esc(mr.created_at)}</span>
                         ${
                           mr.can_respond
                             ? `<button type="button" class="btn btn-primary btn-xs" data-respond-mentorship="${mr.id}">${mr.alumni_reply ? "Update Reply" : "Respond & Guide Student"}</button>`
                             : ""
                         }
                       </div>
                     </div>`
                     )
                     .join("")}
                 </div>`
              : `<div class="card empty-state">No 1-to-1 mentorship threads on your account yet. Visit <strong>Meet Our Alumni</strong> to connect with an SIT Aeronautical alumnus mentor.</div>`
          }
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">HOD-MODERATED ALUMNI ADVICE &amp; Q&amp;A BOARD</div>
            <h2 class="section-title">Ask SIT Alumni — Aeronautical Advice &amp; Career Q&amp;A</h2>
            <p class="section-desc">Students post career, laboratory, GATE/higher-studies, and IDT questions via USN. The Head of Department (HOD) moderates questions before publishing, and SIT alumni contribute verified guidance that helps every batch.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-ask-qa-question">+ Ask SIT Alumni a Question (USN)</button>
        </div>

        <div class="toolbar-group" style="margin-bottom:18px;">
          ${qaCats
            .map(
              (c) => `<button type="button" class="btn btn-xs ${state.qaCategoryFilter === c ? "btn-primary" : "btn-secondary"}" data-qa-cat="${esc(c)}">${esc(c)}</button>`
            )
            .join("")}
        </div>

        <div style="display:flex;flex-direction:column;gap:16px;">
          ${
            filteredQa.length
              ? filteredQa
                  .map(
                    (q) => `
                  <div class="qa-thread-card ${q.moderation_status === "pending_hod" ? "pending-hod" : ""}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <span class="asset-tag-pill">${esc(q.question_code)}</span>
                        <span class="badge badge-blue">${esc(q.category)}</span>
                        ${q.moderation_status === "pending_hod" ? `<span class="badge badge-amber">Awaiting HOD Moderation</span>` : `<span class="badge badge-green">HOD Approved · ${q.answers_count} Alumni ${q.answers_count === 1 ? "Answer" : "Answers"}</span>`}
                      </div>
                      <span style="font-size:0.75rem;color:var(--ink-subtle);">Asked by <strong>${esc(q.student_name)}</strong> (<span class="mono">${esc(q.student_usn)}</span>)</span>
                    </div>
                    <h3 style="margin:2px 0 6px;font-size:1.08rem;color:var(--ink);">${esc(q.title)}</h3>
                    <p style="margin:0 0 10px;font-size:0.86rem;color:var(--ink-muted);line-height:1.6;">${esc(q.body)}</p>
                    ${
                      q.hod_note
                        ? `<div style="font-size:0.76rem;color:#0f766e;background:#f0fdfa;border:1px solid rgba(13,148,136,0.22);border-radius:7px;padding:6px 10px;margin-bottom:10px;">
                             <strong>Head of Department (HOD):</strong> ${esc(q.hod_note)}
                           </div>`
                        : ""
                    }
                    ${
                      q.moderation_status === "pending_hod" && q.can_moderate
                        ? `<div class="toolbar-group" style="margin-bottom:10px;">
                             <button type="button" class="btn btn-success btn-xs" data-moderate-qa="${q.id}" data-qa-decision="published">Approve &amp; Publish to SIT Alumni</button>
                             <button type="button" class="btn btn-danger btn-xs" data-moderate-qa="${q.id}" data-qa-decision="declined">Decline Question</button>
                           </div>`
                        : ""
                    }
                    ${
                      (q.answers || []).length
                        ? `<div style="margin-top:8px;">
                             ${q.answers
                               .map(
                                 (ans) => `
                               <div class="qa-answer-box ${ans.is_featured_by_hod ? "featured" : ""}">
                                 <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                                   <div style="font-size:0.82rem;">
                                     <strong>${esc(ans.alumni_name)}</strong>${ans.alumni_batch ? ` · SIT Batch ${esc(ans.alumni_batch)}` : ""}${ans.alumni_reg_no ? ` <span class="mono" style="font-size:0.72rem;color:var(--accent-dark);">(${esc(ans.alumni_reg_no)})</span>` : ""}
                                     <span style="color:var(--ink-muted);"> — ${esc(ans.alumni_org)}</span>
                                   </div>
                                   <div class="toolbar-group" style="gap:6px;">
                                     ${ans.is_featured_by_hod ? `<span class="badge badge-amber">&#9733; HOD Featured Advice</span>` : ""}
                                     ${
                                       isHod
                                         ? `<button type="button" class="btn btn-secondary btn-xs" data-feature-qa-ans="${ans.id}" data-feature-next="${ans.is_featured_by_hod ? "0" : "1"}">${ans.is_featured_by_hod ? "Unfeature" : "★ Feature"}</button>`
                                         : ""
                                     }
                                   </div>
                                 </div>
                                 <div style="font-size:0.84rem;color:var(--ink);line-height:1.62;">${esc(ans.answer_body)}</div>
                               </div>`
                               )
                               .join("")}
                           </div>`
                        : q.moderation_status === "published"
                        ? `<div style="font-size:0.8rem;color:var(--ink-subtle);font-style:italic;margin-top:4px;">No alumni responses yet—be the first SIT alumnus to guide this student.</div>`
                        : ""
                    }
                    ${
                      q.moderation_status === "published"
                        ? `<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;">
                             <button type="button" class="btn btn-primary btn-xs" data-answer-qa="${q.id}">+ Post Verified Alumni Advice / Answer</button>
                           </div>`
                        : ""
                    }
                  </div>`
                  )
                  .join("")
              : `<div class="card empty-state">No Q&amp;A questions match this category yet.</div>`
          }
        </div>
      `;
    } else if (activeSubtab === "components") {
      const clubFilters = [
        { key: "all", label: "All Laboratories" },
        { key: "saosc", label: "SAOSC" },
        { key: "lakshya", label: "Srinivas Lakshya" },
        { key: "parallax", label: "Aero Parallax" },
      ];
      const statusFilters = [
        { key: "all", label: "All Statuses" },
        { key: "open", label: "Open Requests" },
        { key: "joint", label: "Joint Alumni Collaborations" },
        { key: "voluntary", label: "Voluntary Alumni Shipments" },
        { key: "transit", label: "Pledged / In Transit" },
        { key: "received", label: "Received" },
      ];
      const filteredReqs = compReqs.filter((r) => {
        const clubOk = state.compClubFilter === "all" || (!r.hod_assign_lab && r.club_slug === state.compClubFilter);
        const hasJointCollab = Boolean(r.allow_joint_pledge) || (r.contributions || []).some((c) => c.is_joint_collab);
        const statusOk =
          state.compStatusFilter === "all" ||
          (state.compStatusFilter === "open" && r.status === "open") ||
          (state.compStatusFilter === "joint" && hasJointCollab) ||
          (state.compStatusFilter === "voluntary" && Boolean(r.is_alumni_initiated)) ||
          (state.compStatusFilter === "transit" && (r.status === "pledged" || r.status === "partially_received")) ||
          (state.compStatusFilter === "received" && r.status === "received");
        return clubOk && statusOk;
      });

      pillarHtml = `
        <div class="logistics-header-compact shipping-address-card animate-in">
          <div>
            <span class="charter-badge" style="margin-bottom:8px;">Direct Hardware Only · Compulsory Purchase Bill · Instant Receipt</span>
            <h2 style="margin:0 0 8px;color:#fff;font-size:1.28rem;">Laboratory Component Requests &amp; Voluntary Shipments</h2>
            <p style="margin:0 0 12px;color:rgba(226,232,240,0.9);font-size:0.86rem;line-height:1.58;">
              Fulfill open lab needs for <strong>SAOSC</strong>, <strong>Srinivas Lakshya</strong>, and <strong>Aero Parallax</strong>, or send any sensor/instrument voluntarily. Attach the <strong>component purchase bill compulsorily</strong> (zero monetary fields on Avartan). For group gifts, one <strong>Lead Alumnus</strong> ships from a single source with fellow <strong>Co-Contributing Alumni Codes</strong> for instant <code class="mono" style="color:#fde68a;">AVT-SHP-YYYY-XXXX</code> tracking, addressed exclusively to the <strong>Head of Department (HOD)</strong>.
            </p>
            <div class="toolbar-group">
              <button type="button" class="btn btn-contribute-spotlight btn-sm" id="btn-open-voluntary-shipment">+ Contribute Any Component</button>
              <button type="button" class="btn btn-hero btn-sm" id="btn-open-voluntary-joint">Start Joint Collaboration</button>
              <button type="button" class="btn btn-hero-ghost btn-sm" id="btn-copy-shipping-addr">Copy HoD Address</button>
              ${!user ? `<button type="button" class="btn btn-hero-ghost btn-sm" id="btn-alumni-register-once">Register Once (LinkedIn)</button>` : ""}
              ${requestableClubs.length ? `<button type="button" class="btn btn-hero-ghost btn-sm" id="btn-open-comp-request">+ Submit Lab Request</button>` : ""}
            </div>
          </div>
          <div class="shipping-address-box" style="border:1px solid rgba(253,230,138,0.42);">
            <div class="mono" style="font-size:0.68rem;color:#fde68a;letter-spacing:0.09em;text-transform:uppercase;font-weight:700;margin-bottom:6px;">Mandatory Shipping Address — Head of Department Only</div>
            <div style="font-size:0.86rem;color:#ffffff;line-height:1.58;">
              <strong>${esc(ship.recipient)}</strong><br/>
              ${esc(ship.department)} · ${esc(ship.institution)}<br/>
              ${esc(ship.street)}, ${esc(ship.city_pin)}
            </div>
            <div class="mono" style="font-size:0.71rem;color:#6ee7b7;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.12);line-height:1.45;">
              ${esc(ship.hod_only_policy || "Address parcels strictly to the Head of Department with purchase bill attached.")}
            </div>
            <div class="mono" style="font-size:0.71rem;color:#bae6fd;margin-top:5px;">
              HOD Coordination Email: ${esc(ship.contact_email)}
            </div>
          </div>
        </div>

        <div class="toolbar" style="margin-bottom:18px;">
          <div class="toolbar-group">
            ${clubFilters
              .map(
                (f) => `<button type="button" class="btn btn-xs ${state.compClubFilter === f.key ? "btn-primary" : "btn-secondary"}" data-comp-club-filter="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
          </div>
          <div class="toolbar-group">
            ${statusFilters
              .map(
                (f) => `<button type="button" class="btn btn-xs ${state.compStatusFilter === f.key ? "btn-primary" : "btn-secondary"}" data-comp-status-filter="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:34px;">
          ${
            filteredReqs.length
              ? filteredReqs
                  .map((r, idx) => {
                    const isJoint = Boolean(r.allow_joint_pledge) || (r.contributions || []).some((c) => c.is_joint_collab);
                    const isVoluntary = Boolean(r.is_alumni_initiated);
                    const pct = r.quantity_needed > 0 ? Math.min(100, Math.round((r.quantity_received / r.quantity_needed) * 100)) : 0;
                    const pledgedPct = r.quantity_needed > 0
                      ? Math.min(100, Math.round((r.quantity_pledged / r.quantity_needed) * 100))
                      : 0;
                    const priorityCls = r.priority === "Essential" ? "badge-red" : r.priority === "High Priority" ? "badge-amber" : "badge-slate";
                    return `
                  <div class="card card-hover reveal" style="--delay:${(idx % 6) * 55}ms;display:flex;flex-direction:column;justify-content:space-between;gap:12px;border-top:3px solid ${esc(isVoluntary ? "#059669" : clubAccent(r.club_slug || r.accent_color, "var(--accent)"))};">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                          <span class="asset-tag-pill">${esc(r.request_code)}</span>
                          <span class="badge badge-slate" style="color:${esc(r.hod_assign_lab && r.status !== "received" ? "#0369a1" : clubAccent(r.club_slug || r.accent_color))}">${esc(r.club_display_label || r.club_short_name)}</span>
                          ${isVoluntary ? `<span class="badge badge-green">Voluntary Alumni Shipment</span>` : `<span class="badge ${priorityCls}">${esc(r.priority)}</span>`}
                          ${isJoint ? `<span class="badge badge-blue">Joint Alumni Collaboration</span>` : ""}
                        </div>
                        ${r.approval_status === "pending_hod" ? UI.statusBadge("pending_hod") : UI.statusBadge(r.status)}
                      </div>

                      <h3 style="margin:2px 0 4px;font-size:1.08rem;">${esc(r.component_name)}</h3>
                      <div style="font-size:0.82rem;color:var(--accent-dark);font-weight:600;margin-bottom:4px;">
                        ${isVoluntary ? esc(r.project_name) : `Project: ${esc(r.project_name)}`}
                      </div>
                      <div class="chip-row" style="margin:6px 0;">
                        <span class="chip">${esc(r.category)}</span>
                        ${isVoluntary && r.item_condition ? `<span class="chip">${esc(r.item_condition)}</span>` : ""}
                        ${r.manufacturer_model ? `<span class="chip mono">${esc(r.manufacturer_model)}</span>` : ""}
                        ${r.needed_by ? `<span class="chip">${isVoluntary ? "ETA:" : "Target:"} ${esc(r.needed_by)}</span>` : ""}
                      </div>

                      <div class="comp-spec-box">
                        <strong style="display:block;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink);margin-bottom:4px;">Technical Specifications</strong>
                        ${esc(r.specifications)}
                        ${
                          r.reference_url
                            ? `<div style="margin-top:6px;"><a href="${esc(r.reference_url)}" target="_blank" rel="noopener noreferrer" style="font-size:0.78rem;font-weight:600;color:var(--accent-dark);">Technical Datasheet / Reference Specification &rarr;</a></div>`
                            : ""
                        }
                      </div>

                      ${
                        isJoint
                          ? `<div class="consortium-pool-box">
                              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.78rem;margin-bottom:5px;">
                                <strong style="color:#0369a1;">Single-Source Joint Alumni Collaboration${r.joint_contributors_count ? ` · ${r.joint_contributors_count} Collaborating Alumni` : ""}</strong>
                                <span class="mono" style="font-weight:700;color:var(--ink);">Qty: ${r.quantity_received || r.quantity_pledged} / ${r.quantity_needed} ${esc(r.unit)}</span>
                              </div>
                              <div class="progress-track" style="margin-bottom:6px;">
                                <div class="progress-fill" style="width:${r.status === "received" ? 100 : Math.max(pct, pledgedPct)}%;background:${r.status === "received" ? "var(--emerald)" : "#0284c7"};"></div>
                              </div>
                              <div style="font-size:0.74rem;color:var(--ink-muted);">
                                ${
                                  r.status === "received"
                                    ? `Single-source joint alumni shipment authenticated by Dr. Praveen Shenoy and inducted into ${esc(r.club_short_name)} inventory.`
                                    : r.remaining_qty > 0
                                    ? `One Lead Alumnus coordinates procurement &amp; ships from a single source, listing Co-Contributing Alumni Codes with the component purchase bill attached.`
                                    : `Single-source shipment pledged with component purchase bill attached · En route exclusively to the Head of Department (HOD).`
                                }
                              </div>
                            </div>`
                          : `<div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--ink-muted);margin-bottom:4px;">
                              <span>Required: <strong>${r.quantity_needed} ${esc(r.unit)}</strong> · Pledged: <strong>${r.quantity_pledged}</strong> · Received: <strong>${r.quantity_received}</strong></span>
                              <span class="mono">${pct || pledgedPct}%</span>
                            </div>
                            <div class="progress-track" style="margin-bottom:8px;">
                              <div class="progress-fill" style="width:${Math.max(pct, pledgedPct)}%;background:${pct >= 100 ? "var(--emerald)" : "var(--accent)"};"></div>
                            </div>`
                      }

                      <div style="font-size:0.76rem;color:var(--ink-subtle);">
                        ${isVoluntary ? "Voluntarily Contributed by" : "Requested by"} <strong>${esc(r.requested_by_name)}</strong>${r.requested_by_usn ? ` (<span class="mono">${esc(r.requested_by_usn)}</span>)` : ""} · ${esc(r.hod_assign_lab && r.status !== "received" ? "Authorized Receiver: Dr. Praveen Shenoy (HOD Only)" : "Receiver: Dr. Praveen Shenoy (HOD Only) · For " + (r.club_short_name || "SIT Aero"))}
                      </div>

                      ${
                        (r.contributions || []).length
                          ? `<div style="margin-top:10px;">
                              ${r.contributions
                                .map((cc) => {
                                  const coList = Array.isArray(cc.co_contributors) ? cc.co_contributors : [];
                                  return `
                                <div class="comp-shipment-row ${cc.status === "received" ? "received" : ""}">
                                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <span>
                                      ${cc.is_joint_collab ? `<span class="badge badge-blue" style="font-size:0.64rem;margin-right:4px;">Lead Alumnus</span>` : ""}
                                      <strong>${esc(cc.alumni_name)}</strong>${cc.alumni_reg_no ? ` <span class="mono" style="font-size:0.72rem;color:var(--accent-dark);">(${esc(cc.alumni_reg_no)})</span>` : ""}${cc.alumni_batch && !String(cc.alumni_name).includes(String(cc.alumni_batch)) ? ` · Batch ${esc(cc.alumni_batch)}` : ""}
                                      · <strong>×${cc.quantity_pledged} ${esc(r.unit)}</strong>
                                      ${cc.privacy_note ? ` <span class="badge badge-slate" style="font-size:0.66rem;">${esc(cc.privacy_note)}</span>` : ""}
                                    </span>
                                    ${UI.statusBadge(cc.shipment_stage || cc.status)}
                                  </div>
                                  ${
                                    coList.length
                                      ? `<div style="margin-top:5px;padding:5px 8px;border-radius:6px;background:rgba(14,165,233,0.08);font-size:0.75rem;color:var(--ink);">
                                           <strong style="color:#0369a1;">Co-Contributors (${coList.length}):</strong>
                                           ${coList
                                             .map(
                                               (co) =>
                                                 `<span>${esc(co.name)}${co.alumni_reg_no ? ` <span class="mono" style="font-size:0.7rem;color:var(--accent-dark);">(${esc(co.alumni_reg_no)})</span>` : ""}${co.privacy_note ? ` <span class="badge badge-slate" style="font-size:0.62rem;">${esc(co.privacy_note)}</span>` : ""}</span>`
                                             )
                                             .join(" · ")}
                                         </div>`
                                      : ""
                                  }
                                    <div style="color:var(--ink-muted);margin-top:4px;">
                                      ${cc.pledge_receipt_no ? `<span class="mono" style="font-weight:700;color:var(--ink);">Shipment No.: ${esc(cc.pledge_receipt_no)}</span> · ` : ""}${esc(cc.alumni_org)} · ${esc(cc.dispatch_method)}
                                      ${cc.courier_tracking ? `<br/><span class="mono" style="font-size:0.72rem;">Ref: ${esc(cc.courier_tracking)}</span>` : ""}
                                      ${
                                        cc.status === "received"
                                          ? `<br/><span style="color:var(--emerald);font-weight:600;">Authenticated Received (${esc(cc.received_at || "")})${cc.hod_receipt_code ? ` · ${esc(cc.hod_receipt_code)}` : ""}${cc.inducted_asset_tag ? ` · Inducted to Inventory: ${esc(cc.inducted_asset_tag)}` : ""}</span>`
                                          : ""
                                      }
                                    </div>
                                    ${renderShipmentStepper(cc, r)}
                                    <div class="toolbar-group" style="margin-top:8px;">
                                      <button type="button" class="btn btn-secondary btn-xs" data-open-pledge-receipt="${cc.id}">View / Print Receipt${cc.pledge_receipt_no ? ` (${esc(cc.pledge_receipt_no)})` : ""}</button>
                                      ${
                                        cc.bill_file_url
                                          ? `<a class="btn btn-secondary btn-xs" href="${esc(cc.bill_file_url)}" target="_blank" rel="noopener noreferrer">View Bill${cc.bill_filename ? ` (${esc(cc.bill_filename)})` : ""}</a>`
                                          : ""
                                      }
                                      ${
                                        cc.status !== "received" && r.can_confirm_receipt
                                          ? `<button type="button" class="btn btn-success btn-xs" data-confirm-comp-receipt="${cc.id}" data-comp-req-id="${r.id}">Authenticate Receipt &amp; Issue Badge of Honour</button>`
                                          : ""
                                      }
                                    </div>
                                </div>`;
                                })
                                .join("")}
                            </div>`
                          : ""
                      }
                    </div>

                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--border);padding-top:11px;">
                      ${
                        r.approval_status === "pending_hod"
                          ? isHod
                            ? `<span style="font-size:0.78rem;color:var(--ink-subtle);">Awaiting HOD verification</span>
                               <div class="toolbar-group">
                                 <button type="button" class="btn btn-success btn-xs" data-approve-comp-req="${r.id}">Verify &amp; Publish</button>
                                 <button type="button" class="btn btn-danger btn-xs" data-decline-comp-req="${r.id}">Decline</button>
                               </div>`
                            : `<span style="font-size:0.78rem;color:var(--ink-subtle);">Submitted for Head of Department verification</span>`
                          : r.status === "received"
                          ? `<span style="font-size:0.8rem;color:var(--emerald);font-weight:700;">Fulfilled &amp; Inducted into Laboratory Vault</span>`
                          : r.remaining_qty > 0
                          ? `<span style="font-size:0.78rem;color:var(--ink-subtle);">${r.remaining_qty} ${esc(r.unit)} needed · Attach bill &amp; ship directly to HOD</span>
                             <button type="button" class="btn btn-primary btn-xs" data-pledge-comp="${r.id}">${isJoint ? "Lead Joint Shipment &amp; Attach Bill" : "Pledge &amp; Ship Component"}</button>`
                          : isVoluntary
                          ? `<span style="font-size:0.78rem;color:#0369a1;font-weight:600;">Voluntary Alumni Shipment · Awaiting HOD Receipt &amp; Lab Induction</span>`
                          : `<span style="font-size:0.78rem;color:var(--amber);font-weight:600;">Single-Source Shipment Pledged · Awaiting Delivery to HOD</span>`
                      }
                    </div>
                  </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No laboratory component requests match the selected filter.</div>`
          }
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">ALUMNI HARDWARE PATRONS · OFFICIAL BADGES OF HONOUR</div>
            <h2 class="section-title">Alumni Component Contributors Wall</h2>
            <p class="section-desc">Recognizing individual and joint-collaboration alumni who equipped SIT Aeronautical Engineering laboratories—complete with official Badges of Honour and official Head of Department recognition notes.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-alumni-subtab="honours">View Leaderboard &amp; Badges &rarr;</button>
        </div>

        <div class="grid-3">
          ${
            compPatrons.length
              ? compPatrons
                  .map((p, idx) => {
                    const coList = Array.isArray(p.co_contributors) ? p.co_contributors : [];
                    return `
                <div class="patron-card reveal" style="--delay:${idx * 60}ms;border-top-color:${esc(clubAccent(p.club_slug || p.accent_color, "#0369a1"))};">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:10px;">
                      <span class="badge badge-green">${esc(p.badge_title || "Verified Lab Patron")}</span>
                      <span class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">${esc(p.badge_code || p.received_at || "")}</span>
                    </div>
                    <div class="member-head" style="margin-bottom:12px;">
                      ${p.is_anonymous ? UI.honourBadgeCrestSVG(p.badge_title || "Equipment Benefactor", 44) : UI.avatarHtml(p.alumni_name, p.avatar_url)}
                      <div>
                        <strong style="display:block;font-size:1.04rem;">${esc(p.alumni_name)}</strong>
                        <div style="font-size:0.8rem;color:var(--ink-muted);">${esc(p.alumni_org)}</div>
                        <div class="mono" style="font-size:0.72rem;color:var(--accent-dark);">
                          ${p.alumni_batch && !String(p.alumni_name).includes(String(p.alumni_batch)) ? `SIT Batch of ${esc(p.alumni_batch)}` : ""}${p.alumni_reg_no ? `${p.alumni_batch ? " · " : ""}${esc(p.alumni_reg_no)}` : ""}
                        </div>
                        ${
                          coList.length
                            ? `<div style="font-size:0.74rem;color:#0369a1;margin-top:3px;font-weight:600;">
                                 With Co-Contributors: ${coList.map((co) => `${esc(co.name)}${co.alumni_reg_no ? ` (${esc(co.alumni_reg_no)})` : ""}`).join(", ")}
                               </div>`
                            : ""
                        }
                      </div>
                    </div>
                    <div class="patron-hardware-pill">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                        <span class="mono" style="font-size:0.68rem;color:#7dd3fc;">${esc(p.club_short_name.toUpperCase())} · ${esc(p.inducted_asset_tag || p.request_code)}</span>
                        <span class="mono" style="font-size:0.7rem;color:#fde68a;">${p.is_joint_collab ? `Joint Collaboration (${p.collaborators_count || 1 + coList.length} Alumni)` : `×${p.quantity_pledged} ${esc(p.unit)}`}</span>
                      </div>
                      <strong style="display:block;font-size:0.9rem;color:#ffffff;line-height:1.3;">${esc(p.component_name)}</strong>
                      <div style="font-size:0.76rem;color:rgba(226,232,240,0.82);margin-top:3px;">Equipped: ${esc(p.project_name)}</div>
                      ${
                        p.hod_receipt_code
                          ? `<div class="mono" style="font-size:0.67rem;color:#6ee7b7;margin-top:5px;">HOD Verified: ${esc(p.hod_receipt_code)} · Inducted to Lab Inventory</div>`
                          : ""
                      }
                    </div>
                    ${
                      p.hod_personal_note || p.recognition_message
                        ? `<div class="hod-personal-note-card">
                            “${esc(p.hod_personal_note || p.recognition_message)}”
                            <div style="font-size:0.72rem;font-weight:700;color:#92400e;margin-top:5px;">— Dr. Praveen Shenoy, Head of Department</div>
                          </div>`
                        : ""
                    }
                  </div>
                  <div style="display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid var(--border);">
                    ${p.is_anonymous ? "" : UI.socialLinksHtml(p)}
                    <button type="button" class="btn btn-primary btn-xs" style="width:100%;" data-open-badge-patron="${p.id}">View Official Badge of Honour &amp; HOD Note</button>
                  </div>
                </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">Alumni who ship verified components to SIT laboratories will be permanently recognized here.</div>`
          }
        </div>
      `;
    } else if (activeSubtab === "honours") {
      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">ALUMNI RECOGNITION LEADERBOARD · OFFICIAL BADGES OF HONOUR</div>
            <h2 class="section-title">Avartan Orbital Honour Wall &amp; Leaderboard</h2>
            <p class="section-desc">Honouring alumni who equip SIT Aeronautical Engineering laboratories individually or through Single-Source Joint Alumni Collaborations—displaying official Badges of Honour and official Head of Department citations.</p>
          </div>
          ${isHod ? `<button type="button" class="btn btn-primary btn-sm" id="btn-confer-honor">+ Confer HOD Distinction Citation</button>` : ""}
        </div>

        <div class="grid-4 kpi-grid" style="margin-bottom:24px;">
          ${tiers
            .map(
              (t) => `
            <div class="kpi-card">
              <div style="margin-bottom:6px;"><span class="tier-seal ${esc(t.key)}">${esc(t.name)}</span></div>
              <div class="mono" style="font-size:0.74rem;color:var(--accent-dark);font-weight:700;margin-bottom:4px;">${esc(t.level || "")}</div>
              <div class="kpi-sub">${esc(t.rule)}</div>
            </div>`
            )
            .join("")}
        </div>

        <div class="grid-3">
          ${
            honours.length
              ? honours
                  .map((h, idx) => {
                    const isDark = h.tier_key === "laureate";
                    const topBadge = (h.badges_of_honour || [])[0];
                    return `
                  <div class="honour-card tier-${esc(h.tier_key)} reveal" style="--delay:${idx * 65}ms">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span class="mono" style="font-size:0.74rem;font-weight:800;padding:2px 7px;border-radius:999px;background:${isDark ? "rgba(255,255,255,0.14)" : "var(--surface-alt)"};color:${isDark ? "#fde68a" : "var(--ink)"};">#${idx + 1}</span>
                          <span class="tier-seal ${esc(h.tier_key)}">★ ${esc(h.tier)}</span>
                        </div>
                        <span class="mono" style="font-size:0.72rem;opacity:0.82;">${h.pillars_active} ${h.pillars_active === 1 ? "Pillar" : "Pillars"}</span>
                      </div>
                      <div class="member-head" style="margin-bottom:10px;">
                        ${h.is_anonymous ? UI.honourBadgeCrestSVG(h.primary_badge || "Equipment Benefactor", 44) : UI.avatarHtml(h.name, h.avatar_url)}
                        <div>
                          <strong style="display:block;font-size:1.06rem;${isDark ? "color:#fff;" : ""}">${esc(h.name)}</strong>
                          <div style="font-size:0.8rem;${isDark ? "color:#bae6fd;" : "color:var(--ink-muted);"}">${esc(h.organization)}</div>
                          ${h.batch_year && !String(h.name).includes(String(h.batch_year)) ? `<div class="mono" style="font-size:0.72rem;opacity:0.78;">SIT Batch of ${esc(h.batch_year)}</div>` : ""}
                        </div>
                      </div>
                      ${
                        topBadge
                          ? `<div style="margin:10px 0;">
                              <button type="button" class="honour-badge-pill" style="width:100%;" data-open-honour-badge="${esc(h.email)}">
                                ${UI.honourBadgeCrestSVG(topBadge.badge_title, 34)}
                                <div style="min-width:0;">
                                  <div style="font-size:0.66rem;text-transform:uppercase;letter-spacing:0.08em;color:#fde68a;font-weight:700;">Official Badge of Honour</div>
                                  <strong style="display:block;font-size:0.86rem;color:#ffffff;line-height:1.25;">${esc(topBadge.badge_title)}</strong>
                                  <div class="mono" style="font-size:0.68rem;color:#7dd3fc;">${esc(topBadge.badge_code)}${h.badges_of_honour.length > 1 ? ` · +${h.badges_of_honour.length - 1} more` : ""}</div>
                                </div>
                              </button>
                            </div>`
                          : ""
                      }
                      <div class="honour-stat-bar">
                        <div><strong>${h.components_count || 0}</strong><span>Hardware</span></div>
                        <div><strong>${h.workshops_count || 0}</strong><span>Workshops</span></div>
                        <div><strong>${h.jobs_count || 0}</strong><span>Careers</span></div>
                        <div><strong>${h.rd_count || 0}</strong><span>R&amp;D</span></div>
                        <div><strong>${h.challenges_count || 0}</strong><span>Challenges</span></div>
                        <div><strong>${h.playbooks_count || 0}</strong><span>Playbooks</span></div>
                        <div><strong>${h.qa_answers_count || 0}</strong><span>Q&amp;A</span></div>
                        <div><strong>${h.mentorships_answered_count || 0}</strong><span>Mentors</span></div>
                      </div>
                      ${
                        h.latest_hod_note
                          ? `<div class="hod-personal-note-card" style="${isDark ? "background:rgba(253,230,138,0.1);color:#f8fafc;border-left-color:#fde68a;" : ""}">
                              “${esc(h.latest_hod_note)}”
                              <div style="font-size:0.71rem;font-weight:700;color:${isDark ? "#fde68a" : "#92400e"};margin-top:5px;">— Dr. Praveen Shenoy, Head of Department</div>
                            </div>`
                          : `<p style="margin:0;font-size:0.83rem;line-height:1.55;${isDark ? "color:rgba(241,245,249,0.88);" : "color:var(--ink-muted);"}">${esc(h.citation_note)}</p>`
                      }
                    </div>
                    <div style="display:flex;flex-direction:column;gap:10px;padding-top:12px;border-top:1px solid ${isDark ? "rgba(255,255,255,0.14)" : "var(--border)"};">
                      ${h.is_anonymous ? "" : UI.socialLinksHtml(h)}
                      <button type="button" class="btn ${isDark ? "btn-hero" : "btn-primary"} btn-sm" style="width:100%;" data-open-citation="${esc(h.email)}">View Official Citation &amp; Certificate</button>
                    </div>
                  </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">Alumni contributing laboratory components, workshops, career openings, or R&amp;D collaborations are automatically honoured here.</div>`
          }
        </div>
      `;
    } else if (activeSubtab === "jobs") {
      const types = ["All", "Full-Time", "Internship", "Direct Alumni Referral", "Project Fellowship"];
      const filteredJobs = jobs.filter((j) => state.jobFilter === "All" || j.role_type === state.jobFilter);
      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">CAREERS, INTERNSHIPS &amp; ALUMNI REFERRALS</div>
            <h2 class="section-title">Alumni Career &amp; Internship Board</h2>
            <p class="section-desc">SIT alumni publish internships and roles with clear prerequisites; club members apply using their USN by uploading their Resume PDF, connecting LinkedIn &amp; SITMNG IDT projects, and attaching their Department-Verified Portfolio.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-post-alumni-job">+ Post Career / Internship Opening</button>
        </div>

        <div class="career-workflow-strip animate-in">
          <div class="career-step-box">
            <span class="mono career-step-num">01 · ALUMNI POST</span>
            <strong>Define Role &amp; Prerequisites</strong>
          </div>
          <div class="career-step-box">
            <span class="mono career-step-num">02 · CLUB MEMBERS APPLY</span>
            <strong>Map USN, Resume PDF, LinkedIn &amp; IDT</strong>
          </div>
          <div class="career-step-box">
            <span class="mono career-step-num">03 · ALUMNI &amp; HOD REVIEW</span>
            <strong>Inspect Resume, LinkedIn, IDT &amp; Dossier</strong>
          </div>
        </div>

        <div class="toolbar-group" style="margin-bottom:18px;">
          ${types
            .map(
              (t) => `<button type="button" class="btn btn-xs ${state.jobFilter === t ? "btn-primary" : "btn-secondary"}" data-job-filter="${esc(t)}">${esc(t)}</button>`
            )
            .join("")}
        </div>

        <div class="grid-2">
          ${
            filteredJobs.length
              ? filteredJobs
                  .map((j, idx) => {
                    const prereqList = Array.isArray(j.prerequisites_list) ? j.prerequisites_list : [];
                    const reqTags = [
                      j.require_resume ? `<span class="badge badge-amber" style="font-size:0.68rem;">Resume Required</span>` : "",
                      j.require_linkedin ? `<span class="badge badge-blue" style="font-size:0.68rem;">LinkedIn Required</span>` : "",
                      j.require_idt ? `<span class="badge badge-green" style="font-size:0.68rem;">IDT Project Required</span>` : "",
                      j.club_membership_required ? `<span class="badge badge-red" style="font-size:0.68rem;">Active Club Members Only</span>` : "",
                    ]
                      .filter(Boolean)
                      .join("");
                    const renderApplicantRow = (a) => {
                      const resHref = a.resume_file_url || a.resume_url || "";
                      const idts = Array.isArray(a.idt_projects) ? a.idt_projects : [];
                      const clubs = Array.isArray(a.clubs) ? a.clubs : [];
                      return `
                        <div class="applicant-dossier-row">
                          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                            <div>
                              <strong>${esc(a.student_name)}</strong> (<span class="mono">${esc(a.usn)}</span>)
                              ${a.prerequisites_confirmed ? `<span class="badge badge-green" style="font-size:0.64rem;margin-left:4px;">Prerequisites Met</span>` : ""}
                              ${clubs.length ? `<div style="font-size:0.73rem;color:var(--accent-dark);margin-top:2px;">${clubs.map((c) => esc(c)).join(" · ")}</div>` : ""}
                            </div>
                            <div class="toolbar-group" style="gap:5px;">
                              ${resHref ? `<a class="btn btn-secondary btn-xs" href="${esc(resHref)}" target="_blank" rel="noopener noreferrer">Resume${a.resume_file_url ? " PDF" : ""} &nearr;</a>` : ""}
                              ${a.linkedin_url ? `<a class="btn btn-secondary btn-xs" href="${esc(a.linkedin_url)}" target="_blank" rel="noopener noreferrer">LinkedIn &nearr;</a>` : ""}
                              ${a.portfolio_url ? `<a class="btn btn-secondary btn-xs" href="${esc(a.portfolio_url)}" target="_blank" rel="noopener noreferrer">Portfolio &nearr;</a>` : ""}
                              <button type="button" class="btn btn-primary btn-xs" data-open-dossier="${esc(a.usn)}">Verified Portfolio &rarr;</button>
                            </div>
                          </div>
                          ${
                            idts.length || a.idt_external_url
                              ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;align-items:center;">
                                   <span style="font-size:0.7rem;font-weight:700;color:#0f766e;text-transform:uppercase;">IDT:</span>
                                   ${idts.map((p) => `<span class="chip" style="font-size:0.7rem;padding:2px 8px;background:#f0fdfa;border-color:rgba(13,148,136,0.3);color:#0f766e;"><strong class="mono">${esc(p.discovery_code)}</strong> · ${esc(p.title)}</span>`).join("")}
                                   ${
                                     a.idt_external_url
                                       ? a.idt_external_url.startsWith("http")
                                         ? `<a class="chip" href="${esc(a.idt_external_url)}" target="_blank" rel="noopener noreferrer" style="font-size:0.7rem;padding:2px 8px;color:#0f766e;text-decoration:none;">SITMNG IDT Link &nearr;</a>`
                                         : `<span class="chip mono" style="font-size:0.7rem;padding:2px 8px;color:#0f766e;">${esc(a.idt_external_url)}</span>`
                                       : ""
                                   }
                                 </div>`
                              : ""
                          }
                          ${a.note ? `<div style="font-size:0.76rem;color:var(--ink-muted);margin-top:5px;line-height:1.45;">“${esc(a.note)}”</div>` : ""}
                        </div>`;
                    };
                    return `
                <div class="card card-hover reveal" style="--delay:${idx * 55}ms;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <span class="badge badge-blue">${esc(j.role_type)}</span>
                        <span class="badge badge-slate">${esc(j.target_club_label)}</span>
                      </div>
                      ${j.status === "open" ? `<span class="badge badge-green">Open · Apply by ${esc(j.deadline)}</span>` : `<span class="badge badge-slate">Closed</span>`}
                    </div>
                    <h3 style="margin:4px 0 2px;font-size:1.1rem;">${esc(j.title)}</h3>
                    <div style="font-size:0.86rem;font-weight:700;color:var(--accent-dark);margin-bottom:8px;">
                      ${esc(j.company)} · ${esc(j.location_mode)}${j.duration ? ` · ${esc(j.duration)}` : ""}
                    </div>
                    <p style="margin:0 0 10px;font-size:0.85rem;color:var(--ink-muted);">${esc(j.description)}</p>
                    <div class="chip-row" style="margin-bottom:10px;">
                      <span class="chip">${esc(j.min_semester || j.experience_level)}</span>
                      ${(j.skills_list || []).slice(0, 6).map((s) => `<span class="chip">${esc(s)}</span>`).join("")}
                    </div>
                    ${
                      prereqList.length || reqTags
                        ? `<div class="job-prereq-box">
                             <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                               <strong style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.06em;color:#0369a1;">Prerequisites &amp; Screening Criteria</strong>
                               <div style="display:flex;gap:4px;flex-wrap:wrap;">${reqTags}</div>
                             </div>
                             ${
                               prereqList.length
                                 ? `<ul style="margin:0;padding-left:17px;font-size:0.79rem;color:var(--ink-muted);line-height:1.5;">
                                      ${prereqList.map((p) => `<li>${esc(p)}</li>`).join("")}
                                    </ul>`
                                 : ""
                             }
                           </div>`
                        : ""
                    }
                    <div style="font-size:0.8rem;color:var(--ink-subtle);margin-top:8px;">
                      Shared by <strong>${esc(j.alumni_name)}</strong> ${j.alumni_batch ? `(Batch ${j.alumni_batch})` : ""} · Contact: <span class="mono">${esc(j.application_target)}</span>
                    </div>
                    ${
                      j.my_application && !(j.applicants || []).length
                        ? `<div style="margin-top:10px;padding:9px 11px;border-radius:10px;background:#ecfdf5;border:1px solid rgba(16,185,129,0.28);font-size:0.78rem;">
                             <strong style="color:#047857;">Your Submitted Application (${esc(j.my_application.usn)})</strong>
                             <div class="toolbar-group" style="margin-top:5px;gap:6px;">
                               ${j.my_application.resume_file_url || j.my_application.resume_url ? `<a class="btn btn-secondary btn-xs" href="${esc(j.my_application.resume_file_url || j.my_application.resume_url)}" target="_blank" rel="noopener noreferrer">Resume Attached &nearr;</a>` : ""}
                               ${j.my_application.linkedin_url ? `<a class="btn btn-secondary btn-xs" href="${esc(j.my_application.linkedin_url)}" target="_blank" rel="noopener noreferrer">LinkedIn Connected &nearr;</a>` : ""}
                               ${(j.my_application.idt_projects || []).length ? `<span class="badge badge-green">${j.my_application.idt_projects.length} IDT Project(s) Linked</span>` : ""}
                             </div>
                           </div>`
                        : ""
                    }
                    ${
                      (j.applicants || []).length
                        ? `<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--surface-alt);border:1px solid var(--border);">
                            <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--ink-subtle);margin-bottom:8px;">Applicants (${j.applicants.length}) — Resume, LinkedIn, IDT &amp; Verified Portfolio</div>
                            <div style="display:flex;flex-direction:column;gap:8px;">
                              ${j.applicants.map(renderApplicantRow).join("")}
                            </div>
                          </div>`
                        : ""
                    }
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;gap:8px;flex-wrap:wrap;">
                    <span style="font-size:0.78rem;color:var(--ink-subtle);"><strong>${j.interest_count}</strong> student(s) applied</span>
                    <div class="toolbar-group">
                      ${
                        j.status === "open"
                          ? j.has_applied
                            ? `<span class="badge badge-green">Application &amp; Portfolio Submitted</span>`
                            : `<button type="button" class="btn btn-primary btn-xs" data-apply-job="${j.id}">Apply (Resume, LinkedIn &amp; IDT)</button>`
                          : ""
                      }
                      ${
                        isHod || (user && user.email.toLowerCase() === j.alumni_email.toLowerCase())
                          ? `<button type="button" class="btn btn-secondary btn-xs" data-toggle-job="${j.id}" data-next="${j.status === "open" ? "closed" : "open"}">${j.status === "open" ? "Close" : "Reopen"}</button>`
                          : ""
                      }
                    </div>
                  </div>
                </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No career openings match the selected filter.</div>`
          }
        </div>
      `;
    } else if (activeSubtab === "rd") {
      const rdStatusLabel = {
        pending_review: "Pending Faculty Review",
        discussion_scheduled: "Discussion Scheduled",
        active_collab: "Active SIT Collaboration",
        completed: "Completed",
        declined: "Declined",
      };
      pillarHtml = `
        <div class="faculty-desk-card animate-in">
          <div>
            <span class="charter-badge" style="margin-bottom:8px;">R&amp;D &amp; Academic Collaboration Desk</span>
            <h3 style="margin:0 0 4px;color:#fff;font-size:1.3rem;">R&amp;D &amp; Industry Collaboration — ${esc(fac.title)}</h3>
            <p style="margin:0;color:rgba(226,232,240,0.88);font-size:0.88rem;max-width:680px;">
              <strong>${esc(fac.title)}</strong> · ${esc(fac.department)}.<br/>
              Propose joint aerospace prototypes, industry-defined student capstones, wind-tunnel and propulsion testing partnerships, MoUs, or co-authored research papers with SIT Mangaluru.
            </p>
            <div class="mono" style="font-size:0.78rem;color:#7dd3fc;margin-top:8px;">Direct Desk Email: ${esc(fac.email)}</div>
          </div>
          <div>
            <button type="button" class="btn btn-hero" id="btn-propose-rd">+ Propose R&amp;D Collaboration</button>
          </div>
        </div>

        <div class="grid-2">
          ${
            rds.length
              ? rds
                  .map(
                    (r, idx) => `
                <div class="card reveal" style="--delay:${idx * 60}ms;border-left:4px solid ${r.status === "active_collab" ? "var(--emerald)" : r.status === "discussion_scheduled" ? "var(--accent)" : "var(--amber)"};">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <span class="badge badge-blue">${esc(r.collab_type)}</span>
                      <span class="badge badge-slate">${esc(r.target_lab_label)}</span>
                    </div>
                    ${UI.statusBadge(rdStatusLabel[r.status] || r.status)}
                  </div>
                  <h3 style="margin:4px 0 4px;font-size:1.06rem;">${esc(r.title)}</h3>
                  <div style="font-size:0.82rem;color:var(--accent-dark);font-weight:600;margin-bottom:8px;">
                    ${esc(r.alumni_name)} ${r.alumni_batch ? `(Batch ${r.alumni_batch})` : ""} · ${esc(r.organization)}
                  </div>
                  <p style="margin:0 0 8px;font-size:0.85rem;color:var(--ink-muted);">${esc(r.technical_scope)}</p>
                  <div style="font-size:0.82rem;background:var(--surface-alt);padding:9px 11px;border-radius:8px;border:1px solid var(--border);margin-bottom:10px;">
                    <strong>Expected Outcome:</strong> ${esc(r.expected_outcome)}
                    ${r.preferred_slot ? `<div style="margin-top:3px;color:var(--ink-subtle);">Preferred Slot: ${esc(r.preferred_slot)}</div>` : ""}
                  </div>
                  ${
                    r.faculty_response
                      ? `<div style="font-size:0.82rem;background:var(--emerald-soft);color:#065f46;padding:8px 10px;border-radius:8px;margin-bottom:10px;">
                          <strong>Head of Department (HOD):</strong> ${esc(r.faculty_response)}
                        </div>`
                      : ""
                  }
                  ${
                    isHod && r.status !== "completed" && r.status !== "declined"
                      ? `<div class="toolbar-group" style="padding-top:8px;border-top:1px solid var(--border);">
                          ${r.status === "pending_review" ? `<button type="button" class="btn btn-secondary btn-xs" data-review-rd="${r.id}" data-decision="discussion_scheduled">Schedule Discussion</button>` : ""}
                          ${r.status !== "active_collab" ? `<button type="button" class="btn btn-success btn-xs" data-review-rd="${r.id}" data-decision="active_collab">Activate Collaboration</button>` : `<button type="button" class="btn btn-primary btn-xs" data-review-rd="${r.id}" data-decision="completed">Mark Completed</button>`}
                        </div>`
                      : ""
                  }
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No R&amp;D collaboration proposals recorded yet. Use the button above to propose a collaboration with the department.</div>`
          }
        </div>
      `;
    } else if (activeSubtab === "challenges") {
      const clubFilters = [
        { key: "all", label: "All Labs" },
        { key: "saosc", label: "SAOSC" },
        { key: "lakshya", label: "Srinivas Lakshya" },
        { key: "parallax", label: "Aero Parallax" },
      ];
      const statusFilters = [
        { key: "all", label: "All Statuses" },
        { key: "open", label: "Open" },
        { key: "closed", label: "Closed" },
      ];
      const trackOptions = ["all", ...Array.from(new Set(challenges.map((c) => c.skill_track).filter(Boolean)))];
      const filteredChallenges = challenges.filter((c) => {
        const clubOk = state.challengeClubFilter === "all" || c.club_slug === state.challengeClubFilter;
        const statusOk = state.challengeStatusFilter === "all" || (c.status || "open").toLowerCase() === state.challengeStatusFilter;
        const trackOk = state.challengeTrackFilter === "all" || c.skill_track === state.challengeTrackFilter;
        return clubOk && statusOk && trackOk;
      });

      const playbookCategories = [
        "all",
        "Flight Test & Avionics",
        "Propulsion & Static Fire",
        "CAD, FEA & CFD",
        "XR & Simulation",
        "Careers & GATE/MS",
      ];
      const plbQ = (state.playbookSearch || "").trim().toLowerCase();
      const filteredPlaybooks = playbooks.filter((p) => {
        const clubOk = state.playbookClubFilter === "all" || p.club_slug === state.playbookClubFilter;
        const catOk = state.playbookCategoryFilter === "all" || p.category === state.playbookCategoryFilter;
        const qOk =
          !plbQ ||
          [p.playbook_code, p.title, p.summary, p.key_takeaways, p.alumni_name, p.category]
            .some((v) => String(v || "").toLowerCase().includes(plbQ));
        return clubOk && catOk && qOk;
      });

      const endorsementBadge = (st) => {
        if (st === "endorsed_standout") return `<span class="badge badge-green">Standout Endorsed</span>`;
        if (st === "reviewed") return `<span class="badge badge-blue">Reviewed</span>`;
        return `<span class="badge badge-slate">Submitted</span>`;
      };

      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">NON-MONETARY SKILL CHALLENGES · VERIFIED PORTFOLIO ENDORSEMENTS</div>
            <h2 class="section-title">Alumni Design Challenges</h2>
            <p class="section-desc">Alumni pose authentic engineering briefs for SIT students. Solutions are submitted via USN and standout entries earn verified portfolio endorsements (zero monetary prizes).</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-post-challenge">+ Post Design Challenge</button>
        </div>

        <div class="toolbar" style="margin-bottom:18px;">
          <div class="toolbar-group">
            ${clubFilters
              .map(
                (f) => `<button type="button" class="btn btn-xs ${state.challengeClubFilter === f.key ? "btn-primary" : "btn-secondary"}" data-chl-club="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
            ${statusFilters
              .map(
                (f) => `<button type="button" class="btn btn-xs ${state.challengeStatusFilter === f.key ? "btn-primary" : "btn-secondary"}" data-chl-status="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
          </div>
          <div class="toolbar-group">
            <select class="select" id="chl-track-select" style="width:auto;min-width:0;max-width:100%;padding:6px 10px;font-size:0.8rem;">
              ${trackOptions
                .map(
                  (t) => `<option value="${esc(t)}" ${state.challengeTrackFilter === t ? "selected" : ""}>${t === "all" ? "All Skill Tracks" : esc(t)}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:34px;">
          ${
            filteredChallenges.length
              ? filteredChallenges
                  .map((c, idx) => {
                    const subs = Array.isArray(c.submissions) ? c.submissions : [];
                    const showReviewBtn = Boolean(c.can_review) || !user;
                    return `
                <div class="card card-hover reveal" style="--delay:${idx * 55}ms;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <span class="asset-tag-pill">${esc(c.challenge_code)}</span>
                        <span class="badge badge-slate">${esc(c.club_short_name || "All Labs")}</span>
                        <span class="badge badge-blue">${esc(c.skill_track)}</span>
                      </div>
                      ${UI.statusBadge(c.status)}
                    </div>
                    <h3 style="margin:4px 0 6px;font-size:1.08rem;">${esc(c.title)}</h3>
                    <div style="font-size:0.79rem;color:var(--ink-muted);margin-bottom:10px;">
                      Posted by <strong>${esc(c.alumni_name)}</strong>${c.alumni_reg_no ? ` <span class="mono" style="color:var(--accent-dark);">(${esc(c.alumni_reg_no)})</span>` : ""}${c.alumni_batch ? ` · Batch ${esc(c.alumni_batch)}` : ""}${c.alumni_org ? ` · ${esc(c.alumni_org)}` : ""}
                    </div>
                    <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:8px;padding:10px 12px;font-size:0.82rem;line-height:1.55;margin-bottom:10px;">
                      <div style="margin-bottom:6px;"><strong>Problem Brief:</strong> ${esc(c.problem_brief)}</div>
                      <div style="margin-bottom:6px;"><strong>Evaluation Criteria:</strong> ${esc(c.evaluation_criteria)}</div>
                      <div><strong>Deliverable:</strong> ${esc(c.deliverable_format)}</div>
                    </div>
                    <div class="mono" style="font-size:0.74rem;color:var(--ink-subtle);display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                      <span>Deadline: ${esc(c.deadline)}</span>
                      <span>${c.submissions_count || subs.length} Submission(s)${c.standout_count > 0 ? ` · ${c.standout_count} Standout` : ""}</span>
                    </div>
                    ${
                      subs.length
                        ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">
                             <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--ink-subtle);">Student Submissions (${subs.length})</div>
                             ${subs
                               .map(
                                 (s) => `
                               <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:8px;padding:9px 11px;font-size:0.8rem;">
                                 <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                                   <span><strong>${esc(s.student_name)}</strong> <span class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">(${esc(s.student_usn)})</span></span>
                                   ${endorsementBadge(s.endorsement_status)}
                                 </div>
                                 <p style="margin:0 0 6px;color:var(--ink-muted);line-height:1.48;">${esc(s.solution_summary)}</p>
                                 ${
                                   s.alumni_feedback
                                     ? `<div style="background:#ecfdf5;border:1px solid rgba(16,185,129,0.28);border-radius:6px;padding:6px 9px;color:#065f46;font-size:0.77rem;margin-bottom:6px;">
                                          <strong>${esc(s.reviewed_by_name || c.alumni_name)}:</strong> ${esc(s.alumni_feedback)}
                                        </div>`
                                     : ""
                                 }
                                 <div class="toolbar-group" style="gap:6px;">
                                   ${s.artifact_url ? `<a class="btn btn-secondary btn-xs" href="${esc(s.artifact_url)}" target="_blank" rel="noopener noreferrer">Artifact &nearr;</a>` : ""}
                                   ${showReviewBtn ? `<button type="button" class="btn btn-secondary btn-xs" data-review-submission="${s.id}" data-challenge-id="${c.id}">Review / Endorse</button>` : ""}
                                 </div>
                               </div>`
                               )
                               .join("")}
                           </div>`
                        : ""
                    }
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;gap:8px;flex-wrap:wrap;">
                    <span style="font-size:0.76rem;color:var(--ink-subtle);">${c.status === "open" ? "Open for USN-mapped student submissions" : "Challenge closed"}</span>
                    ${c.status === "open" ? `<button type="button" class="btn btn-primary btn-xs" data-submit-challenge="${c.id}">Submit Solution (USN)</button>` : ""}
                  </div>
                </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No design challenges match the selected filters.</div>`
          }
        </div>

        <div class="section-header" style="margin-top:32px;">
          <div>
            <div class="section-kicker">FIELD-TESTED TECHNICAL GUIDES · ZERO-COST KNOWLEDGE SHARING</div>
            <h2 class="section-title">Aerospace Playbooks &amp; Checklists</h2>
            <p class="section-desc">Practical checklists, flight-test SOPs, simulation guides, and GATE/MS roadmaps authored by SIT alumni.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-publish-playbook">+ Publish Playbook</button>
        </div>

        <div class="toolbar" style="margin-bottom:18px;">
          <div class="toolbar-group">
            ${clubFilters
              .map(
                (f) => `<button type="button" class="btn btn-xs ${state.playbookClubFilter === f.key ? "btn-primary" : "btn-secondary"}" data-plb-club="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
          </div>
          <div class="toolbar-group" style="flex-wrap:wrap;max-width:100%;">
            ${playbookCategories
              .map(
                (cat) => `<button type="button" class="btn btn-xs ${state.playbookCategoryFilter === cat ? "btn-primary" : "btn-secondary"}" data-plb-cat="${esc(cat)}">${cat === "all" ? "All Categories" : esc(cat)}</button>`
              )
              .join("")}
            <input class="input input-inline" id="plb-search-input" value="${esc(state.playbookSearch)}" placeholder="Search playbooks, tools, authors..." style="flex:1 1 200px;max-width:100%;padding:6px 11px;font-size:0.8rem;" />
          </div>
        </div>

        <div class="grid-2">
          ${
            filteredPlaybooks.length
              ? filteredPlaybooks
                  .map((p, idx) => {
                    const takeaways = Array.isArray(p.takeaways_list) && p.takeaways_list.length
                      ? p.takeaways_list
                      : String(p.key_takeaways || "")
                          .split(/\||\r?\n/)
                          .map((x) => x.trim())
                          .filter(Boolean);
                    return `
                <div class="card card-hover reveal" style="--delay:${idx * 55}ms;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <span class="asset-tag-pill">${esc(p.playbook_code)}</span>
                        <span class="badge badge-slate">${esc(p.club_short_name || "All Labs")}</span>
                      </div>
                      <span class="badge badge-blue">${esc(p.category)}</span>
                    </div>
                    <h3 style="margin:4px 0 6px;font-size:1.08rem;">${esc(p.title)}</h3>
                    <div style="font-size:0.79rem;color:var(--ink-muted);margin-bottom:8px;">
                      By <strong>${esc(p.alumni_name)}</strong>${p.alumni_reg_no ? ` <span class="mono" style="color:var(--accent-dark);">(${esc(p.alumni_reg_no)})</span>` : ""}${p.alumni_batch ? ` · Batch ${esc(p.alumni_batch)}` : ""}${p.alumni_org ? ` · ${esc(p.alumni_org)}` : ""}
                    </div>
                    <p style="margin:0 0 10px;font-size:0.84rem;color:var(--ink-muted);line-height:1.55;">${esc(p.summary)}</p>
                    ${
                      takeaways.length
                        ? `<div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:8px;padding:9px 12px;margin-bottom:8px;">
                             <div style="font-size:0.71rem;font-weight:700;text-transform:uppercase;color:var(--ink-subtle);margin-bottom:4px;">Key Takeaways</div>
                             <ul style="margin:0;padding-left:18px;font-size:0.8rem;color:var(--ink);line-height:1.52;">
                               ${takeaways.map((tk) => `<li>${esc(tk)}</li>`).join("")}
                             </ul>
                           </div>`
                        : ""
                    }
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-secondary btn-xs" data-helpful-playbook="${p.id}">&#9650; Helpful (<span data-helpful-count="${p.id}">${p.helpful_count || 0}</span>)</button>
                    ${p.resource_url ? `<a class="btn btn-primary btn-xs" href="${esc(p.resource_url)}" target="_blank" rel="noopener noreferrer">Open Reference Resource &rarr;</a>` : `<span style="font-size:0.74rem;color:var(--ink-subtle);">In-Portal Checklist</span>`}
                  </div>
                </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No playbooks match the selected filters.</div>`
          }
        </div>
      `;
    } else {
      pillarHtml = renderAlumniView(data.workshops || {}, "hub", false, isHod, true);
    }

    return `
      <section class="hero" style="padding:48px 0 54px;">
        <img class="hero-bg-img" src="/static/images/alumni-circle.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Dedicated Alumni Network · alumni.avartan.in</div>
            <h1>SIT Aeronautical <span class="hero-accent-word">Alumni Portal</span> — Inspire, Mentor &amp; Equip</h1>
            <p>
              Meet SIT Aeronautical Engineering alumni across UAVs, space launch vehicles, CSIR-NAL, XR simulation, and global universities. Request 1-to-1 mentorship via USN, browse HOD-moderated career Q&amp;A, explore internships with prerequisites, ship direct laboratory hardware to the <strong>Head of Department (HOD)</strong>, and collaborate on R&amp;D.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-contribute-spotlight" id="btn-hero-meet-alumni">Meet Our Alumni (${directory.length})</button>
              <button type="button" class="btn btn-hero" id="btn-hero-qa-tab">Ask Alumni Q&amp;A</button>
              <button type="button" class="btn btn-hero-ghost" id="btn-hero-voluntary-ship">+ Contribute Hardware</button>
              <button type="button" class="btn btn-hero-ghost" id="btn-hero-post-job">+ Post Internship</button>
            </div>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">ALUMNI NETWORK · ALUMNI.AVARTAN.IN</div>
            <div class="hero-meta-row"><span>Inspiring Alumni Profiles</span><strong>${directory.length} (${mentorshipStats.open_mentors || 0} Mentors)</strong></div>
            <div class="hero-meta-row"><span>HOD-Moderated Q&amp;A</span><strong>${mentorshipStats.total_qa_published || 0} Topics · ${mentorshipStats.total_qa_answers || 0} Answers</strong></div>
            <div class="hero-meta-row"><span>Open Hardware &amp; Roles</span><strong>${openCompCount} Hardware · ${jobs.filter((j) => j.status === "open").length} Roles</strong></div>
            <div class="hero-meta-row"><span>Receiving Authority</span><strong>Head of Department (HOD)</strong></div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">
        <div class="card alumni-triage-strip animate-in" style="margin-bottom:18px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-left:4px solid var(--accent);">
          <strong style="font-size:0.86rem;color:var(--ink);text-transform:uppercase;letter-spacing:0.05em;">Where Alumni Can Help Today</strong>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-xs triage-pill" data-alumni-subtab="qa"><strong>${triage.open_qa_questions || 0}</strong> Q&amp;A awaiting reply</button>
            <button type="button" class="btn btn-secondary btn-xs triage-pill" data-alumni-subtab="components"><strong>${triage.open_component_requests || 0}</strong> Open hardware requests</button>
            <button type="button" class="btn btn-secondary btn-xs triage-pill" data-alumni-subtab="challenges"><strong>${triage.open_challenges || 0}</strong> Open design challenges</button>
            <button type="button" class="btn btn-secondary btn-xs triage-pill" data-alumni-subtab="jobs"><strong>${triage.open_jobs || 0}</strong> Active internship/job boards</button>
            <button type="button" class="btn btn-secondary btn-xs triage-pill" data-alumni-subtab="challenges"><strong>${triage.published_playbooks || 0}</strong> Published playbooks</button>
          </div>
        </div>

        ${
          state.context !== "alumni"
            ? `<div class="portal-pillar-tabs">
                <button type="button" class="portal-pillar-btn ${activeSubtab === "directory" ? "active" : ""}" data-alumni-subtab="directory">
                  <strong>Meet Our Alumni (${directory.length})</strong>
                  <small>Stories &amp; 1-to-1 Mentors</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "qa" ? "active" : ""}" data-alumni-subtab="qa">
                  <strong>Advice &amp; Q&amp;A (${mentorshipStats.total_qa_published || 0})</strong>
                  <small>HOD-Moderated Board</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "components" ? "active" : ""}" data-alumni-subtab="components">
                  <strong>Component Support (${openCompCount})</strong>
                  <small>Direct Hardware to HOD</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "jobs" ? "active" : ""}" data-alumni-subtab="jobs">
                  <strong>Careers &amp; Internships (${jobs.filter((j) => j.status === "open").length})</strong>
                  <small>Prerequisites &amp; Referrals</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "rd" ? "active" : ""}" data-alumni-subtab="rd">
                  <strong>R&amp;D Desk (${rds.length})</strong>
                  <small>Academic Collaborations</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "workshops" ? "active" : ""}" data-alumni-subtab="workshops">
                  <strong>Workshops (${((data.workshops && data.workshops.upcoming_sessions) || []).length})</strong>
                  <small>Tech Talks &amp; Needs</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "challenges" ? "active" : ""}" data-alumni-subtab="challenges">
                  <strong>Challenges &amp; Playbooks (${challenges.length + playbooks.length})</strong>
                  <small>Briefs &amp; Lab Guides</small>
                </button>
                <button type="button" class="portal-pillar-btn ${activeSubtab === "honours" ? "active" : ""}" data-alumni-subtab="honours">
                  <strong>★ Honour Wall (${honours.length})</strong>
                  <small>Badges &amp; Citations</small>
                </button>
              </div>`
            : ""
        }

        ${pillarHtml}

        ${
          activeSubtab === "directory"
            ? renderIdtGlimpseBand(
                data.idt_glimpse || [],
                data.idt_summary || {},
                data.idt_portal_url || "https://sitmng.ac.in/idt/",
                "Student IDT Glimpse — What SIT Aeronautical Students Are Discovering"
              )
            : `<div class="card idt-glimpse-compact" style="margin-top:24px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 18px;">
                <span style="font-size:0.84rem;color:var(--ink-muted);"><strong>SITMNG SIDE / IDT Showcase:</strong> ${(data.idt_summary && data.idt_summary.published_projects) || 0} verified Aeronautical student discoveries open for alumni feedback.</span>
                <button type="button" class="btn btn-secondary btn-xs" data-switch-hub-tab="idt">Explore Full IDT Showcase &rarr;</button>
              </div>`
        }
      </div>
    `;
  }

  function renderIdtGlimpseBand(projects, summary, portalUrl, heading) {
    const list = projects || [];
    const s = summary || {};
    return `
      <div class="idt-glimpse-band reveal">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:16px;">
          <div>
            <div class="section-kicker" style="color:#0f766e;">SRINIVAS INNOVATION HUB · SIDE FRAMEWORK (NAAC 'A' · IIC 4-STAR)</div>
            <h2 style="margin:2px 0 6px;font-size:1.35rem;color:var(--ink);">${esc(heading)}</h2>
            <p style="margin:0;font-size:0.86rem;color:var(--ink-muted);max-width:740px;">
              Through SIT's <strong>Innovation &amp; Design Thinking (IDT / SIDE)</strong> program (<em>Discover Before You Design</em>), Aeronautical Engineering students investigate real-world regional problems, interview field stakeholders, map UN SDGs, and progress toward working prototypes, patents, and ventures. Since <span class="mono">sitmng.ac.in/idt/</span> is login-gated for campus coursework, Avartan gives alumni and recruiters direct visibility into verified student work.
            </p>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-primary btn-sm" data-switch-hub-tab="idt">Explore Full IDT Showcase &rarr;</button>
            <a href="${esc(portalUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open SITMNG IDT Portal &nearr;</a>
          </div>
        </div>

        <div class="chip-row" style="margin:0 0 16px;">
          <span class="chip"><strong>${s.published_projects || list.length}</strong> Verified AE Projects</span>
          <span class="chip"><strong>${s.total_stakeholders || 0}</strong> Field Stakeholders Interviewed</span>
          <span class="chip"><strong>${s.unique_sdgs || 0}</strong> UN SDGs Addressed</span>
          <span class="chip"><strong>${s.alumni_notes_count || 0}</strong> Alumni Mentorship Notes</span>
        </div>

        <div class="grid-3">
          ${list
            .map(
              (p) => `
            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;border-top:3px solid ${esc(clubAccent(p.linked_club || p.accent_color, "#0f766e"))};">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                  <span class="asset-tag-pill">${esc(p.discovery_code)}</span>
                  <span class="badge badge-blue">${esc(p.side_stage)}</span>
                </div>
                <strong style="display:block;font-size:0.95rem;line-height:1.35;margin-bottom:4px;">${esc(p.title)}</strong>
                <div style="font-size:0.77rem;color:var(--ink-subtle);margin-bottom:6px;">
                  ${esc(p.student_name)}${p.student_usn ? ` (<span class="mono">${esc(p.student_usn)}</span>)` : ""} · ${esc(p.stakeholders_interviewed)} stakeholders
                </div>
                <p style="margin:0;font-size:0.81rem;color:var(--ink-muted);line-height:1.48;">
                  ${esc((p.problem_statement || "").slice(0, 145))}${(p.problem_statement || "").length > 145 ? "…" : ""}
                </p>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--border);padding-top:9px;">
                <span class="badge badge-slate" style="color:${esc(clubAccent(p.linked_club || p.accent_color, "#0f766e"))}">${esc(p.club_short_name)}</span>
                <button type="button" class="btn btn-secondary btn-xs" data-tab="idt">Inspect &amp; Mentor &rarr;</button>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // SITMNG SIDE / INNOVATION & DESIGN THINKING (IDT) SHOWCASE VIEW
  // ---------------------------------------------------------------------------
  function renderIdtShowcaseView() {
    const data = state.idtData;
    if (!data) {
      return `<div class="container page-body"><div class="card empty-state">Loading Aeronautical IDT &amp; SIDE Showcase…</div></div>`;
    }
    const meta = data.portal_meta || {};
    const summary = data.summary || {};
    const allProjects = data.projects || [];
    const isHod = Boolean(data.can_verify);
    const canSubmit = Boolean(data.can_submit);

    const q = state.idtSearch.trim().toLowerCase();
    const filtered = allProjects.filter((p) => {
      const stageOk = state.idtStageFilter === "all" || p.side_stage === state.idtStageFilter;
      const clubOk = state.idtClubFilter === "all" || p.linked_club === state.idtClubFilter;
      const qOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.problem_statement.toLowerCase().includes(q) ||
        p.student_name.toLowerCase().includes(q) ||
        (p.student_usn || "").toLowerCase().includes(q) ||
        (p.discovery_code || "").toLowerCase().includes(q) ||
        (p.field_site || "").toLowerCase().includes(q) ||
        (p.sdg_tags || "").toLowerCase().includes(q);
      return stageOk && clubOk && qOk;
    });

    const stageMeta = [
      { key: "Step 1 · Problem Discovery", label: "Step 1 · Sem 1", title: "Real-World Problem Discovery", desc: "Field observation, stakeholder interviews & UN SDG mapping" },
      { key: "Step 2 · Working Prototype", label: "Step 2 · Sem 2", title: "Working Prototype", desc: "Cross-disciplinary lab build & validation testing" },
      { key: "Step 3 · IP & Research", label: "Step 3 · IP & Research", title: "Patent & Journal", desc: "Yukti Innovation Repository, provisional patents & papers" },
      { key: "Step 4 · Venture Track", label: "Step 4 · Founder Track", title: "Student Startup & Venture", desc: "SIT Yukti Cell & Srinivas Incubation translation" },
    ];

    const clubFilters = [
      { key: "all", label: "All Tracks" },
      { key: "saosc", label: "SAOSC" },
      { key: "lakshya", label: "Srinivas Lakshya" },
      { key: "parallax", label: "Aero Parallax" },
      { key: "department", label: "Core Aeronautical" },
    ];

    return `
      <section class="hero hero-compact">
        <img class="hero-bg-img" src="/static/images/gallery-workshop-flight.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Srinivas Innovation Hub · SIDE Framework · AE Branch</div>
            <h1>Innovation &amp; <span class="hero-accent-word">Design Thinking</span> Showcase</h1>
            <p>
              <strong>Discover Before You Design.</strong> Public visibility window into Aeronautical Engineering student field discoveries, stakeholder validations, working prototypes, and venture tracks aligned with the official <strong>SITMNG IDT Portal</strong>.
            </p>
            <div class="hero-actions">
              <a href="${esc(meta.url || "https://sitmng.ac.in/idt/")}" target="_blank" rel="noopener noreferrer" class="btn btn-hero">Open SITMNG IDT Portal &nearr;</a>
              ${canSubmit ? `<button type="button" class="btn btn-hero-ghost" id="btn-submit-idt">+ Submit AE IDT Project</button>` : ""}
              <button type="button" class="btn btn-hero-ghost" data-tab="alumni">Back to Alumni Portal</button>
            </div>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">SITMNG SIDE · AE SNAPSHOT</div>
            <div class="hero-meta-row"><span>Published AE Projects</span><strong>${summary.published_projects || 0} Verified</strong></div>
            <div class="hero-meta-row"><span>Stakeholders Interviewed</span><strong>${summary.total_stakeholders || 0} Field</strong></div>
            <div class="hero-meta-row"><span>UN SDGs Mapped</span><strong>${summary.unique_sdgs || 0} Goals</strong></div>
            <div class="hero-meta-row"><span>Alumni Mentor Notes</span><strong>${summary.alumni_notes_count || 0} Posted</strong></div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">
        <div class="idt-bridge-card animate-in" style="padding:16px 22px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;">
          <div>
            <div class="mono" style="font-size:0.7rem;color:#7dd3fc;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;margin-bottom:6px;">
              ${esc(meta.name || "Srinivas Innovation Hub — SIDE Framework")} · <span style="color:#fde68a;">${esc(meta.branch_code || "AE — Aeronautical Engineering")}</span> · Example: <span style="color:#bae6fd;">${esc(meta.enrollment_example || "SIDESIT26AE001")}</span>
            </div>
            <div class="chip-row" style="margin:0;">
              ${(meta.accreditations || []).map((acc) => `<span class="chip" style="background:rgba(255,255,255,0.1);color:#e2e8f0;border-color:rgba(125,211,252,0.28);">${esc(acc)}</span>`).join("")}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            ${
              canSubmit
                ? `<button type="button" class="btn btn-hero-ghost btn-xs" id="btn-submit-idt-card">+ Add AE IDT Record</button>`
                : `<button type="button" class="btn btn-hero-ghost btn-xs" id="btn-idt-signin-prompt">Sign In to Submit</button>`
            }
          </div>
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">ENTREPRENEURSHIP &amp; VENTURE PATHWAY · SIDE</div>
            <h2 class="section-title">Filter by SIDE Progression Stage</h2>
            <p class="section-desc">Track how first-semester Aeronautical problem discoveries evolve into prototypes inside SAOSC, Srinivas Lakshya, and Aero Parallax.</p>
          </div>
          ${state.idtStageFilter !== "all" ? `<button type="button" class="btn btn-secondary btn-xs" data-idt-stage="all">Show All 4 Stages</button>` : ""}
        </div>

        <div class="side-pathway-grid">
          ${stageMeta
            .map((st) => {
              const cnt = allProjects.filter((p) => p.approval_status === "published" && p.side_stage === st.key).length;
              const active = state.idtStageFilter === st.key;
              return `
                <button type="button" class="side-stage-btn ${active ? "active" : ""}" data-idt-stage="${active ? "all" : esc(st.key)}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <span class="mono" style="font-size:0.7rem;font-weight:700;color:${active ? "#fde68a" : "var(--accent-dark)"};">${esc(st.label)}</span>
                    <span class="badge ${active ? "badge-blue" : "badge-slate"}">${cnt}</span>
                  </div>
                  <strong style="display:block;font-size:0.94rem;margin-top:4px;">${esc(st.title)}</strong>
                  <small>${esc(st.desc)}</small>
                </button>`;
            })
            .join("")}
        </div>

        <div class="toolbar" style="margin-bottom:20px;">
          <div class="toolbar-group">
            ${clubFilters
              .map(
                (f) =>
                  `<button type="button" class="btn btn-xs ${state.idtClubFilter === f.key ? "btn-primary" : "btn-secondary"}" data-idt-club="${esc(f.key)}">${esc(f.label)}</button>`
              )
              .join("")}
          </div>
          <div class="toolbar-group">
            <input class="input input-inline" id="idt-search-input" value="${esc(state.idtSearch)}" placeholder="Search project, student, USN, site, SDG…" />
          </div>
        </div>

        <div class="grid-2">
          ${
            filtered.length
              ? filtered
                  .map(
                    (p, idx) => `
                <article class="idt-card reveal" style="--delay:${(idx % 6) * 55}ms">
                  <div>
                    <div class="idt-card-media">
                      <img src="${esc(p.image_url || "/static/images/gallery-workshop-flight.jpg")}" alt="${esc(p.title)}" loading="lazy" />
                      <div class="idt-card-media-overlay">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span class="asset-tag-pill" style="background:rgba(6,19,43,0.88);color:#7dd3fc;border-color:rgba(125,211,252,0.45);">${esc(p.discovery_code)}</span>
                          ${
                            p.approval_status === "pending_hod"
                              ? UI.statusBadge("pending_hod")
                              : `<span class="badge badge-blue" style="background:rgba(6,19,43,0.92);color:#e0f2fe;border:1px solid rgba(125,211,252,0.45);">${esc(p.side_stage)}</span>`
                          }
                        </div>
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                          <span class="mono" style="font-size:0.72rem;color:#e2e8f0;font-weight:600;">${esc(p.semester_label)} · ${esc(p.stakeholders_interviewed)} Stakeholders Interviewed</span>
                          <span class="badge badge-slate" style="background:#ffffff;color:${esc(clubAccent(p.linked_club || p.accent_color, "#0f172a"))};">${esc(p.club_short_name)}</span>
                        </div>
                      </div>
                    </div>

                    <div class="idt-card-body">
                      <div>
                        <h3 style="margin:0 0 6px;font-size:1.08rem;line-height:1.3;">${esc(p.title)}</h3>
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.8rem;color:var(--ink-muted);margin-bottom:8px;">
                          <span>
                            Lead: <strong>${esc(p.student_name)}</strong>${p.student_usn ? ` (<span class="mono">${esc(p.student_usn)}</span>)` : ""}
                            ${p.side_enrollment_id ? ` · <span class="mono" style="font-size:0.73rem;">${esc(p.side_enrollment_id)}</span>` : ""}
                          </span>
                          ${
                            p.has_portfolio && p.student_usn
                              ? `<button type="button" class="btn btn-secondary btn-xs" data-open-dossier="${esc(p.student_usn)}">Student Portfolio &rarr;</button>`
                              : ""
                          }
                        </div>

                        <div style="font-size:0.78rem;color:var(--accent-dark);font-weight:600;margin-bottom:8px;">
                          Field Observation Site: ${esc(p.field_site)}
                        </div>

                        <div class="comp-spec-box" style="margin-bottom:10px;">
                          <strong style="display:block;font-size:0.71rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink);margin-bottom:3px;">Observed Real-World Problem</strong>
                          ${esc(p.problem_statement)}
                        </div>

                        ${
                          p.prototype_summary
                            ? `<p style="margin:0 0 10px;font-size:0.83rem;color:var(--ink-muted);line-height:1.5;">
                                <strong style="color:var(--ink);">Prototype &amp; Validation:</strong> ${esc(p.prototype_summary)}
                              </p>`
                            : ""
                        }

                        ${
                          (p.sdg_list || []).length
                            ? `<div class="chip-row" style="margin:0 0 8px;">${p.sdg_list.map((s) => `<span class="sdg-pill">${esc(s)}</span>`).join("")}</div>`
                            : ""
                        }

                        ${
                          (p.badge_list || []).length
                            ? `<div class="chip-row" style="margin:0 0 10px;">${p.badge_list.map((b) => `<span class="side-badge-pill">★ ${esc(b)}</span>`).join("")}</div>`
                            : ""
                        }

                        ${
                          (p.feedback || []).length
                            ? `<div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                                <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--ink-subtle);">Alumni Mentorship &amp; Validation (${p.feedback.length})</div>
                                ${p.feedback
                                  .map(
                                    (fb) => `
                                  <div class="idt-feedback-box">
                                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                                      <span><strong>${esc(fb.alumni_name)}</strong>${fb.alumni_reg_no ? ` <span class="mono" style="font-size:0.7rem;color:var(--accent-dark);">(${esc(fb.alumni_reg_no)})</span>` : ""}${fb.alumni_batch ? ` · Batch ${esc(fb.alumni_batch)}` : ""}</span>
                                      <span class="badge badge-blue">${esc(fb.feedback_type)}</span>
                                    </div>
                                    <div style="font-size:0.74rem;color:var(--ink-subtle);margin-bottom:4px;">${esc(fb.alumni_org)}</div>
                                    <div style="color:var(--ink-muted);">${esc(fb.comment)}</div>
                                  </div>`
                                  )
                                  .join("")}
                              </div>`
                            : ""
                        }
                      </div>

                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-top:1px solid var(--border);padding-top:11px;margin-top:6px;">
                        ${
                          p.approval_status === "pending_hod"
                            ? isHod
                              ? `<span style="font-size:0.77rem;color:var(--ink-subtle);">Awaiting HOD verification</span>
                                 <div class="toolbar-group">
                                   <button type="button" class="btn btn-success btn-xs" data-approve-idt="${p.id}">Verify &amp; Publish</button>
                                   <button type="button" class="btn btn-danger btn-xs" data-decline-idt="${p.id}">Decline</button>
                                 </div>`
                              : `<span style="font-size:0.77rem;color:var(--ink-subtle);">Submitted for Head of Department verification</span>`
                            : `<div style="font-size:0.75rem;color:var(--ink-subtle);">Team: ${esc(p.team_members || p.student_name)}</div>
                               <div class="toolbar-group">
                                 <button type="button" class="btn btn-primary btn-xs" data-idt-feedback="${p.id}">+ Alumni Mentorship Note</button>
                                 <a href="${esc(p.evidence_url || "https://sitmng.ac.in/idt/")}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs">SITMNG IDT &nearr;</a>
                               </div>`
                        }
                      </div>
                    </div>
                  </div>
                </article>`
                  )
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No Aeronautical IDT projects match the selected stage or search filter.</div>`
          }
        </div>
      </div>
    `;
  }

  function renderAlumniView(alumniData, targetClub, canPostNeed, canApprove, embedded = false) {
    const ws = alumniData || {};
    const needs = ws.expertise_needs || [];
    const upcoming = ws.upcoming_sessions || [];
    const pending = ws.pending_proposals || [];
    const impact = ws.impact_wall || [];
    const canRequestComp =
      targetClub !== "hub" &&
      state.clubData &&
      state.clubData.permissions &&
      state.clubData.permissions.is_club_member;

    const inner = `
        ${embedded ? "" : renderNonMonetaryBanner(targetClub)}

        <div class="section-header">
          <div>
            <div class="section-kicker">CURRENT LABORATORY EXPERTISE REQUESTS</div>
            <h2 class="section-title">Laboratory Expertise Needs Board</h2>
            <p class="section-desc">Focused technical areas where student laboratories welcome alumni workshops, design reviews, and technical mentorship.</p>
          </div>
          <div class="toolbar-group">
            ${canRequestComp ? `<button type="button" class="btn btn-primary btn-sm" data-request-club-component="${esc(targetClub)}">+ Request Project Component</button>` : ""}
            ${canPostNeed && targetClub !== "hub" ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-post-need">+ Post Lab Expertise Need</button>` : ""}
          </div>
        </div>

        <div class="grid-3">
          ${
            needs.length
              ? needs
                  .map(
                    (n, idx) => `
                <div class="card card-hover reveal" style="--delay:${idx * 55}ms;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">
                      <span class="badge badge-slate" style="color:${esc(clubAccent(n.club_slug || n.accent_color))}">${esc(n.club_short_name)}</span>
                      ${UI.statusBadge(n.status)}
                    </div>
                    <strong style="display:block;font-size:0.98rem;margin-bottom:4px;">${esc(n.title)}</strong>
                    <div class="chip-row" style="margin:4px 0 8px;">
                      <span class="chip">${esc(n.contribution_type)}</span>
                      <span class="chip">${esc(n.target_timeframe)}</span>
                    </div>
                    <p style="margin:0;font-size:0.85rem;color:var(--ink-muted);">${esc(n.description)}</p>
                  </div>
                  <div style="border-top:1px solid var(--border);padding-top:10px;display:flex;justify-content:space-between;align-items:center;">
                    ${
                      n.status === "open"
                        ? `<span style="font-size:0.78rem;color:var(--ink-subtle);">Voluntary Academic Session</span>
                           <button type="button" class="btn btn-primary btn-xs" data-volunteer-need="${n.id}">Volunteer to Conduct</button>`
                        : `<span style="font-size:0.8rem;color:var(--emerald);font-weight:700;">Matched: ${esc(n.matched_alumni_name)}</span>`
                    }
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">No open expertise requests for this filter.</div>`
          }
        </div>

        <div class="section-header">
          <div>
            <h2 class="section-title">Upcoming Approved Workshops &amp; Technical Lectures</h2>
            <p class="section-desc">Approved by the Head of Department and open for student registration.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-open-alumni-proposal="${esc(targetClub)}">+ Propose New Session</button>
        </div>

        <div class="grid-2">
          ${
            upcoming.length
              ? upcoming
                  .map(
                    (s) => `
                <div class="card">
                  <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
                    <div style="display:flex;gap:6px;">
                      <span class="badge badge-blue">${esc(s.contribution_type)}</span>
                      <span class="badge badge-slate">${esc(s.club_short_name)}</span>
                    </div>
                    <span class="badge badge-green">Open Registration</span>
                  </div>
                  <h3 style="margin:4px 0 6px;font-size:1.05rem;">${esc(s.title)}</h3>
                  <p style="margin:0 0 10px;font-size:0.86rem;color:var(--ink-muted);">${esc(s.abstract)}</p>
                  <div class="chip-row" style="margin-bottom:12px;">
                    <span class="chip">Speaker: ${esc(s.alumni_name)} ${s.alumni_batch ? `(Batch ${s.alumni_batch})` : ""}</span>
                    <span class="chip">${esc(s.alumni_org)}</span>
                    <span class="chip">${esc(s.proposed_date)} · ${esc(s.duration_hours)}</span>
                    <span class="chip">${esc(s.delivery_mode)}</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;">
                    <span style="font-size:0.82rem;color:var(--ink-subtle);">Seats filled: <strong>${s.registered_count} / ${s.max_seats}</strong></span>
                    <div class="toolbar-group">
                      ${canApprove ? `<button type="button" class="btn btn-secondary btn-xs" data-complete-alumni="${s.id}">Mark Completed</button>` : ""}
                      ${s.is_registered ? `<span class="badge badge-green">Seat Confirmed</span>` : `<button type="button" class="btn btn-primary btn-xs" data-rsvp-session="${s.id}">Register Seat</button>`}
                    </div>
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">No upcoming approved sessions scheduled. Alumni may submit a new session proposal above.</div>`
          }
        </div>

        ${
          pending.length
            ? `
          <div class="section-header">
            <div>
              <h2 class="section-title">Pending HOD / Faculty Review Queue</h2>
              <p class="section-desc">Submitted alumni proposals awaiting date confirmation &amp; approval.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Session Proposal</th><th>Alumnus</th><th>Club &amp; Mode</th><th>Date</th><th>Action</th></tr></thead>
              <tbody>
                ${pending
                  .map(
                    (p) => `
                  <tr>
                    <td><strong>${esc(p.title)}</strong><br/><small>${esc(p.contribution_type)} — ${esc(p.abstract.slice(0, 110))}…</small></td>
                    <td>${esc(p.alumni_name)}<br/><small>${esc(p.alumni_org)}</small></td>
                    <td>${esc(p.club_short_name)}<br/><small>${esc(p.delivery_mode)}</small></td>
                    <td class="mono">${esc(p.proposed_date)}</td>
                    <td>
                      ${
                        canApprove
                          ? `<div class="toolbar-group">
                              <button type="button" class="btn btn-success btn-xs" data-review-alumni="${p.id}" data-decision="approved">Approve &amp; Schedule</button>
                              <button type="button" class="btn btn-danger btn-xs" data-review-alumni="${p.id}" data-decision="declined">Decline</button>
                            </div>`
                          : UI.statusBadge("pending")
                      }
                    </td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`
            : ""
        }

        <div class="section-header">
          <div>
            <h2 class="section-title">Alumni Impact Wall</h2>
            <p class="section-desc">Recognizing SIT Aeronautical Engineering alumni who contributed technical workshops, lectures, and design reviews.</p>
          </div>
        </div>
        <div class="grid-2">
          ${
            impact.length
              ? impact
                  .map(
                    (s) => `
                <div class="card" style="border-left:4px solid var(--emerald);">
                  <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
                    <span class="badge badge-green">Delivered · ${esc(s.club_short_name)}</span>
                    <span class="mono" style="font-size:0.76rem;color:var(--ink-subtle);">${esc(s.proposed_date)}</span>
                  </div>
                  <strong style="display:block;font-size:0.98rem;">${esc(s.title)}</strong>
                  <div style="font-size:0.82rem;color:var(--ink-muted);margin:3px 0 8px;">
                    <strong>${esc(s.alumni_name)}</strong> ${s.alumni_batch ? `(Batch ${s.alumni_batch})` : ""} · ${esc(s.alumni_org)}
                  </div>
                  <p style="margin:0;font-size:0.85rem;color:var(--ink);background:var(--emerald-soft);padding:8px 10px;border-radius:8px;">
                    <strong>Student Outcome:</strong> ${esc(s.impact_summary || s.abstract)}
                  </p>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">Completed alumni sessions will be celebrated here.</div>`
          }
        </div>`;
    return embedded ? inner : `<div class="container page-body page-transition">${inner}</div>`;
  }

  function renderApplyView() {
    const clubs = state.bootstrap.clubs || [];
    const user = state.bootstrap.user;
    return `
      <section class="hero hero-compact">
        <img class="hero-bg-img" src="/static/images/hero-avartan.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Student Lab Induction · Dept. of Aeronautical Engineering</div>
            <h1>Apply to <span class="hero-accent-word">Avartan Lab Cohorts</span></h1>
            <p>
              Membership in <strong>SAOSC</strong>, <strong>Srinivas Lakshya Innovation Centre</strong>, and <strong>Aero Parallax</strong> is curated to maintain lab safety, serialized hardware stewardship, and competition readiness.
            </p>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">SELECTION BOARD</div>
            <div class="hero-meta-row"><span>Selection Oversight</span><strong>Head of Department (HOD)</strong></div>
            <div class="hero-meta-row"><span>Open Labs</span><strong>${clubs.filter((c) => c.recruitment_open).length} of ${clubs.length} Active</strong></div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">
        <div class="grid-3" style="margin-bottom:26px;">
          ${clubs
            .map(
              (c) => `
            <div class="card card-hover" style="border-top:3px solid ${esc(clubAccent(c))}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong>${esc(c.short_name)}</strong>
                ${c.recruitment_open ? `<span class="badge badge-green">Selection Open</span>` : `<span class="badge badge-slate">Closed</span>`}
              </div>
              <p style="margin:0;font-size:0.84rem;color:var(--ink-muted);">${esc(c.recruitment_note)}</p>
            </div>`
            )
            .join("")}
        </div>

        <div class="grid-apply">
          <div class="card">
            <h3 style="margin:0 0 10px;">Student Application Form</h3>
            ${
              !(user && user.global_role === "student")
                ? `<div class="alumni-lookup-box" style="margin-bottom:14px;">
                    <div style="font-size:0.8rem;font-weight:700;color:var(--ink);margin-bottom:6px;">Quick Auto-Fill via SIT Enrollment Number (USN)</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <input class="input mono" id="apply-usn-lookup" style="flex:1 1 150px;min-width:150px;max-width:100%;" placeholder="Enter Enrollment No. (e.g., 4SN24AE018)" />
                      <button type="button" class="btn btn-primary btn-sm" id="btn-apply-usn-lookup">Auto-Fill Profile</button>
                    </div>
                  </div>`
                : `<div class="mapped-alumni-card" style="margin-bottom:14px;">
                    <div>
                      <strong style="font-size:0.94rem;">${esc(user.full_name)}</strong>
                      ${user.usn ? `<span class="asset-tag-pill" style="margin-left:6px;">${esc(user.usn)}</span>` : ""}
                      <div class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">${esc(user.email)}</div>
                    </div>
                    <span class="badge badge-green">Mapped from Account</span>
                  </div>`
            }
            <form id="club-application-form" class="form-grid">
              <div class="form-field">
                <label>Target Club *</label>
                <select class="select" name="club_slug" required>
                  <option value="saosc">SAOSC — Drones &amp; RC Planes</option>
                  <option value="lakshya">Srinivas Lakshya Innovation Centre — Rockets &amp; CubeSats</option>
                  <option value="parallax">Aero Parallax — AR/VR in Aeronautical Engg.</option>
                </select>
              </div>
              <div class="form-field">
                <label>Current Semester *</label>
                <select class="select" name="semester" required>
                  <option value="3rd Sem">3rd Semester</option>
                  <option value="5th Sem">5th Semester</option>
                  <option value="7th Sem">7th Semester</option>
                </select>
              </div>
              <div class="form-field">
                <label>Student Full Name *</label>
                <input class="input" name="applicant_name" required value="${esc(user && user.global_role === "student" ? user.full_name : "")}" placeholder="Your full name" />
              </div>
              <div class="form-field">
                <label>USN *</label>
                <input class="input mono" name="usn" required value="${esc(user && user.global_role === "student" ? user.usn : "")}" placeholder="e.g., 4SN24AE018" />
              </div>
              <div class="form-field full">
                <label>Email Address *</label>
                <input class="input" type="email" name="email" required value="${esc(user && user.global_role === "student" ? user.email : "")}" placeholder="student@sitmng.ac.in" />
              </div>
              <div class="form-field full">
                <label>Hands-On Skills / Tools *</label>
                <input class="input" name="skills" required placeholder="e.g., SolidWorks, ArduPilot, Soldering, OpenRocket, Unity, Blender" />
              </div>
              <div class="form-field full">
                <label>Why do you want to be selected for this lab? *</label>
                <textarea class="textarea" name="statement" required placeholder="Briefly share any projects, simulator hours, or competitions you want to build toward..."></textarea>
              </div>
              <div class="form-field full" style="flex-direction:row;justify-content:flex-end;">
                <button type="submit" class="btn btn-primary">Submit Selection Application</button>
              </div>
            </form>
          </div>

          <div class="apply-guide-card">
            <div class="mono" style="font-size:0.7rem;color:#7dd3fc;letter-spacing:0.1em;text-transform:uppercase;font-weight:700;margin-bottom:8px;">COHORT SELECTION PROTOCOL</div>
            <h3 style="margin:0 0 10px;color:#fff;font-size:1.2rem;">How Induction Works</h3>
            <p style="margin:0 0 16px;font-size:0.86rem;color:rgba(226,232,240,0.86);line-height:1.6;">
              Every selected member receives access to serialized sensors, hardware vaults, competition teams, and an HOD-verified Recruiter Portfolio.
            </p>
            <div class="apply-step-row">
              <span class="apply-step-num">01</span>
              <div>
                <strong style="display:block;font-size:0.86rem;color:#fff;">Application Screening</strong>
                <span style="font-size:0.8rem;color:rgba(203,213,225,0.82);">Reviewed by the Club Lead and the Head of Department (HOD).</span>
              </div>
            </div>
            <div class="apply-step-row">
              <span class="apply-step-num">02</span>
              <div>
                <strong style="display:block;font-size:0.86rem;color:#fff;">Hands-On Lab Task</strong>
                <span style="font-size:0.8rem;color:rgba(203,213,225,0.82);">Short practical bench test in CAD, soldering, telemetry, or XR scene setup.</span>
              </div>
            </div>
            <div class="apply-step-row">
              <span class="apply-step-num">03</span>
              <div>
                <strong style="display:block;font-size:0.86rem;color:#fff;">Vault Access &amp; Recruiter Dossier</strong>
                <span style="font-size:0.8rem;color:rgba(203,213,225,0.82);">Approved members are inducted with lab credentials and verified contribution tracking.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // CLUB SUBDOMAIN VIEWS (About Us, What We Do, Workshops & Competitions,
  // Associated Members, Login-Protected Lab Vault, Alumni)
  // ---------------------------------------------------------------------------
  function renderClubHero() {
    const { club, associated_members, inventory, permissions, events_media } = state.clubData;
    const bgImg = CLUB_IMAGES[club.slug] || "/static/images/hero-avartan.jpg";
    const invSummary = inventory.summary || {};
    return `
      <section class="hero">
        <img class="hero-bg-img" src="${bgImg}" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>${esc(club.subdomain)} · Est. ${esc(club.founded_year)} · ${esc(club.location)}</div>
            <h1>${esc(club.name)}</h1>
            <p>${esc(club.description)}</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" data-tab="inventory">
                ${club.requires_vault_login ? (inventory.locked ? "Lab Vault Login" : "Open Hardware Vault") : "XR Inventory & QR"}
              </button>
              <button type="button" class="btn btn-hero-ghost" data-tab="workshops">Workshops &amp; Flyers (${(events_media || []).length})</button>
            </div>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">${esc(club.short_name.toUpperCase())} LAB</div>
            <div class="hero-meta-row"><span>Members</span><strong>${(associated_members || []).length} Contributors</strong></div>
            <div class="hero-meta-row"><span>Serialized Assets</span><strong>${invSummary.total_serials || invSummary.total_units || 0} Units</strong></div>
            <div class="hero-meta-row"><span>Vault Access</span><strong>${inventory.locked ? "Login Required" : permissions.can_manage_inventory ? "Custodian / HOD" : "Authorized Member"}</strong></div>
          </div>
        </div>
      </section>
    `;
  }

  function renderClubCompactHero(tabTitle, subtitle) {
    const { club } = state.clubData;
    const bgImg = CLUB_IMAGES[club.slug] || "/static/images/hero-avartan.jpg";
    return `
      <section class="hero hero-compact">
        <img class="hero-bg-img" src="${bgImg}" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>${esc(club.subdomain)} · ${esc(club.short_name)}</div>
            <h1>${esc(club.short_name)} — <span class="hero-accent-word">${esc(tabTitle)}</span></h1>
            <p>${esc(subtitle)}</p>
          </div>
        </div>
      </section>
    `;
  }

  // Tab 1: ABOUT US
  function renderClubAboutView() {
    const { club, members, posts, inventory, events_media, gallery_photos, permissions } = state.clubData;
    const invSum = inventory.summary || {};
    const facultyLead = members.find((m) => m.club_role === "faculty_coordinator");

    return `
      ${renderClubHero()}
      <div class="container page-body page-transition">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Serialized Units</div>
            <div class="kpi-value">${invSum.total_serials || invSum.total_units || 0}</div>
            <div class="kpi-sub">${invSum.total_skus || 0} SKUs · ${invSum.sensor_units || 0} sensors · ${invSum.actuator_units || 0} actuators</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Workshops &amp; Competitions</div>
            <div class="kpi-value">${(events_media || []).length}</div>
            <div class="kpi-sub">Flyers, brochures &amp; competition wins</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Selected Active Roster</div>
            <div class="kpi-value">${members.length}</div>
            <div class="kpi-sub">Curated students &amp; faculty mentors</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Showcase Photos</div>
            <div class="kpi-value">${(gallery_photos || []).length}</div>
            <div class="kpi-sub">Lab spaces, hardware &amp; team moments</div>
          </div>
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">ABOUT US · EST. ${esc(club.founded_year)}</div>
            <h2 class="section-title">About ${esc(club.name)}</h2>
          </div>
          ${UI.socialLinksHtml(club)}
        </div>

        <div class="grid-2" style="margin-bottom:26px;">
          <div class="card reveal">
            <h3 style="margin:0 0 10px;font-size:1.12rem;">Our Mission &amp; Campus Heritage</h3>
            <p style="margin:0 0 14px;color:var(--ink-muted);line-height:1.7;">${esc(club.about_mission || club.description)}</p>
            <div class="chip-row" style="margin-bottom:14px;">
              ${club.focus_list.map((f) => `<span class="chip">${esc(f)}</span>`).join("")}
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--border);">
              <button type="button" class="btn btn-primary btn-sm" data-tab="whatwedo">See What We Do &rarr;</button>
              <button type="button" class="btn btn-secondary btn-sm" data-reel-launch="${esc(club.slug)}">&#9654; Watch ${esc(club.short_name)} Reel</button>
              <button type="button" class="btn btn-secondary btn-sm" data-tab="members">Meet Associated Members</button>
            </div>
          </div>

          <div class="card reveal" style="--delay:80ms">
            <h3 style="margin:0 0 12px;font-size:1.12rem;">Lab Information &amp; Governance</h3>
            <div class="feed-item">
              <div style="font-size:0.75rem;text-transform:uppercase;color:var(--ink-subtle);font-weight:700;">Campus Location</div>
              <strong>${esc(club.location)}</strong> · Srinivas Institute of Technology, Valachil, Mangaluru
            </div>
            <div class="feed-item">
              <div style="font-size:0.75rem;text-transform:uppercase;color:var(--ink-subtle);font-weight:700;">Head of Department &amp; Faculty Coordinator</div>
              <strong>${esc(facultyLead ? facultyLead.full_name : "Dr. Praveen Shenoy")}</strong> — Professor &amp; Head of Department
            </div>
            <div class="feed-item">
              <div style="font-size:0.75rem;text-transform:uppercase;color:var(--ink-subtle);font-weight:700;">Selective Induction Status</div>
              <div style="margin-top:4px;">${club.recruitment_open ? `<span class="badge badge-green">Selection Window Open</span>` : `<span class="badge badge-slate">Closed</span>`}</div>
              <div style="font-size:0.83rem;color:var(--ink-muted);margin-top:4px;">${esc(club.recruitment_note)}</div>
            </div>
          </div>
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">RECENT PROGRESS</div>
            <h2 class="section-title">${esc(club.short_name)} Milestones &amp; Highlights</h2>
          </div>
          ${permissions.is_club_member ? `<button type="button" class="btn btn-primary btn-sm" id="btn-publish-milestone">+ Publish Lab Milestone</button>` : ""}
        </div>

        <div class="grid-2" style="margin-bottom:24px;">
          ${
            posts.length
              ? posts
                  .map(
                    (p, idx) => `
                <div class="card reveal" style="--delay:${idx * 60}ms">
                  <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;">
                    <span class="chip">${esc(p.category)}</span>
                    ${p.metrics_badge ? `<span class="badge badge-green">${esc(p.metrics_badge)}</span>` : ""}
                  </div>
                  <h3 style="margin:4px 0 6px;font-size:1.05rem;">${esc(p.title)}</h3>
                  <p style="margin:0 0 10px;font-size:0.88rem;color:var(--ink-muted);">${esc(p.summary)}</p>
                  <div style="font-size:0.78rem;color:var(--ink-subtle);">Posted by ${esc(p.author_name || "Lab Lead")} · ${esc((p.created_at || "").slice(0, 10))}</div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">No milestones published yet.</div>`
          }
        </div>

        ${renderGallerySection(gallery_photos, club.slug, permissions.is_club_member)}
      </div>
    `;
  }

  // Tab 2: WHAT WE DO (Core Engineering Pillars + Club Workbench + Equipment Gallery)
  function renderClubWhatWeDoView() {
    const slug = state.context;
    const { club, permissions, club_specific, inventory } = state.clubData;
    const pillars = club.what_we_do_list || [];

    const pillarsHtml = `
      <div class="section-header">
        <div>
          <div class="section-kicker">WHAT WE DO · ENGINEERING CAPABILITIES</div>
          <h2 class="section-title">Core Domains &amp; Hands-On Engineering at ${esc(club.short_name)}</h2>
          <p class="section-desc">${esc(club.tagline)}</p>
        </div>
      </div>
      <div class="pillar-grid" style="margin-bottom:28px;">
        ${pillars
          .map(
            (pt, i) => `
          <div class="pillar-item reveal" style="--delay:${i * 55}ms">
            <div class="pillar-num">0${i + 1}</div>
            <div style="font-weight:600;font-size:0.9rem;color:var(--ink);">${esc(pt)}</div>
          </div>`
          )
          .join("")}
      </div>
    `;

    let workbenchHtml = "";
    if (slug === "saosc") {
      const fleet = club_specific.fleet || [];
      workbenchHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">OPEN-SOURCE FLEET &amp; FLIGHT STACKS</div>
            <h2 class="section-title">SAOSC Active Drone &amp; RC Aircraft Fleet</h2>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-tab="inventory">Open Sensor &amp; Actuator Vault &rarr;</button>
        </div>
        <div class="grid-3" style="margin-bottom:24px;">
          ${fleet
            .map(
              (f, idx) => `
            <div class="card card-hover reveal" style="--delay:${idx * 60}ms">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="asset-tag-pill">${esc(f.callsign)}</span>
                ${UI.statusBadge(f.status)}
              </div>
              <h3 style="margin:6px 0 4px;font-size:1.06rem;">${esc(f.aircraft_name)}</h3>
              <div class="chip-row" style="margin-bottom:10px;">
                <span class="chip">${esc(f.platform_type)}</span>
                <span class="chip">${esc(f.flight_stack)}</span>
                <span class="chip">LiPo Cycles: ${f.battery_cycles}</span>
              </div>
              <p style="margin:0 0 8px;font-size:0.85rem;color:var(--ink-muted);">${esc(f.last_flight_note)}</p>
              <div style="font-size:0.78rem;color:var(--ink-subtle);border-top:1px solid var(--border);padding-top:8px;">
                Target Event: <strong>${esc(f.competition_target || "Internal Training")}</strong>
              </div>
            </div>`
            )
            .join("")}
        </div>
        ${
          permissions.is_club_member
            ? `<div class="card" style="max-width:760px;margin-bottom:24px;">
                <h3 style="margin:0 0 10px;">Log Aircraft / Flight-Test Update</h3>
                <form id="saosc-fleet-form" class="form-grid">
                  <div class="form-field"><label>Callsign *</label><input class="input mono" name="callsign" required placeholder="SAOSC-UAV-04" /></div>
                  <div class="form-field"><label>Aircraft Name *</label><input class="input" name="aircraft_name" required placeholder="e.g., Pushpak-VTOL Prototype" /></div>
                  <div class="form-field"><label>Platform Type *</label><input class="input" name="platform_type" required placeholder="Quadcopter / Fixed-Wing / VTOL" /></div>
                  <div class="form-field"><label>Open-Source Flight Stack *</label><input class="input" name="flight_stack" required placeholder="ArduPilot / PX4 / Betaflight" /></div>
                  <div class="form-field"><label>Status</label><select class="select" name="status"><option>Flight Ready</option><option>In Maintenance</option><option>Bench Testing</option></select></div>
                  <div class="form-field"><label>LiPo Cycles</label><input class="input" type="number" name="battery_cycles" value="0" min="0" /></div>
                  <div class="form-field full"><label>Competition / Training Target</label><input class="input" name="competition_target" placeholder="e.g., SAE Aero Design / Inter-College Drone Race" /></div>
                  <div class="form-field full"><label>Latest Flight / Maintenance Note</label><textarea class="textarea" name="last_flight_note" placeholder="Flight duration, PID observations, airframe checks..."></textarea></div>
                  <div class="form-field full" style="flex-direction:row;justify-content:flex-end;"><button type="submit" class="btn btn-primary">Save Fleet Record</button></div>
                </form>
              </div>`
            : ""
        }
        ${renderWindTunnelSection()}
      `;
    } else if (slug === "lakshya") {
      const missions = club_specific.missions || [];
      const clearances = club_specific.safety_clearances || [];
      const printJobs = club_specific.print_jobs || [];
      workbenchHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">SPACE &amp; PROPULSION PROGRAMS</div>
            <h2 class="section-title">CubeSat, CanSat &amp; 3D-Printed Sounding Rocket Missions</h2>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-tab="inventory">Open Lakshya Hardware Vault &rarr;</button>
        </div>
        <div class="grid-3" style="margin-bottom:26px;">
          ${missions
            .map(
              (m, idx) => `
            <div class="card card-hover reveal" style="--delay:${idx * 60}ms">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="asset-tag-pill">${esc(m.code)}</span>
                ${UI.statusBadge(m.safety_status)}
              </div>
              <h3 style="margin:6px 0 4px;font-size:1.05rem;">${esc(m.mission_name)}</h3>
              <div class="chip-row"><span class="chip">${esc(m.vehicle_type)}</span><span class="chip">${esc(m.target_metric)}</span></div>
              <div style="margin-top:10px;display:flex;justify-content:space-between;font-size:0.78rem;font-weight:700;">
                <span>${esc(m.stage)}</span><span>${m.progress_pct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${m.progress_pct}%"></div></div>
              <p style="margin:8px 0 0;font-size:0.84rem;color:var(--ink-muted);">${esc(m.latest_test_log)}</p>
            </div>`
            )
            .join("")}
        </div>
        <div class="grid-2" style="margin-bottom:24px;">
          <div class="card">
            <h3 style="margin:0 0 8px;">Propellant &amp; Static-Fire Faculty Safety Gate</h3>
            <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">All solid/liquid propellant handling and static-fire trials require verified Faculty Coordinator or HOD digital sign-off.</p>
            ${clearances
              .map(
                (sc) => `
              <div class="feed-item">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
                  <strong>${esc(sc.activity_title)}</strong>
                  ${UI.statusBadge(sc.status)}
                </div>
                <div style="font-size:0.8rem;color:var(--ink-subtle);">${esc(sc.mission_code)} · ${esc(sc.propellant_class)} · By ${esc(sc.submitted_by_name)}</div>
                <p style="margin:5px 0 6px;font-size:0.83rem;color:var(--ink-muted);">${esc(sc.checklist_summary)}</p>
                ${
                  permissions.can_approve_safety && sc.status === "pending"
                    ? `<div class="toolbar-group">
                        <button type="button" class="btn btn-success btn-xs" data-review-safety="${sc.id}" data-decision="approved">Sign Off &amp; Clear</button>
                        <button type="button" class="btn btn-danger btn-xs" data-review-safety="${sc.id}" data-decision="flagged">Flag Revision</button>
                      </div>`
                    : sc.approved_by_name
                    ? `<small style="color:var(--emerald);font-weight:600;">Signed off by ${esc(sc.approved_by_name)} ${sc.decision_note ? `— ${esc(sc.decision_note)}` : ""}</small>`
                    : ""
                }
              </div>`
              )
              .join("")}
            ${
              permissions.is_club_member
                ? `<form id="lakshya-safety-form" class="form-grid" style="margin-top:14px;">
                    <div class="form-field"><label>Mission Code *</label><input class="input mono" name="mission_code" required value="LAK-SR2" /></div>
                    <div class="form-field"><label>Propellant / Test Class *</label><input class="input" name="propellant_class" required placeholder="e.g., Solid KNSB 80g / Cold-Flow" /></div>
                    <div class="form-field full"><label>Test Activity Title *</label><input class="input" name="activity_title" required placeholder="e.g., Static-Fire Test #06" /></div>
                    <div class="form-field full"><label>Safety Checklist Verified *</label><textarea class="textarea" name="checklist_summary" required placeholder="Perimeter clearance, PPE, remote interlock, fire extinguisher..."></textarea></div>
                    <div class="form-field full" style="flex-direction:row;justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-sm">Submit for Faculty Sign-Off</button></div>
                  </form>`
                : ""
            }
          </div>

          <div class="card">
            <h3 style="margin:0 0 8px;">3D-Printed Sounding Rocket &amp; CubeSat Print Queue</h3>
            <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">Track additive manufacturing builds and CF-PETG filament usage across Lakshya missions.</p>
            <div class="table-wrap" style="margin-bottom:14px;">
              <table>
                <thead><tr><th>Part / Mission</th><th>Material</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  ${printJobs
                    .map(
                      (j) => `
                    <tr>
                      <td><strong>${esc(j.part_name)}</strong><br/><small class="mono">${esc(j.mission_code)} · ${esc(j.requester_name)}</small></td>
                      <td>${esc(j.material)} (${j.estimated_grams}g)</td>
                      <td>${UI.statusBadge(j.status)}</td>
                      <td>
                        ${
                          permissions.can_manage_inventory && j.status !== "Completed"
                            ? `<button type="button" class="btn btn-secondary btn-xs" data-advance-print="${j.id}" data-next="${j.status === "Queued" ? "Printing" : "Completed"}">${j.status === "Queued" ? "Start Print" : "Mark Done"}</button>`
                            : "—"
                        }
                      </td>
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
            ${
              permissions.is_club_member
                ? `<form id="lakshya-print-form" class="form-grid">
                    <div class="form-field"><label>STL / Part Name *</label><input class="input" name="part_name" required placeholder="e.g., Fin Can Adapter v3" /></div>
                    <div class="form-field"><label>Mission Code *</label><input class="input mono" name="mission_code" required value="LAK-SR2" /></div>
                    <div class="form-field"><label>Filament Material *</label><select class="select" name="material"><option>CF-PETG</option><option>PETG</option><option>PLA+</option><option>ABS-CF</option></select></div>
                    <div class="form-field"><label>Est. Grams *</label><input class="input" type="number" name="estimated_grams" required value="95" min="5" /></div>
                    <div class="form-field full" style="flex-direction:row;justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-sm">Add to Print Queue</button></div>
                  </form>`
                : ""
            }
          </div>
        </div>
      `;
    } else {
      const bookings = club_specific.xr_bookings || [];
      const assets = club_specific.xr_assets || [];
      const xrRigs = (inventory.items || []).filter((i) => i.item_type === "xr_rig" || i.club_slug === "parallax");
      workbenchHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">INTERACTIVE WEBGL PBR · GUIDED 3D CAD STUDIO</div>
            <h2 class="section-title">Aero Parallax 3D Aerospace Studio</h2>
            <p class="section-desc">Drag to orbit 360°, launch a Guided Cinematic Tour with engineering captions, slide Exploded-View to separate internal components, or switch Photoreal PBR, Wireframe, and Luminescence modes.</p>
          </div>
        </div>
        <div class="viewer-card" style="margin-bottom:24px;">
          <div class="viewer-toolbar">
            <div class="toolbar-group">
              <button type="button" class="sub-pill ${state.viewerModel === "turbofan" ? "active" : ""}" data-3d-model="turbofan">Turbofan Cutaway</button>
              <button type="button" class="sub-pill ${state.viewerModel === "airfoil" ? "active" : ""}" data-3d-model="airfoil">NACA 2412 Wing</button>
              <button type="button" class="sub-pill ${state.viewerModel === "cubesat" ? "active" : ""}" data-3d-model="cubesat">1U CubeSat (× Lakshya)</button>
              <button type="button" class="sub-pill viewer-tour-btn" id="btn-3d-tour">&#9654; Guided Tour</button>
            </div>
            <div class="toolbar-group">
              <button type="button" class="sub-pill ${state.viewerRenderMode === "shaded" ? "active" : ""}" data-3d-mode="shaded">Photoreal PBR</button>
              <button type="button" class="sub-pill ${state.viewerRenderMode === "wireframe" ? "active" : ""}" data-3d-mode="wireframe">Wireframe</button>
              <button type="button" class="sub-pill ${state.viewerRenderMode === "luminescence" ? "active" : ""}" data-3d-mode="luminescence">Luminescence</button>
              <button type="button" class="sub-pill active" id="btn-3d-flow">Airflow</button>
              <button type="button" class="sub-pill" id="btn-3d-zoom-in">+</button>
              <button type="button" class="sub-pill" id="btn-3d-zoom-out">−</button>
            </div>
          </div>
          <div class="viewer-canvas-wrap">
            <canvas id="parallax-3d-canvas"></canvas>
            <div class="viewer-engine-badge mono" id="viewer-engine-badge">WEBGL PBR · THREE.JS</div>
            <div class="viewer-tour-overlay hidden" id="viewer-tour-overlay" role="region" aria-label="Guided Camera Tour Caption">
              <div class="viewer-tour-meta">
                <div class="viewer-tour-head">
                  <span class="viewer-tour-code" id="tour-shot-code">SHOT 01</span>
                  <span class="viewer-tour-step" id="tour-shot-step">01 / 04</span>
                </div>
                <h4 class="viewer-tour-title" id="tour-shot-title">Guided Engineering Tour</h4>
                <p class="viewer-tour-caption" id="tour-shot-caption"></p>
              </div>
              <div class="viewer-tour-controls">
                <button type="button" class="sub-pill" id="btn-tour-prev">&larr; Prev</button>
                <button type="button" class="sub-pill active" id="btn-tour-next">Next Shot &rarr;</button>
                <button type="button" class="sub-pill" id="btn-tour-stop">Exit</button>
              </div>
            </div>
          </div>
          <div class="viewer-inspector-bar">
            <div class="viewer-explode-row">
              <div class="viewer-explode-slider-wrap">
                <span class="mono" style="font-size:0.72rem;color:#7dd3fc;font-weight:700;white-space:nowrap;">EXPLODED VIEW</span>
                <input class="sim-range" type="range" id="viewer-explode-slider" min="0" max="100" step="1" value="${Math.round(state.viewerExplode * 100)}" />
                <strong class="mono" id="viewer-explode-val" style="font-size:0.78rem;color:#fde68a;min-width:38px;">${Math.round(state.viewerExplode * 100)}%</strong>
              </div>
              <button type="button" class="sub-pill" id="btn-3d-explode-toggle">${state.viewerExplode > 0.5 ? "Reassemble" : "Explode Parts"}</button>
            </div>
            <div class="viewer-subsystem-pills" id="viewer-subsystem-pills"></div>
            <div class="subsystem-spec-readout" id="viewer-subsystem-spec">
              <span><strong>All Subsystems Active</strong> — Click any component pill above to isolate &amp; inspect specs.</span>
              <span class="mono" style="font-size:0.72rem;color:#7dd3fc;">INTERACTIVE 3D STUDIO</span>
            </div>
          </div>
        </div>
        <div class="grid-2" style="margin-bottom:24px;">
          <div class="card">
            <h3 style="margin:0 0 8px;">XR Headset &amp; GPU Workstation Time-Slot Booking</h3>
            <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">Selected Aero Parallax members reserve Meta Quest 3 headsets and GPU workstations by time slot.</p>
            <div class="table-wrap" style="margin-bottom:14px;">
              <table>
                <thead><tr><th>XR Rig</th><th>Date &amp; Slot</th><th>Booked By</th><th>Purpose</th></tr></thead>
                <tbody>
                  ${
                    bookings.length
                      ? bookings
                          .map(
                            (b) => `
                        <tr>
                          <td><strong>${esc(b.rig_name)}</strong><br/><span class="mono" style="font-size:0.75rem;">${esc(b.asset_tag)}</span></td>
                          <td class="mono" style="font-size:0.8rem;">${esc(b.booking_date)}<br/>${esc(b.time_slot)}</td>
                          <td>${esc(b.student_name)}<br/><small class="mono">${esc(b.usn)}</small></td>
                          <td style="font-size:0.82rem;">${esc(b.project_purpose)}</td>
                        </tr>`
                          )
                          .join("")
                      : `<tr><td colspan="4" class="empty-state">No upcoming lab bookings yet.</td></tr>`
                  }
                </tbody>
              </table>
            </div>
            ${
              permissions.is_club_member
                ? `<form id="parallax-booking-form" class="form-grid">
                    <div class="form-field">
                      <label>Select XR Rig *</label>
                      <select class="select" name="asset_tag" required>
                        ${xrRigs.map((r) => `<option value="${esc(r.asset_tag)}">${esc(r.asset_tag)} — ${esc(r.name)}</option>`).join("")}
                      </select>
                    </div>
                    <div class="form-field"><label>Lab Date *</label><input class="input" type="date" name="booking_date" value="${UI.defaultDueDate(1)}" required /></div>
                    <div class="form-field"><label>Time Slot *</label><select class="select" name="time_slot" required><option>09:00 - 11:00</option><option>11:00 - 13:00</option><option>14:00 - 16:00</option><option>16:00 - 18:00</option></select></div>
                    <div class="form-field"><label>Project / Course Demo *</label><input class="input" name="project_purpose" required placeholder="e.g., Cockpit VR Hand-Tracking Test" /></div>
                    <div class="form-field full" style="flex-direction:row;justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-sm">Reserve XR Slot</button></div>
                  </form>`
                : `<div class="callout callout-info">Sign in as a selected Aero Parallax member, Faculty, or HOD to book XR lab time slots.</div>`
            }
          </div>
          <div class="card">
            <h3 style="margin:0 0 8px;">3D Aerospace Asset &amp; Teaching Module Library</h3>
            ${assets
              .map(
                (a) => `
              <div class="feed-item">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                  <strong>${esc(a.title)}</strong>
                  <span class="badge badge-blue">${esc(a.engine)}</span>
                </div>
                <p style="margin:0 0 8px;font-size:0.84rem;color:var(--ink-muted);">${esc(a.summary)}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="chip">${esc(a.course_tag)}</span>
                  <button type="button" class="btn btn-secondary btn-xs" data-load-3d="${esc(a.model_key)}">Load in 3D Studio</button>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      `;
    }

    return `
      ${renderClubCompactHero("Engineering Capabilities & Workbench", "Core domains, hands-on workflows, and laboratory benches.")}
      <div class="container page-body page-transition">
        ${pillarsHtml}
        ${workbenchHtml}
      </div>
    `;
  }

  // Tab 3: WORKSHOPS & COMPETITIONS (with Flyers & Brochures Showcase + Upload!)
  function renderClubWorkshopsView() {
    const { club, events_media, alumni, permissions } = state.clubData;
    const filters = ["All", "Workshop", "Competition", "Flyer", "Brochure"];
    const filtered = (events_media || []).filter((e) => state.eventFilter === "All" || e.event_type === state.eventFilter);
    const upcomingSessions = (alumni && alumni.upcoming_sessions) || [];
    const upCount = upcomingSessions.length;
    const nextSession = upCount ? upcomingSessions[0] : null;

    return `
      ${renderClubCompactHero("Workshops, Flyers & Competitions", "Official event brochures, competition records, and upcoming alumni sessions.")}
      <div class="container page-body page-transition">
        <div class="section-header">
          <div>
            <div class="section-kicker">FLYERS, BROCHURES &amp; ACHIEVEMENTS</div>
            <h2 class="section-title">${esc(club.short_name)} Workshops, Competitions &amp; Brochures</h2>
            <p class="section-desc">Official event flyers, downloadable brochures, student technical workshops, and inter-college competition results. Select any poster to inspect or print.</p>
          </div>
          ${permissions.is_club_member ? `<button type="button" class="btn btn-primary btn-sm" id="btn-add-event-media">+ Upload Flyer / Brochure / Event</button>` : ""}
        </div>

        <div class="toolbar-group" style="margin-bottom:18px;">
          ${filters
            .map(
              (f) => `
            <button type="button" class="btn btn-xs ${state.eventFilter === f ? "btn-primary" : "btn-secondary"}" data-event-filter="${esc(f)}">
              ${esc(f)}
            </button>`
            )
            .join("")}
        </div>

        <div class="flyer-grid" style="margin-bottom:32px;">
          ${
            filtered.length
              ? filtered.map((ev, idx) => renderFlyerCard(ev, idx)).join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No flyers or events logged under this filter yet.</div>`
          }
        </div>

        <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;padding:16px 20px;">
          <div>
            <div class="section-kicker" style="margin-bottom:4px;">ALUMNI-LED WORKSHOPS &amp; TALKS</div>
            <strong>${upCount ? `${upCount} Upcoming Alumni-Led Session(s) Open for Registration` : "No Upcoming Alumni Sessions Scheduled Yet"}</strong>
            ${nextSession ? `<div style="font-size:0.82rem;color:var(--ink-muted);margin-top:3px;">Next: ${esc(nextSession.title)} · ${esc(nextSession.proposed_date)} (${esc(nextSession.delivery_mode)})</div>` : ""}
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-tab="alumni">${upCount ? "Register Seat in Alumni Tab" : "Open Alumni Tab"} &rarr;</button>
        </div>
      </div>
    `;
  }

  // Tab 4: ASSOCIATED MEMBERS (Recruiter Portfolio Ecosystem + Instagram/LinkedIn!)
  function renderClubMembersView() {
    const { club, associated_members, permissions } = state.clubData;
    const q = state.memberSearch.trim().toLowerCase();
    const list = (associated_members || []).filter((m) => {
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        (m.usn || "").toLowerCase().includes(q) ||
        (m.recruiter_headline || "").toLowerCase().includes(q) ||
        (m.skills_list || []).some((s) => s.toLowerCase().includes(q))
      );
    });

    return `
      ${renderClubCompactHero("Associated Members & Portfolios", "Verified student engineers, custodians, and alumni contributors.")}
      <div class="container page-body page-transition">
        <div class="section-header">
          <div>
            <div class="section-kicker">VERIFIED STUDENT PORTFOLIOS</div>
            <h2 class="section-title">Associated Members &amp; Alumni of ${esc(club.short_name)}</h2>
            <p class="section-desc">Highlighting every student engineer, custodian, faculty mentor, and alumnus who contributed to ${esc(club.short_name)}—with LinkedIn, Instagram, and shareable HOD-verified recruiter portfolios.</p>
          </div>
          <div class="toolbar-group">
            ${permissions.can_manage_inventory ? `<button type="button" class="btn btn-primary btn-sm" id="btn-add-contrib">+ Log Verified Contribution</button>` : ""}
            ${state.bootstrap.user ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-edit-profile-inline">Edit My Profile &amp; Links</button>` : ""}
            <button type="button" class="btn btn-secondary btn-sm" data-switch-hub-apply="1">Apply for Selection</button>
          </div>
        </div>

        <div class="toolbar">
          <input class="input input-inline" id="member-search-input" value="${esc(state.memberSearch)}" placeholder="Filter by name, USN, or skill (e.g., Pixhawk, OpenRocket, Unity)…" />
          <span class="chip">${list.length} Verified Associate(s)</span>
        </div>

        <div class="member-grid">
          ${list.length ? list.map((m, idx) => renderMemberCard(m, idx)).join("") : `<div class="card empty-state" style="grid-column:1/-1;">No matching associated members found.</div>`}
        </div>
      </div>
    `;
  }

  // Tab 5: DEDICATED LOGIN-PROTECTED HARDWARE VAULT (SAOSC & SRINIVAS LAKSHYA) + SERIAL REGISTRY!
  function renderVaultLoginGate() {
    const { club, inventory } = state.clubData;
    const sum = inventory.summary || {};
    const authorizedDemos = (state.bootstrap.demo_accounts || []).filter((acc) => {
      if (acc.global_role === "hod" || acc.global_role === "faculty") return true;
      return (acc.club_roles || "").includes(`${club.slug}:`);
    });

    return `
      ${renderClubCompactHero("Protected Hardware & Sensor Vault", "Sign in to inspect unit serial numbers, calibration logs, and requisitions.")}
      <div class="container page-body page-transition">
        <div class="vault-login-shell animate-in">
          <div class="vault-login-info">
            <div>
              <span class="charter-badge" style="margin-bottom:12px;">Authorized Member Access Only</span>
              <h2 style="margin:0 0 8px;color:#fff;font-size:1.55rem;">${esc(club.short_name)} Hardware &amp; Sensor Vault</h2>
              <p style="margin:0;color:rgba(226,232,240,0.88);font-size:0.9rem;line-height:1.6;">
                To maintain laboratory accountability, complete sensor &amp; actuator totals, individual serial numbers, calibration logs, and QR issue/return records are restricted to authenticated <strong>${esc(club.short_name)} Members, Lab Custodians, and the Head of Department</strong>.
              </p>
            </div>
            <div class="vault-stat-grid">
              <div class="vault-stat-box"><strong>${sum.total_units || 0}</strong><span>Total Tracked Units</span></div>
              <div class="vault-stat-box"><strong>${sum.total_serials || 0}</strong><span>Logged Serial Numbers</span></div>
              <div class="vault-stat-box"><strong>${sum.sensor_units || 0}</strong><span>Sensors &amp; Avionics</span></div>
              <div class="vault-stat-box"><strong>${sum.actuator_units || 0}</strong><span>Actuators &amp; Servos</span></div>
            </div>
            <div style="font-size:0.78rem;color:#cbd5e1;">
              Not a selected member yet? Apply during the open selection window via the Department Hub.
            </div>
          </div>

          <div class="vault-login-form-pane">
            <h3 style="margin:0 0 4px;font-size:1.2rem;">Sign In to Unlock ${esc(club.short_name)} Vault</h3>
            <p style="margin:0 0 16px;font-size:0.84rem;color:var(--ink-muted);">Enter your SIT Enrollment Number (USN), Alumni Code, or Email and password.</p>
            <form id="vault-login-form" class="form-grid">
              <div class="form-field full">
                <label>Enrollment Number (USN), Alumni Code, or Email *</label>
                <input class="input mono" name="identifier" required placeholder="${club.slug === "saosc" ? "4SN23AE014, AVT-ALM-2021-002, or email" : "4SN23AE008, AVT-ALM-2019-001, or email"}" />
              </div>
              <div class="form-field full">
                <label>Password *</label>
                <input class="input" type="password" name="password" required placeholder="••••••••" />
              </div>
              <div class="form-field full">
                <button type="submit" class="btn btn-primary" style="width:100%;">Unlock Serialized Hardware Vault &rarr;</button>
              </div>
            </form>

            ${
              authorizedDemos.length
                ? `<details class="minimal-trial-details">
                    <summary>
                      <span>Authorized Preview Accounts (Enrollment No. / Alumni Code · pw: <code class="mono">avartan2026</code>)</span>
                      <span class="mono">+</span>
                    </summary>
                    <div class="minimal-trial-list">
                      ${authorizedDemos
                        .slice(0, 4)
                        .map(
                          (acc) => `
                        <button type="button" class="minimal-trial-row" data-vault-demo="${esc(acc.email)}">
                          <div><strong>${esc(acc.full_name)}</strong><small>${acc.usn ? `<span class="mono">${esc(acc.usn)}</span> · ` : ""}${esc(acc.company_or_title)}</small></div>
                          ${UI.roleBadge(acc.global_role)}
                        </button>`
                        )
                        .join("")}
                    </div>
                  </details>`
                : ""
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderInventoryView() {
    const { club, inventory, permissions } = state.clubData;
    if (inventory.locked) {
      return renderVaultLoginGate();
    }

    const canManage = permissions.can_manage_inventory;
    const sum = inventory.summary || {};

    const filteredItems = inventory.items.filter((item) => {
      const matchCat = state.invCategory === "all" || item.category === state.invCategory;
      const q = state.invSearch.trim().toLowerCase();
      const matchQ =
        !q ||
        item.asset_tag.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        (item.manufacturer || "").toLowerCase().includes(q) ||
        (item.model_number || "").toLowerCase().includes(q) ||
        item.bin_location.toLowerCase().includes(q) ||
        (item.specs || "").toLowerCase().includes(q) ||
        (item.donor_name || "").toLowerCase().includes(q) ||
        (item.donor_reg_no || "").toLowerCase().includes(q) ||
        (item.serial_units || []).some((s) => s.serial_number.toLowerCase().includes(q));
      return matchCat && matchQ;
    });

    let tabBody = "";
    if (state.invSubtab === "catalog") {
      tabBody = `
        <div class="toolbar">
          <div class="toolbar-group">
            <input class="input input-inline" id="inv-search-input" value="${esc(state.invSearch)}" placeholder="Search sensor, actuator, model, or serial #…" />
            <select class="select" style="width:auto;" id="inv-cat-select">
              <option value="all">All Categories</option>
              ${inventory.categories
                .map((cat) => `<option value="${esc(cat)}" ${state.invCategory === cat ? "selected" : ""}>${esc(cat)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="toolbar-group">
            ${permissions.is_club_member ? `<button type="button" class="btn btn-secondary btn-sm" data-request-club-component="${esc(club.slug)}">+ Request Component from Alumni</button>` : ""}
            <button type="button" class="btn btn-secondary btn-sm" id="btn-print-all-qr">Print QR Sticker Sheet</button>
            ${canManage ? `<button type="button" class="btn btn-primary btn-sm" id="btn-add-item">+ Register Hardware &amp; Serials</button>` : ""}
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Hardware, Make &amp; Tag</th>
                <th>Total / Available</th>
                <th>Individual Serial Numbers</th>
                <th>Status &amp; Bin</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredItems.length
                  ? filteredItems
                      .map((i) => {
                        const pct = i.total_qty > 0 ? Math.round((i.available_qty / i.total_qty) * 100) : 0;
                        const barColor = pct === 0 ? "var(--crimson)" : pct < 50 ? "var(--amber)" : "var(--emerald)";
                        const serials = i.serial_units || [];
                        const previewSerials = serials.slice(0, 6);
                        const moreCount = Math.max(0, serials.length - previewSerials.length);
                        return `
                    <tr>
                      <td>
                        <div style="display:flex;gap:10px;align-items:flex-start;">
                          ${i.image_url ? `<img class="hw-thumb" src="${esc(i.image_url)}" alt="${esc(i.name)}" />` : ""}
                          <div>
                            <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
                              <span class="asset-tag-pill">${esc(i.asset_tag)}</span>
                              <span class="chip">${esc(i.category)}</span>
                            </div>
                            <strong style="display:block;margin-top:4px;">${esc(i.name)}</strong>
                            <div style="font-size:0.75rem;color:var(--ink-subtle);">${esc(i.manufacturer || "Standard")}${i.model_number ? ` · <span class="mono">${esc(i.model_number)}</span>` : ""}</div>
                            <small style="color:var(--ink-muted)">${esc(i.specs)}</small>
                            ${
                              i.donor_name
                                ? `<div><span class="donor-chip">★ Contributed by ${esc(i.donor_name)}${i.donor_batch ? ` (Batch ${esc(i.donor_batch)})` : ""}${i.hod_receipt_code ? ` · ${esc(i.hod_receipt_code)}` : ""}</span></div>`
                                : ""
                            }
                          </div>
                        </div>
                      </td>
                      <td style="white-space:nowrap;">
                        <div style="font-size:0.88rem;">Total: <strong>${i.total_qty}</strong> ${esc(i.unit)}</div>
                        <div style="font-size:0.76rem;color:var(--emerald);font-weight:700;">Avail: ${i.available_qty} · Out: ${i.issued_qty || 0}</div>
                        <div class="stock-meter"><div class="stock-meter-fill" style="width:${pct}%;background:${barColor}"></div></div>
                      </td>
                      <td style="max-width:260px;">
                        <div class="serial-grid">
                          ${previewSerials
                            .map((s) => {
                              const cls =
                                s.unit_status === "Available"
                                  ? "available"
                                  : s.unit_status === "Issued" || s.unit_status === "Consumed"
                                  ? "issued"
                                  : "damaged";
                              return `<span class="serial-chip ${cls}" title="${esc(s.unit_status)}${s.assigned_to_usn ? ` — ${s.assigned_to_usn}` : ""}">${esc(s.serial_number)}</span>`;
                            })
                            .join("")}
                          ${moreCount > 0 ? `<button type="button" class="serial-chip" data-open-qr="${esc(i.asset_tag)}" style="cursor:pointer;">+${moreCount} more…</button>` : ""}
                        </div>
                      </td>
                      <td>
                        <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start;">
                          ${UI.statusBadge(i.condition_status)}
                          <span style="font-size:0.76rem;color:var(--ink-muted);">${esc(i.bin_location)}</span>
                          ${i.requires_faculty_signoff ? `<span class="badge badge-red">Faculty Sign-Off</span>` : ""}
                        </div>
                      </td>
                      <td>
                        <div class="toolbar-group">
                          <button type="button" class="btn btn-secondary btn-xs" data-open-qr="${esc(i.asset_tag)}">Serials &amp; QR</button>
                          ${
                            i.available_qty > 0 && (permissions.is_club_member || i.allow_non_member_borrow || canManage)
                              ? `<button type="button" class="btn btn-secondary btn-xs" data-apply-borrow-club="${i.id}">Apply to Borrow</button>`
                              : ""
                          }
                          ${
                            canManage && i.available_qty > 0
                              ? `<button type="button" class="btn btn-primary btn-xs" data-quick-issue="${i.id}">
                                  ${i.item_type === "consumable" || i.item_type === "controlled" ? "Deduct" : "Issue"}
                                </button>`
                              : ""
                          }
                        </div>
                      </td>
                    </tr>`;
                      })
                      .join("")
                  : `<tr><td colspan="5" class="empty-state">No matching components or serial numbers found.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    } else if (state.invSubtab === "requests") {
      const reqs = inventory.borrow_requests || [];
      tabBody = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Requisition</th>
                <th>Applicant (USN)</th>
                <th>Component &amp; Qty</th>
                <th>Schedule &amp; Purpose</th>
                <th>Status</th>
                <th>Action / Notes</th>
              </tr>
            </thead>
            <tbody>
              ${
                reqs.length
                  ? reqs
                      .map(
                        (r) => `
                    <tr>
                      <td class="mono" style="font-weight:700;">${esc(r.requisition_code)}</td>
                      <td>
                        <strong>${esc(r.requester_name)}</strong><br/>
                        <span class="mono" style="font-size:0.76rem;">${esc(r.requester_usn)}</span>
                        ${r.borrower_has_overdue ? `<div style="margin-top:3px;"><span class="badge badge-red">Overdue Loan</span></div>` : ""}
                      </td>
                      <td>
                        <span class="asset-tag-pill">${esc(r.asset_tag)}</span><br/>
                        <small><strong>${esc(r.item_name)}</strong> (×${r.quantity_requested} ${esc(r.unit)})</small>
                        ${r.preferred_serial ? `<div class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">Pref: ${esc(r.preferred_serial)}</div>` : ""}
                      </td>
                      <td style="font-size:0.82rem;">
                        <div class="mono" style="font-size:0.75rem;color:var(--ink-subtle);">${esc(r.needed_from)} &rarr; ${esc(r.expected_return_date)}</div>
                        <div style="margin-top:2px;">${esc(r.project_purpose)}</div>
                      </td>
                      <td>
                        ${UI.statusBadge(r.status)}
                        ${r.issued_serial ? `<div class="mono" style="font-size:0.72rem;color:var(--emerald);margin-top:3px;">S/N: ${esc(r.issued_serial)}</div>` : ""}
                      </td>
                      <td>
                        ${
                          canManage && r.status === "pending"
                            ? `<div class="toolbar-group">
                                <button type="button" class="btn btn-success btn-xs" data-review-borrow="${r.id}" data-borrow-decision="approve_and_issue">Approve &amp; Issue</button>
                                <button type="button" class="btn btn-danger btn-xs" data-review-borrow="${r.id}" data-borrow-decision="reject">Decline</button>
                              </div>`
                            : `<span style="font-size:0.78rem;color:var(--ink-subtle);">${esc(r.review_note || (r.status === "pending" ? "Pending custodian review" : "Processed"))}</span>`
                        }
                      </td>
                    </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="6" class="empty-state">No borrow applications recorded for ${esc(club.short_name)} yet. Use "Apply to Borrow" on any available item in the catalog.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    } else if (state.invSubtab === "loans") {
      const loans = inventory.active_loans;
      tabBody = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Component &amp; Serial #</th><th>Borrower &amp; USN</th><th>Qty</th><th>Purpose</th><th>Issued / Due</th><th>Custodian Action</th></tr>
            </thead>
            <tbody>
              ${
                loans.length
                  ? loans
                      .map(
                        (tx) => `
                    <tr>
                      <td>
                        <span class="asset-tag-pill">${esc(tx.asset_tag)}</span><br/>
                        <small><strong>${esc(tx.item_name)}</strong></small>
                        ${tx.serial_number ? `<div class="mono" style="font-size:0.72rem;color:var(--accent-dark);margin-top:2px;">S/N: ${esc(tx.serial_number)}</div>` : ""}
                      </td>
                      <td>
                        <strong>${esc(tx.borrower_name)}</strong><br/>
                        <span class="mono" style="font-size:0.76rem;">${esc(tx.borrower_usn)}</span>
                        ${tx.is_club_member ? `<span class="badge badge-green" style="margin-left:4px;">Club Member</span>` : `<span class="badge badge-amber" style="margin-left:4px;">Dept. Student</span>`}
                      </td>
                      <td>${tx.quantity} ${esc(tx.unit)}</td>
                      <td>${esc(tx.purpose)}</td>
                      <td>
                        <span class="mono" style="font-size:0.78rem;">Due: ${esc(tx.due_date || "N/A")}</span><br/>
                        ${tx.is_overdue ? `<span class="badge badge-red">OVERDUE ${tx.days_overdue}d</span>` : `<span class="badge badge-blue">Active</span>`}
                      </td>
                      <td>
                        ${canManage ? `<button type="button" class="btn btn-success btn-xs" data-return-loan="${tx.id}">Process Return</button>` : `<span style="font-size:0.78rem;color:var(--ink-subtle);">Custodian only</span>`}
                      </td>
                    </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="6" class="empty-state">All laboratory hardware is currently accounted for in storage.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      `;
    } else {
      const allTx = inventory.transactions;
      tabBody = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Asset &amp; Serial #</th><th>Type</th><th>Borrower (USN)</th><th>Purpose</th><th>Issued By</th><th>Status / Condition</th></tr>
            </thead>
            <tbody>
              ${allTx
                .map(
                  (tx) => `
                <tr>
                  <td>
                    <span class="asset-tag-pill">${esc(tx.asset_tag)}</span><br/>
                    <small>${esc(tx.item_name)}</small>
                    ${tx.serial_number ? `<div class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">S/N: ${esc(tx.serial_number)}</div>` : ""}
                  </td>
                  <td><span class="chip">${esc(tx.tx_type)}</span></td>
                  <td>${esc(tx.borrower_name)} (<span class="mono">${esc(tx.borrower_usn)}</span>)</td>
                  <td>${esc(tx.purpose)}</td>
                  <td>${esc(tx.issued_by_name)}<br/><small>${esc((tx.issued_at || "").slice(0, 10))}</small></td>
                  <td>
                    ${UI.statusBadge(tx.is_overdue ? `OVERDUE (${tx.days_overdue}d)` : tx.status)}
                    ${tx.return_condition ? `<div style="font-size:0.75rem;color:var(--ink-subtle);margin-top:2px;">Return: ${esc(tx.return_condition)}</div>` : ""}
                  </td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      ${renderClubCompactHero("Serialized Hardware & QR Registry", "Live sensor/actuator stock, borrow applications, and digital logbook.")}
      <div class="container page-body page-transition">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Total Hardware Units</div>
            <div class="kpi-value">${sum.total_units || 0}</div>
            <div class="kpi-sub">${sum.total_skus || 0} cataloged SKUs in ${esc(club.short_name)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Sensors &amp; Flight Controllers</div>
            <div class="kpi-value">${sum.sensor_units || 0}</div>
            <div class="kpi-sub">IMUs, LiDAR, GPS, Pitot, Altimeters</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Actuators &amp; Propulsion</div>
            <div class="kpi-value">${sum.actuator_units || 0}</div>
            <div class="kpi-sub">BLDC motors, ESCs &amp; metal-gear servos</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Tracked Serial Numbers</div>
            <div class="kpi-value">${sum.total_serials || 0}</div>
            <div class="kpi-sub">${inventory.active_loans.length} active loan(s) · ${inventory.overdue_count} overdue</div>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px;background:var(--surface-alt);">
          <div class="toolbar" style="margin-bottom:0;">
            <div>
              <strong style="display:block;font-size:0.96rem;">QR &amp; Serial Number Asset Lookup</strong>
              <span style="font-size:0.82rem;color:var(--ink-muted);">Scan a QR label or enter an asset tag or serial number (e.g., <code class="mono">${club.slug === "saosc" ? "SAOSC-FC-01 or SN-PX6C-25-001" : club.slug === "lakshya" ? "LAK-DAQ-01 or SN-LDAQ-25-001" : "PAR-VR-01"}</code>).</span>
            </div>
            <form id="qr-lookup-form" class="toolbar-group">
              <input class="input input-inline mono" name="tag" placeholder="Scan / Type Tag or Serial #…" required />
              <button type="submit" class="btn btn-primary btn-sm">Inspect Unit</button>
            </form>
          </div>
        </div>

        <div class="subtab-bar">
          <button type="button" class="subtab-btn ${state.invSubtab === "catalog" ? "active" : ""}" data-inv-subtab="catalog">Complete Serialized Registry (${inventory.items.length} SKUs)</button>
          <button type="button" class="subtab-btn ${state.invSubtab === "requests" ? "active" : ""}" data-inv-subtab="requests">Borrow Applications (${(inventory.borrow_requests || []).filter((r) => r.status === "pending").length} pending)</button>
          <button type="button" class="subtab-btn ${state.invSubtab === "loans" ? "active" : ""}" data-inv-subtab="loans">Active Issued Loans (${inventory.active_loans.length})</button>
          <button type="button" class="subtab-btn ${state.invSubtab === "audit" ? "active" : ""}" data-inv-subtab="audit">Full Digital Logbook Audit (${inventory.transactions.length})</button>
        </div>

        ${tabBody}
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // HOD COMMAND CENTER & GOVERNANCE VIEW
  // ---------------------------------------------------------------------------
  function renderGovernanceView() {
    if (!state.govData) {
      return `<div class="container page-body"><div class="card empty-state">Sign in as Head of Department (HOD), Faculty Coordinator, or Club Lead to open Governance.</div></div>`;
    }
    const g = state.govData;
    const noDues = state.noDuesData || { records: [] };
    const user = state.bootstrap.user;

    return `
      <section class="hero hero-compact">
        <img class="hero-bg-img" src="/static/images/hero-avartan.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Institutional Governance · Department of Aeronautical Engineering</div>
            <h1>${g.is_hod ? "Department Governance Center — <span class=\"hero-accent-word\">HOD Command</span>" : "Laboratory Governance &amp; <span class=\"hero-accent-word\">Custodian Console</span>"}</h1>
            <p>Unified oversight across ${g.visible_clubs.map((c) => c.toUpperCase()).join(", ")}: overdue escalations, component requests and alumni deliveries, selective inductions, R&amp;D approvals, batch handover, and No-Dues clearance.</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" id="btn-annual-report">Generate NAAC/NBA Report</button>
              <a class="btn btn-hero-ghost" href="/api/reports/no-dues?format=csv" download>Download No-Dues CSV</a>
            </div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Hardware Escalations</div>
            <div class="kpi-value" style="color:${g.escalations.length ? "var(--crimson)" : "var(--emerald)"}">${g.escalations.length}</div>
            <div class="kpi-sub">Overdue or damaged lab returns</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Pending Alumni Workshops</div>
            <div class="kpi-value">${g.pending_alumni.length}</div>
            <div class="kpi-sub">Non-monetary sessions awaiting approval</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Membership Applications</div>
            <div class="kpi-value">${g.applications.filter((a) => a.status === "pending").length}</div>
            <div class="kpi-sub">Students applying for selected roster</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Lakshya Safety Gates</div>
            <div class="kpi-value">${g.pending_safety.length}</div>
            <div class="kpi-sub">Propellant / static-fire sign-offs</div>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:22px;">
          <div class="card">
            <h3 style="margin:0 0 10px;">Overdue &amp; Damaged Hardware Escalations</h3>
            ${
              g.escalations.length
                ? g.escalations
                    .map(
                      (e) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:10px;align-items:center;">
                    <div>
                      <span class="badge badge-red">${e.status === "damaged_return" ? "DAMAGED RETURN" : `OVERDUE ${e.days_overdue} DAYS`}</span>
                      <strong style="display:block;margin-top:4px;">${esc(e.asset_tag)} — ${esc(e.item_name)}</strong>
                      <small style="color:var(--ink-muted)">${esc(e.borrower_name)} (<span class="mono">${esc(e.borrower_usn)}</span>) · ${esc(e.club_short_name)} · Due ${esc(e.due_date || "N/A")}</small>
                    </div>
                    ${e.status === "issued" ? `<button type="button" class="btn btn-success btn-xs" data-gov-return="${e.id}">Log Return</button>` : ""}
                  </div>`
                    )
                    .join("")
                : `<div class="empty-state">Zero overdue or damaged items across supervised labs.</div>`
            }
          </div>

          <div class="card">
            <h3 style="margin:0 0 10px;">Pending Alumni Workshop / Tech Talk Approvals</h3>
            ${
              g.pending_alumni.length
                ? g.pending_alumni
                    .map(
                      (p) => `
                  <div class="feed-item">
                    <div style="display:flex;justify-content:space-between;gap:8px;">
                      <strong>${esc(p.title)}</strong>
                      <span class="badge badge-blue">${esc(p.club_short_name)}</span>
                    </div>
                    <div style="font-size:0.82rem;color:var(--ink-muted);margin:3px 0 8px;">
                      ${esc(p.alumni_name)} (${esc(p.alumni_org)}) · ${esc(p.contribution_type)} · ${esc(p.delivery_mode)} · ${esc(p.proposed_date)}
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-success btn-xs" data-review-alumni="${p.id}" data-decision="approved">Approve &amp; Publish</button>
                      <button type="button" class="btn btn-danger btn-xs" data-review-alumni="${p.id}" data-decision="declined">Decline</button>
                    </div>
                  </div>`
                    )
                    .join("")
                : `<div class="empty-state">No pending alumni session proposals right now.</div>`
            }
          </div>
        </div>

        ${
          (g.pending_borrow_requests || []).length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid #0369a1;">
                <h3 style="margin:0 0 10px;">Pending Sensor &amp; Actuator Borrow Applications (${g.pending_borrow_requests.length})</h3>
                ${g.pending_borrow_requests
                  .map(
                    (br) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px;">
                        <span class="asset-tag-pill">${esc(br.requisition_code)}</span>
                        <span class="badge badge-slate" style="color:${esc(clubAccent(br.club_slug || br.accent_color))}">${esc(br.club_short_name)}</span>
                        ${br.requires_faculty_signoff ? `<span class="badge badge-red">Faculty / HOD Sign-Off Required</span>` : ""}
                        ${br.borrower_has_overdue ? `<span class="badge badge-red">Applicant Has Overdue Loan</span>` : ""}
                      </div>
                      <strong style="display:block;">${esc(br.asset_tag)} — ${esc(br.item_name)} (×${br.quantity_requested} ${esc(br.unit)} · ${br.available_qty} avail)</strong>
                      <small style="color:var(--ink-muted)">Applicant: <strong>${esc(br.requester_name)}</strong> (<span class="mono">${esc(br.requester_usn)}</span>) · ${esc(br.needed_from)} &rarr; ${esc(br.expected_return_date)}${br.preferred_serial ? ` · Pref S/N: ${esc(br.preferred_serial)}` : ""}</small>
                      <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:2px;">Purpose: ${esc(br.project_purpose)}</div>
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-success btn-xs" data-review-borrow="${br.id}" data-borrow-decision="approve_and_issue">Approve &amp; Issue</button>
                      <button type="button" class="btn btn-danger btn-xs" data-review-borrow="${br.id}" data-borrow-decision="reject">Decline</button>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        ${
          (g.pending_component_requests || []).length || (g.pending_component_shipments || []).length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid var(--emerald);">
                <h3 style="margin:0 0 10px;">Alumni Component Requests &amp; Incoming Shipments</h3>
                ${(g.pending_component_requests || [])
                  .map(
                    (cr) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <span class="asset-tag-pill">${esc(cr.request_code)}</span>
                      <span class="badge badge-amber" style="margin-left:6px;">Pending Verification</span>
                      <strong style="display:block;margin-top:4px;">${esc(cr.component_name)} (×${cr.quantity_needed} ${esc(cr.unit)})</strong>
                      <small style="color:var(--ink-muted)">${esc(cr.club_short_name)} · Project: ${esc(cr.project_name)} · Requested by ${esc(cr.requested_by_name)}</small>
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-success btn-xs" data-approve-comp-req="${cr.id}">Verify &amp; Publish</button>
                      <button type="button" class="btn btn-danger btn-xs" data-decline-comp-req="${cr.id}">Decline</button>
                    </div>
                  </div>`
                  )
                  .join("")}
                ${(g.pending_component_shipments || [])
                  .map((sh) => {
                    const coList = Array.isArray(sh.co_contributors) ? sh.co_contributors : [];
                    return `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <span class="asset-tag-pill">${esc(sh.request_code)}</span>
                      ${sh.pledge_receipt_no ? `<span class="asset-tag-pill" style="margin-left:6px;background:rgba(16,185,129,0.12);color:#047857;border-color:rgba(16,185,129,0.3);">${esc(sh.pledge_receipt_no)}</span>` : ""}
                      <span class="badge badge-blue" style="margin-left:6px;">${esc(sh.status === "in_transit" ? "In Transit" : "Pledged")}</span>
                      ${sh.is_alumni_initiated ? `<span class="badge badge-green" style="margin-left:6px;">Voluntary Alumni Shipment</span>` : ""}
                      ${sh.is_joint_collab ? `<span class="badge badge-blue" style="margin-left:6px;">Joint Collaboration (${sh.collaborators_count || 1 + coList.length} Alumni)</span>` : ""}
                      <strong style="display:block;margin-top:4px;">${esc(sh.component_name)} (×${sh.quantity_pledged} ${esc(sh.unit)}) — ${esc(sh.hod_assign_lab ? "Received by HOD Only (Allocate Lab on Receipt)" : "Received by HOD Only · For " + sh.club_short_name)}</strong>
                      <small style="color:var(--ink-muted)">${sh.is_joint_collab ? "Lead Alumnus" : "Contributed by"} <strong>${esc(sh.alumni_name)}</strong>${sh.alumni_reg_no ? ` (<span class="mono">${esc(sh.alumni_reg_no)}</span>)` : ""}${coList.length ? ` · Co-Contributors: ${coList.map((co) => `${esc(co.name)}${co.alumni_reg_no ? ` (${esc(co.alumni_reg_no)})` : ""}`).join(", ")}` : ""} · ${esc(sh.alumni_org)} · ${esc(sh.dispatch_method)}${sh.courier_tracking ? ` · Ref: ${esc(sh.courier_tracking)}` : ""}</small>
                    </div>
                    <div class="toolbar-group">
                      ${sh.bill_file_url ? `<a class="btn btn-secondary btn-xs" href="${esc(sh.bill_file_url)}" target="_blank" rel="noopener noreferrer">View Bill</a>` : ""}
                      <button type="button" class="btn btn-secondary btn-xs" data-open-pledge-receipt="${sh.id}">View Receipt</button>
                      <button type="button" class="btn btn-success btn-xs" data-confirm-comp-receipt="${sh.id}">Authenticate Receipt &amp; Induct to Inventory</button>
                    </div>
                  </div>`;
                  })
                  .join("")}
              </div>`
            : ""
        }

        ${
          (g.pending_rd || []).length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid var(--accent);">
                <h3 style="margin:0 0 10px;">Alumni R&amp;D &amp; SIT Collaboration Proposals (HOD Desk)</h3>
                ${g.pending_rd
                  .map(
                    (r) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <strong>${esc(r.title)}</strong> (${esc(r.collab_type)} · ${esc(r.organization)})<br/>
                      <small style="color:var(--ink-muted)">By ${esc(r.alumni_name)} · Outcome: ${esc(r.expected_outcome)}</small>
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-secondary btn-xs" data-review-rd="${r.id}" data-decision="discussion_scheduled">Schedule Discussion</button>
                      <button type="button" class="btn btn-success btn-xs" data-review-rd="${r.id}" data-decision="active_collab">Activate Collaboration</button>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        ${
          (g.pending_qa_questions || []).length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid #d97706;">
                <h3 style="margin:0 0 10px;">Pending Alumni Advice &amp; Q&amp;A Board Questions (${g.pending_qa_questions.length})</h3>
                ${g.pending_qa_questions
                  .map(
                    (q) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <span class="asset-tag-pill">${esc(q.question_code)}</span>
                      <span class="badge badge-blue" style="margin-left:6px;">${esc(q.category)}</span>
                      <strong style="display:block;margin-top:4px;">${esc(q.title)}</strong>
                      <small style="color:var(--ink-muted)">Asked by ${esc(q.student_name)} (${esc(q.student_usn)}) · ${esc(q.body.slice(0, 140))}${q.body.length > 140 ? "…" : ""}</small>
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-success btn-xs" data-moderate-qa="${q.id}" data-qa-decision="published">Approve &amp; Publish</button>
                      <button type="button" class="btn btn-danger btn-xs" data-moderate-qa="${q.id}" data-qa-decision="declined">Decline</button>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        ${
          (g.pending_idt_projects || []).length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid #0f766e;">
                <h3 style="margin:0 0 10px;">Pending Student IDT / SIDE Showcase Submissions (${g.pending_idt_projects.length})</h3>
                ${g.pending_idt_projects
                  .map(
                    (p) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <strong>${esc(p.title)}</strong> <span class="asset-tag-pill">${esc(p.discovery_code)}</span><br/>
                      <small style="color:var(--ink-muted)">${esc(p.student_name)} (${esc(p.student_usn || "SIT AE")}) · ${esc(p.side_stage)} · ${esc(p.field_site)}</small>
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-success btn-xs" data-approve-idt="${p.id}">Verify &amp; Publish</button>
                      <button type="button" class="btn btn-danger btn-xs" data-decline-idt="${p.id}">Decline</button>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        ${
          g.pending_safety.length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid var(--crimson);">
                <h3 style="margin:0 0 10px;">Pending Lakshya Propellant / Static-Fire Safety Clearances</h3>
                ${g.pending_safety
                  .map(
                    (sc) => `
                  <div class="feed-item" style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
                    <div>
                      <strong>${esc(sc.activity_title)}</strong> (${esc(sc.mission_code)} · ${esc(sc.propellant_class)})<br/>
                      <small style="color:var(--ink-muted)">Checklist: ${esc(sc.checklist_summary)}</small>
                    </div>
                    <div class="toolbar-group">
                      <button type="button" class="btn btn-success btn-xs" data-review-safety="${sc.id}" data-decision="approved">Approve Safety Clearance</button>
                      <button type="button" class="btn btn-danger btn-xs" data-review-safety="${sc.id}" data-decision="flagged">Flag Revision</button>
                    </div>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        <div class="section-header">
          <div>
            <h2 class="section-title">Selective Membership Applications</h2>
            <p class="section-desc">Approve vetted students into the selected club roster; approved applicants automatically receive scoped club access.</p>
          </div>
        </div>
        <div class="table-wrap" style="margin-bottom:26px;">
          <table>
            <thead><tr><th>Applicant</th><th>Club &amp; Sem</th><th>Skills &amp; Motivation</th><th>Status</th><th>Decision</th></tr></thead>
            <tbody>
              ${
                g.applications.length
                  ? g.applications
                      .map(
                        (a) => `
                    <tr>
                      <td><strong>${esc(a.applicant_name)}</strong><br/><span class="mono" style="font-size:0.76rem;">${esc(a.usn)}</span></td>
                      <td><strong>${esc(a.club_short_name)}</strong><br/><small>${esc(a.semester)}</small></td>
                      <td style="font-size:0.83rem;"><strong>${esc(a.skills)}</strong><br/><span style="color:var(--ink-muted)">${esc(a.statement)}</span></td>
                      <td>${UI.statusBadge(a.status)}</td>
                      <td>
                        ${
                          a.status === "pending"
                            ? `<div class="toolbar-group">
                                <button type="button" class="btn btn-success btn-xs" data-review-app="${a.id}" data-decision="approved">Induct</button>
                                <button type="button" class="btn btn-danger btn-xs" data-review-app="${a.id}" data-decision="rejected">Reject</button>
                              </div>`
                            : "—"
                        }
                      </td>
                    </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="5" class="empty-state">No membership applications yet.</td></tr>`
              }
            </tbody>
          </table>
        </div>

        <div class="section-header">
          <div>
            <h2 class="section-title">Semester-End Laboratory Clearance (No-Dues) Report</h2>
            <p class="section-desc">Comprehensive clearance verification across SAOSC, Srinivas Lakshya Innovation Centre, and Aero Parallax prior to semester examinations or graduation.</p>
          </div>
          <div class="toolbar-group">
            <input class="input input-inline" id="nodues-search" value="${esc(state.noDuesQuery)}" placeholder="Filter by USN or Name…" />
            <button type="button" class="btn btn-secondary btn-sm" id="btn-nodues-filter">Filter</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="window.print()">Print Sheet</button>
          </div>
        </div>
        <div class="table-wrap" style="margin-bottom:26px;">
          <table>
            <thead><tr><th>USN</th><th>Student Name</th><th>Batch</th><th>Clearance Status</th><th>Pending Hardware</th></tr></thead>
            <tbody>
              ${noDues.records
                .map(
                  (r) => `
                <tr>
                  <td class="mono" style="font-weight:700;">${esc(r.usn)}</td>
                  <td><strong>${esc(r.student_name)}</strong></td>
                  <td>${esc(r.batch_year || "—")}</td>
                  <td>${UI.statusBadge(r.clearance_status)}</td>
                  <td style="font-size:0.82rem;color:var(--ink-muted);">${r.pending_items.length ? esc(r.pending_items.join(" · ")) : "No pending lab hardware"}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>

        ${
          user && (user.global_role === "hod" || user.global_role === "faculty")
            ? `<div class="grid-2">
                <div class="card">
                  <h3 style="margin:0 0 10px;">Selected Club Roster &amp; Role Assignment</h3>
                  <div class="table-wrap">
                    <table>
                      <thead><tr><th>Student</th><th>Club</th><th>Role</th><th>Change</th></tr></thead>
                      <tbody>
                        ${g.roster
                          .filter((r) => r.global_role === "student")
                          .map(
                            (r) => `
                          <tr>
                            <td><strong>${esc(r.full_name)}</strong><br/><small class="mono">${esc(r.usn)} · Batch ${esc(r.batch_year || "")}</small></td>
                            <td>${esc(r.club_short_name)}</td>
                            <td>${UI.roleBadge(r.club_role)}</td>
                            <td>
                              <select class="select" style="width:auto;padding:4px 8px;font-size:0.78rem;" data-change-role="${r.membership_id}">
                                <option value="club_lead" ${r.club_role === "club_lead" ? "selected" : ""}>Club Lead</option>
                                <option value="custodian" ${r.club_role === "custodian" ? "selected" : ""}>Custodian</option>
                                <option value="member" ${r.club_role === "member" ? "selected" : ""}>Member</option>
                              </select>
                            </td>
                          </tr>`
                          )
                          .join("")}
                      </tbody>
                    </table>
                  </div>
                </div>

                ${
                  g.is_hod
                    ? `<div class="card" style="border-top:4px solid var(--ink);">
                        <h3 style="margin:0 0 6px;">Annual Batch Handover (Institutional Continuity)</h3>
                        <p style="margin:0 0 12px;font-size:0.85rem;color:var(--ink-muted);">
                          When a final-year cohort graduates, execute the annual handover to verify Laboratory No-Dues, revoke student custodian privileges, and transition graduates into <strong>Verified Alumni Mentors</strong> associated with their respective laboratory.
                        </p>
                        <form id="batch-handover-form" class="form-grid">
                          <div class="form-field">
                            <label>Select Graduating Batch *</label>
                            <select class="select" name="batch_year" required>
                              ${
                                g.graduating_batches.length
                                  ? g.graduating_batches
                                      .map((b) => `<option value="${b.batch_year}">Batch of ${b.batch_year} (${b.active_student_count} active lab student)</option>`)
                                      .join("")
                                  : `<option value="">No active student batches</option>`
                              }
                            </select>
                          </div>
                          <div class="form-field" style="justify-content:flex-end;">
                            <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;">
                              <input type="checkbox" name="force" /> Override open loan block (if cleared offline)
                            </label>
                          </div>
                          <div class="form-field full">
                            <button type="submit" class="btn btn-primary" ${g.graduating_batches.length ? "" : "disabled"}>Execute Batch Graduation &amp; Alumni Transition</button>
                          </div>
                        </form>
                      </div>`
                    : ""
                }
              </div>`
            : ""
        }
      </div>
    `;
  }

  function renderFooter() {
    return `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div>
              <div class="footer-brand">Avartan <span style="color:#7dd3fc;font-weight:500;font-size:0.9rem;">आवर्तन</span></div>
              <p style="margin:0 0 8px;line-height:1.6;">
                <em>Orbital revolution &amp; returning cycle of aeronautical wisdom.</em><br/>
                Department of Aeronautical Engineering, Srinivas Institute of Technology, Valachil, Mangaluru.
              </p>
              <div style="font-size:0.78rem;color:#cbd5e1;">Head of Department: <strong>Dr. Praveen Shenoy</strong></div>
            </div>
            <div>
              <h4 class="footer-heading">Avartan Subdomains</h4>
              <div class="footer-links">
                <button type="button" class="footer-link-btn" data-switch-ctx="hub">avartan.in — Departmental Hub</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="saosc">saosc.avartan.in — Drones &amp; RC Planes</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="lakshya">lakshya.avartan.in — Rockets &amp; CubeSats</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="parallax">parallax.avartan.in — AR/VR Studio</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="alumni" style="color:#fde68a;">alumni.avartan.in — Alumni Directory, Mentorship &amp; Q&amp;A</button>
              </div>
            </div>
            <div>
              <h4 class="footer-heading">Recruiters &amp; Alumni</h4>
              <div class="footer-links">
                <button type="button" class="footer-link-btn" data-switch-hub-tab="equipment">Apply for Lab Sensors &amp; Actuators</button>
                <button type="button" class="footer-link-btn" data-switch-hub-tab="contributors">Verified Student Portfolios</button>
                <button type="button" class="footer-link-btn" data-switch-hub-tab="idt">Student IDT Showcase (SIDE)</button>
                <a class="footer-link-btn" href="https://sitmng.ac.in/idt/" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">SITMNG IDT Portal &nearr;</a>
                <button type="button" class="footer-link-btn" data-open-alumni-proposal="hub">Propose Workshop or Tech Talk</button>
                <button type="button" class="footer-link-btn" data-switch-hub-apply="1">Apply for Club Membership</button>
                <button type="button" class="footer-link-btn" id="btn-footer-install-chrome-app" style="color:#7dd3fc;">&#8595; Install Avartan Chrome App (Desktop)</button>
                <span style="font-size:0.78rem;color:#6ee7b7;margin-top:4px;">Direct Component Support &amp; Mentorship Alumni Network</span>
              </div>
            </div>
          </div>
          <div class="footer-bottom">
            <span>© ${new Date().getFullYear()} Avartan · Department of Aeronautical Engineering, SIT Mangaluru</span>
            <span class="mono">SAOSC · SRINIVAS LAKSHYA · AERO PARALLAX</span>
          </div>
        </div>
      </footer>
    `;
  }

  // ---------------------------------------------------------------------------
  // Master Render & Event Wiring
  // ---------------------------------------------------------------------------
  function render() {
    destroyViewer();
    const app = document.getElementById("app");
    if (!app || !state.bootstrap) return;
    if (state.context !== "hub" && state.context !== "alumni" && !state.clubData) return;
    if (state.context === "hub" && state.tab === "overview" && !state.hubData) return;
    if (state.context === "hub" && state.tab === "contributors" && !state.hubContributors && !(state.hubData && state.hubData.featured_contributors)) return;
    if (state.context === "hub" && state.tab === "alumni" && !state.alumniPortalData) return;
    if (state.context === "alumni" && state.tab !== "governance" && !state.alumniPortalData) return;
    if (state.tab === "governance" && userCanGovern(state.bootstrap.user) && !state.govData) return;

    const user = state.bootstrap.user;
    let bodyHtml = "";

    if (state.tab === "governance") {
      bodyHtml = renderGovernanceView();
    } else if (state.context === "alumni") {
      bodyHtml = renderMainDomainAlumniPortal();
    } else if (state.context === "hub") {
      if (state.tab === "alumni") {
        bodyHtml = renderMainDomainAlumniPortal();
      } else if (state.tab === "equipment") {
        bodyHtml = renderEquipmentBorrowView();
      } else if (state.tab === "idt") {
        bodyHtml = renderIdtShowcaseView();
      } else if (state.tab === "contributors") {
        bodyHtml = renderHubContributorsView();
      } else if (state.tab === "apply") {
        bodyHtml = renderApplyView();
      } else {
        bodyHtml = renderHubOverview();
      }
    } else {
      const perms = state.clubData.permissions;
      if (state.tab === "whatwedo") {
        bodyHtml = renderClubWhatWeDoView();
      } else if (state.tab === "workshops") {
        bodyHtml = renderClubWorkshopsView();
      } else if (state.tab === "members") {
        bodyHtml = renderClubMembersView();
      } else if (state.tab === "inventory") {
        bodyHtml = renderInventoryView();
      } else if (state.tab === "alumni") {
        bodyHtml = `${renderClubCompactHero("Alumni Mentorship & Hardware Needs", "Connect alumni workshops, component requests, and impact stories.")}${renderAlumniView(state.clubData.alumni, state.context, perms.can_manage_inventory, perms.can_approve_alumni)}`;
      } else {
        bodyHtml = renderClubAboutView();
      }
    }

    app.innerHTML = `${renderTopBar()}${renderHeader()}<main class="main-stage">${renderAeroWatermarks(state.context)}${bodyHtml}</main>${renderFooter()}`;
    bindEvents();
    initScrollReveal();

    // 1. Boot Interactive Hero Telemetry Parallax Canvas on every hero (#19)
    if (global.AvartanHeroFX) {
      document.querySelectorAll(".hero").forEach((heroEl) => {
        state.heroFxInstances.push(new global.AvartanHeroFX(heroEl, state.context));
      });
    }

    // 2. Boot Interactive Live NACA Wind-Tunnel Physics Canvas (#7 & #8)
    const wtCanvas = document.getElementById("avartan-wind-tunnel");
    if (wtCanvas && global.AvartanWindTunnel) {
      const updateWtUI = (st) => {
        const setTxt = (id, val) => {
          const el = document.getElementById(id);
          if (el) el.textContent = val;
        };
        setTxt("wt-naca-label", st.nacaCode);
        setTxt("wt-aoa-val", `${st.aoaDeg.toFixed(1)}°`);
        setTxt("wt-speed-val", `${st.airspeed} m/s`);
        setTxt("wt-camber-val", `${st.camberPct}%`);
        setTxt("wt-cl-val", st.cl.toFixed(2));
        setTxt("wt-cd-val", st.cd.toFixed(3));
        setTxt("wt-ld-val", st.ld.toFixed(1));
        setTxt("wt-re-val", `${(st.reynolds / 1e5).toFixed(1)}×10⁵`);

        const aoaSl = document.getElementById("wt-aoa-slider");
        if (aoaSl && Number(aoaSl.value) !== st.aoaDeg) aoaSl.value = st.aoaDeg;
        const pill = document.getElementById("wt-regime-pill");
        if (pill) {
          pill.textContent = st.regime;
          pill.classList.toggle("stalled", st.isStalled);
        }
      };

      state.windTunnelInstance = new global.AvartanWindTunnel(wtCanvas, {
        aoaDeg: 6,
        airspeed: 42,
        camberPct: 2,
        onTelemetry: updateWtUI,
      });

      const bindSlider = (id, key) => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener("input", () => {
            if (state.windTunnelInstance) state.windTunnelInstance.setParams({ [key]: Number(el.value) });
          });
        }
      };
      bindSlider("wt-aoa-slider", "aoaDeg");
      bindSlider("wt-speed-slider", "airspeed");
      bindSlider("wt-camber-slider", "camberPct");

      const pBtn = document.getElementById("wt-toggle-pressure");
      if (pBtn) {
        pBtn.addEventListener("click", () => {
          const next = !state.windTunnelInstance.showPressure;
          state.windTunnelInstance.setParams({ showPressure: next });
          pBtn.classList.toggle("active", next);
        });
      }
      const vBtn = document.getElementById("wt-toggle-vectors");
      if (vBtn) {
        vBtn.addEventListener("click", () => {
          const next = !state.windTunnelInstance.showVectors;
          state.windTunnelInstance.setParams({ showVectors: next });
          vBtn.classList.toggle("active", next);
        });
      }
      document.querySelectorAll("[data-wt-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = btn.getAttribute("data-wt-preset");
          const cfg =
            p === "0012"
              ? { camberPct: 0, aoaDeg: 5, airspeed: 48 }
              : p === "4415"
              ? { camberPct: 4, aoaDeg: 8, airspeed: 36 }
              : p === "stall"
              ? { camberPct: 2, aoaDeg: 18, airspeed: 44 }
              : { camberPct: 2, aoaDeg: 6, airspeed: 42 };
          state.windTunnelInstance.setParams(cfg);
          const sA = document.getElementById("wt-aoa-slider");
          const sV = document.getElementById("wt-speed-slider");
          const sC = document.getElementById("wt-camber-slider");
          if (sA) sA.value = cfg.aoaDeg;
          if (sV) sV.value = cfg.airspeed;
          if (sC) sC.value = cfg.camberPct;
        });
      });
    }

    // 3. Boot Photoreal WebGL PBR 3D Studio on Aero Parallax (with automatic Canvas fallback)
    if (state.context === "parallax" && state.tab === "whatwedo") {
      let canvas = document.getElementById("parallax-3d-canvas");
      const badgeEl = document.getElementById("viewer-engine-badge");
      if (canvas) {
        let mounted = false;
        if (global.THREE && global.AerospaceViewerPBR && hasWebGLSupport()) {
          try {
            state.viewerInstance = new global.AerospaceViewerPBR(canvas, {
              modelKey: state.viewerModel,
              renderMode: state.viewerRenderMode,
              onTourUpdate: handleViewerTourUpdate,
            });
            if (badgeEl) badgeEl.textContent = "WEBGL PBR · THREE.JS";
            mounted = true;
          } catch (err) {
            // Replace canvas cleanly before 2D fallback in case partial WebGL context was bound
            const fresh = canvas.cloneNode(false);
            canvas.replaceWith(fresh);
            canvas = fresh;
          }
        }
        if (!mounted && global.AerospaceViewer3D) {
          state.viewerInstance = new global.AerospaceViewer3D(canvas, {
            modelKey: state.viewerModel,
            renderMode: state.viewerRenderMode,
          });
          if (badgeEl) badgeEl.textContent = "INTERACTIVE 3D STUDIO";
        }
        if (state.viewerInstance) {
          state.viewerInstance.setExplode(state.viewerExplode);
          state.viewerInstance.setActivePart(state.viewerActivePart);
          syncViewerSubsystemsUI();
        }
      }
    }
  }

  function hasWebGLSupport() {
    try {
      const probe = document.createElement("canvas");
      const attrs = { antialias: true, alpha: false, powerPreference: "high-performance" };
      const names = ["webgl2", "webgl", "experimental-webgl"];
      for (const name of names) {
        const gl = probe.getContext(name, attrs);
        if (gl) {
          try {
            const loseExt = gl.getExtension("WEBGL_lose_context");
            if (loseExt && typeof loseExt.loseContext === "function") {
              loseExt.loseContext();
            }
          } catch (_) {}
          return true;
        }
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  function handleViewerTourUpdate(st) {
    const overlay = document.getElementById("viewer-tour-overlay");
    const tourBtn = document.getElementById("btn-3d-tour");
    if (!overlay) return;

    if (!st || !st.active || !st.shot) {
      overlay.classList.add("hidden");
      if (tourBtn) {
        tourBtn.classList.remove("active");
        tourBtn.innerHTML = "&#9654; Guided Tour";
      }
      return;
    }

    overlay.classList.remove("hidden");
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setTxt("tour-shot-code", st.shot.code);
    setTxt("tour-shot-step", `0${st.index + 1} / 0${st.total}`);
    setTxt("tour-shot-title", st.shot.title);
    setTxt("tour-shot-caption", st.shot.caption);

    if (tourBtn) {
      tourBtn.classList.add("active");
      tourBtn.innerHTML = "&#9632; Stop Tour";
    }

    // Keep Exploded-View slider and Subsystem Inspector locked in sync with Shot Director
    const pct = Math.round((st.shot.explode || 0) * 100);
    state.viewerExplode = st.shot.explode || 0;
    const explodeSlider = document.getElementById("viewer-explode-slider");
    const explodeVal = document.getElementById("viewer-explode-val");
    const explodeToggle = document.getElementById("btn-3d-explode-toggle");
    if (explodeSlider) explodeSlider.value = pct;
    if (explodeVal) explodeVal.textContent = `${pct}%`;
    if (explodeToggle) explodeToggle.textContent = pct > 50 ? "Reassemble" : "Explode Parts";

    state.viewerActivePart = st.shot.part || "all";
    syncViewerSubsystemsUI();
  }

  function syncViewerSubsystemsUI() {
    const v = state.viewerInstance;
    const pillsWrap = document.getElementById("viewer-subsystem-pills");
    const specBox = document.getElementById("viewer-subsystem-spec");
    if (!v || !pillsWrap || !specBox) return;

    const subs = v.getSubsystems();
    const activeId = state.viewerActivePart || "all";
    pillsWrap.innerHTML = [
      `<button type="button" class="subsystem-pill ${activeId === "all" ? "active" : ""}" data-3d-part="all">All Subsystems</button>`,
      ...subs.map(
        (s) =>
          `<button type="button" class="subsystem-pill ${activeId === s.id ? "active" : ""}" data-3d-part="${esc(s.id)}">${esc(s.name)}</button>`
      ),
    ].join("");

    const cur = subs.find((s) => s.id === activeId);
    specBox.innerHTML = cur
      ? `<span><strong style="color:#ffffff;">${esc(cur.name)}:</strong> ${esc(cur.spec)}</span><span class="mono" style="font-size:0.74rem;color:#fde68a;">${esc(cur.metric)}</span>`
      : `<span><strong style="color:#ffffff;">All Subsystems Active</strong> — Click any component pill above to isolate &amp; inspect specs, or drag Exploded View.</span><span class="mono" style="font-size:0.72rem;color:#7dd3fc;">${subs.length} SUBSYSTEMS</span>`;

    pillsWrap.querySelectorAll("[data-3d-part]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof v.stopGuidedTour === "function") v.stopGuidedTour();
        state.viewerActivePart = btn.getAttribute("data-3d-part");
        v.setActivePart(state.viewerActivePart);
        syncViewerSubsystemsUI();
      });
    });
  }

  function bindEvents() {
    const user = state.bootstrap.user;

    document.querySelectorAll("[data-switch-ctx]").forEach((el) => {
      el.addEventListener("click", () => {
        const targetTab = el.getAttribute("data-open-tab") || "overview";
        switchContext(el.getAttribute("data-switch-ctx"), targetTab);
      });
    });

    document.querySelectorAll("[data-switch-hub-apply]").forEach((el) => {
      el.addEventListener("click", () => switchContext("hub", "apply"));
    });

    document.querySelectorAll("[data-switch-hub-tab]").forEach((el) => {
      el.addEventListener("click", () => switchContext("hub", el.getAttribute("data-switch-hub-tab")));
    });

    document.querySelectorAll("[data-tab]").forEach((el) => {
      el.addEventListener("click", () => switchTab(el.getAttribute("data-tab")));
    });

    const pwaInstallBtns = [
      document.getElementById("btn-install-chrome-app"),
      document.getElementById("btn-footer-install-chrome-app"),
    ].filter(Boolean);
    pwaInstallBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (global.AvartanPWA) global.AvartanPWA.install();
      });
    });

    const authBtn = document.getElementById("btn-open-auth");
    if (authBtn) {
      authBtn.addEventListener("click", () => UI.openAuthModal(state.bootstrap.demo_accounts, () => loadAllAndRender()));
    }

    const accountBtn = document.getElementById("btn-open-account");
    if (accountBtn && user) {
      accountBtn.addEventListener("click", () =>
        UI.openAccountModal(user, {
          onViewPortfolio: async () => {
            try {
              const key = user.usn || user.id;
              const data = await API.contributorDossier(key);
              UI.openRecruiterDossierModal(data.dossier);
            } catch (err) {
              UI.showToast(err.message, "error");
            }
          },
          onEditProfile: () => UI.openEditProfileModal(user, () => loadAllAndRender()),
          onSwitchAccount: () => UI.openAuthModal(state.bootstrap.demo_accounts, () => loadAllAndRender()),
          onSignOut: async () => {
            await API.logout();
            UI.showToast("You have been signed out.", "info");
            if (state.tab === "governance") state.tab = "overview";
            await loadAllAndRender();
          },
        })
      );
    }

    const editProfBtns = [document.getElementById("btn-edit-my-profile"), document.getElementById("btn-edit-profile-inline")].filter(Boolean);
    editProfBtns.forEach((b) => {
      b.addEventListener("click", () => {
        if (user) UI.openEditProfileModal(user, () => loadAllAndRender());
      });
    });

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        await API.logout();
        UI.showToast("You have been signed out.", "info");
        if (state.tab === "governance") state.tab = "overview";
        await loadAllAndRender();
      });
    }

    // Dedicated Lab Vault Login Form & Quick Demo buttons (SAOSC & Lakshya)
    const vaultLoginForm = document.getElementById("vault-login-form");
    if (vaultLoginForm) {
      vaultLoginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(vaultLoginForm);
        try {
          const res = await API.login({ identifier: fd.get("identifier"), password: fd.get("password") });
          UI.showToast(`Welcome, ${res.user.full_name} — Vault Unlocked.`, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    document.querySelectorAll("[data-vault-demo]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.demoLogin(btn.getAttribute("data-vault-demo"));
          UI.showToast(`Vault unlocked as ${res.user.full_name}.`, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    // Recruiter Portfolio Dossier triggers
    document.querySelectorAll("[data-open-dossier]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const data = await API.contributorDossier(btn.getAttribute("data-open-dossier"));
          UI.openRecruiterDossierModal(data.dossier);
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    // Log Verified Contribution button
    const addContribBtn = document.getElementById("btn-add-contrib");
    if (addContribBtn && state.clubData) {
      addContribBtn.addEventListener("click", () => {
        UI.openAddContributionModal(state.context, state.clubData.associated_members, () => loadAllAndRender());
      });
    }

    // Member Search Input
    const memSearch = document.getElementById("member-search-input");
    if (memSearch) {
      memSearch.addEventListener("input", (e) => {
        state.memberSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("member-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    // Flyer / Brochure Inspection & Filter & Upload
    document.querySelectorAll("[data-open-flyer]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = Number(el.getAttribute("data-open-flyer"));
        const source = state.context === "hub" ? state.hubData.events_media : state.clubData.events_media;
        const ev = (source || []).find((x) => x.id === id);
        if (ev) UI.openFlyerBrochureModal(ev);
      });
    });

    document.querySelectorAll("[data-event-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.eventFilter = btn.getAttribute("data-event-filter");
        render();
      });
    });

    const addEventBtn = document.getElementById("btn-add-event-media");
    if (addEventBtn) {
      addEventBtn.addEventListener("click", () => UI.openAddEventMediaModal(state.context, () => loadAllAndRender()));
    }

    // Gallery Lightbox, Filter & Upload
    document.querySelectorAll("[data-gallery-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.galleryFilter = btn.getAttribute("data-gallery-filter");
        render();
      });
    });

    document.querySelectorAll("[data-open-photo]").forEach((tile) => {
      tile.addEventListener("click", () => {
        const id = Number(tile.getAttribute("data-open-photo"));
        const source = state.context === "hub" ? state.hubData.gallery_preview : state.clubData.gallery_photos;
        const photo = (source || []).find((p) => p.id === id);
        if (photo) UI.openPhotoLightboxModal(photo);
      });
    });

    const uploadPhotoBtn = document.getElementById("btn-upload-photo");
    if (uploadPhotoBtn) {
      uploadPhotoBtn.addEventListener("click", () => UI.openUploadPhotoModal(state.context, () => loadAllAndRender()));
    }

    // Dedicated Alumni Portal (alumni.avartan.in) bindings: Directory, Mentorship, Q&A, Components, Jobs, R&D & Honours
    document.querySelectorAll("[data-alumni-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextSub = btn.getAttribute("data-alumni-subtab");
        state.alumniSubtab = nextSub;
        if (state.context === "alumni") state.tab = nextSub;
        render();
      });
    });

    const heroMeetBtn = document.getElementById("btn-hero-meet-alumni");
    if (heroMeetBtn) {
      heroMeetBtn.addEventListener("click", () => {
        state.alumniSubtab = "directory";
        if (state.context === "alumni") state.tab = "directory";
        render();
        const hdr = document.querySelector(".alumni-story-card");
        if (hdr) hdr.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }

    const heroQaBtn = document.getElementById("btn-hero-qa-tab");
    if (heroQaBtn) {
      heroQaBtn.addEventListener("click", () => {
        state.alumniSubtab = "qa";
        if (state.context === "alumni") state.tab = "qa";
        render();
      });
    }

    document.querySelectorAll("[data-almdir-club]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.alumniDirClubFilter = btn.getAttribute("data-almdir-club");
        render();
      });
    });

    const almOpenBtn = document.getElementById("btn-almdir-open-only");
    if (almOpenBtn) {
      almOpenBtn.addEventListener("click", () => {
        state.alumniDirOpenOnly = !state.alumniDirOpenOnly;
        render();
      });
    }

    const almDomSel = document.getElementById("almdir-domain-select");
    if (almDomSel) {
      almDomSel.addEventListener("change", (e) => {
        state.alumniDirDomainFilter = e.target.value;
        render();
      });
    }

    const almSearchIn = document.getElementById("almdir-search-input");
    if (almSearchIn) {
      almSearchIn.addEventListener("input", (e) => {
        state.alumniDirSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("almdir-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    const editStoryBtn = document.getElementById("btn-edit-alumni-directory-story");
    if (editStoryBtn) {
      editStoryBtn.addEventListener("click", () => {
        const selfAlm =
          user && state.alumniPortalData
            ? (state.alumniPortalData.alumni_directory || []).find((a) => (a.email || "").toLowerCase() === (user.email || "").toLowerCase())
            : null;
        UI.openEditAlumniProfileModal(selfAlm, user, () => loadAllAndRender());
      });
    }

    const dirRegBtn = document.getElementById("btn-alumni-dir-register");
    if (dirRegBtn) {
      dirRegBtn.addEventListener("click", () => {
        UI.openAuthModal(state.bootstrap.demo_accounts, () => loadAllAndRender(), { initialTab: "alumni" });
      });
    }

    document.querySelectorAll("[data-open-alumni-story]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-open-alumni-story"));
        const alm = state.alumniPortalData && (state.alumniPortalData.alumni_directory || []).find((a) => a.id === id);
        if (alm) {
          UI.openAlumniStoryDossierModal(
            alm,
            user,
            (mentor) => UI.openMentorshipRequestModal(mentor, user, () => loadAllAndRender()),
            (target) => UI.openEditAlumniProfileModal(target, user, () => loadAllAndRender())
          );
        }
      });
    });

    document.querySelectorAll("[data-request-mentorship]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-request-mentorship"));
        const alm = state.alumniPortalData && (state.alumniPortalData.alumni_directory || []).find((a) => a.id === id);
        if (alm) {
          UI.openMentorshipRequestModal(alm, user, async () => {
            state.alumniSubtab = "qa";
            if (state.context === "alumni") state.tab = "qa";
            await loadAllAndRender();
          });
        }
      });
    });

    document.querySelectorAll("[data-respond-mentorship]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-respond-mentorship"));
        const req = state.alumniPortalData && (state.alumniPortalData.mentorship_requests || []).find((r) => r.id === id);
        if (req) {
          UI.openRespondMentorshipModal(req, () => loadAllAndRender());
        }
      });
    });

    const mentSignInBtn = document.getElementById("btn-ment-signin");
    if (mentSignInBtn) {
      mentSignInBtn.addEventListener("click", () => {
        UI.openAuthModal(state.bootstrap.demo_accounts, () => loadAllAndRender());
      });
    }

    const askQaBtn = document.getElementById("btn-ask-qa-question");
    if (askQaBtn) {
      askQaBtn.addEventListener("click", () => {
        UI.openAskQaQuestionModal(user, () => loadAllAndRender());
      });
    }

    document.querySelectorAll("[data-qa-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.qaCategoryFilter = btn.getAttribute("data-qa-cat");
        render();
      });
    });

    document.querySelectorAll("[data-moderate-qa]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const qid = Number(btn.getAttribute("data-moderate-qa"));
        const decision = btn.getAttribute("data-qa-decision");
        let hodNote = "";
        if (decision === "published") {
          hodNote = "Approved by Head of Department (HOD).";
        }
        try {
          const res = await API.moderateQaQuestion(qid, { moderation_status: decision, hod_note: hodNote });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-answer-qa]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qid = Number(btn.getAttribute("data-answer-qa"));
        const q = state.alumniPortalData && (state.alumniPortalData.qa_questions || []).find((x) => x.id === qid);
        if (q) {
          UI.openAnswerQaModal(q, user, () => loadAllAndRender());
        }
      });
    });

    document.querySelectorAll("[data-feature-qa-ans]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ansId = Number(btn.getAttribute("data-feature-qa-ans"));
        const nextVal = btn.getAttribute("data-feature-next") === "1";
        try {
          const res = await API.featureQaAnswer(ansId, nextVal);
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    const copyAddrBtn = document.getElementById("btn-copy-shipping-addr");
    if (copyAddrBtn && state.alumniPortalData && state.alumniPortalData.shipping_address) {
      copyAddrBtn.addEventListener("click", async () => {
        const text = UI.formatShippingAddressText(state.alumniPortalData.shipping_address);
        try {
          await navigator.clipboard.writeText(text);
          UI.showToast("Department shipping address copied to clipboard.", "success");
        } catch (_) {
          window.prompt("Copy the Department of Aeronautical Engineering shipping address:", text);
        }
      });
    }

    document.querySelectorAll("[data-comp-club-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.compClubFilter = btn.getAttribute("data-comp-club-filter");
        render();
      });
    });

    document.querySelectorAll("[data-comp-status-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.compStatusFilter = btn.getAttribute("data-comp-status-filter");
        render();
      });
    });

    [
      document.getElementById("btn-hero-voluntary-ship"),
      document.getElementById("btn-open-voluntary-shipment"),
    ]
      .filter(Boolean)
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          UI.openVoluntaryShipmentModal(
            state.alumniPortalData && state.alumniPortalData.shipping_address,
            user,
            async () => {
              state.alumniSubtab = "components";
              if (state.context === "alumni") state.tab = "components";
              state.compClubFilter = "all";
              state.compStatusFilter = "all";
              await loadAllAndRender();
            },
            { startJoint: false }
          );
        });
      });

    [document.getElementById("btn-open-voluntary-joint")]
      .filter(Boolean)
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          UI.openVoluntaryShipmentModal(
            state.alumniPortalData && state.alumniPortalData.shipping_address,
            user,
            async () => {
              state.alumniSubtab = "components";
              if (state.context === "alumni") state.tab = "components";
              state.compClubFilter = "all";
              state.compStatusFilter = "all";
              await loadAllAndRender();
            },
            { startJoint: true }
          );
        });
      });

    document.querySelectorAll("[data-open-pledge-receipt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.componentPledgeReceipt(Number(btn.getAttribute("data-open-pledge-receipt")));
          if (res.receipt) UI.openPledgeReceiptModal(res.receipt);
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    [document.getElementById("btn-open-comp-request")]
      .filter(Boolean)
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          const allowed = (state.alumniPortalData && state.alumniPortalData.requestable_clubs) || [];
          UI.openComponentRequestModal(user, allowed[0] || "saosc", allowed, async () => {
            state.alumniSubtab = "components";
            await loadAllAndRender();
          });
        });
      });

    document.querySelectorAll("[data-request-club-component]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const clubSlug = btn.getAttribute("data-request-club-component") || state.context;
        UI.openComponentRequestModal(user, clubSlug, [clubSlug], async () => {
          await loadAllAndRender();
        });
      });
    });

    document.querySelectorAll("[data-pledge-comp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-pledge-comp"));
        const req = state.alumniPortalData && (state.alumniPortalData.component_requests || []).find((x) => x.id === id);
        if (req) {
          UI.openComponentPledgeModal(req, state.alumniPortalData.shipping_address, user, () => loadAllAndRender());
        }
      });
    });

    // Interactive 5-Stage Shipment Stepper Inspection & Live Stage Updates
    document.querySelectorAll("[data-inspect-stage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.getAttribute("data-inspect-stage"));
        const stageKey = btn.getAttribute("data-stage-key");
        const reqId = Number(btn.getAttribute("data-req-id"));
        const req = state.alumniPortalData && (state.alumniPortalData.component_requests || []).find((x) => x.id === reqId);
        const cc = req && (req.contributions || []).find((c) => c.id === cid);
        const bar = document.getElementById(`ship-bar-${cid}`);
        if (!cc || !bar) return;
        const stObj = SHIPMENT_STAGES.find((s) => s.key === stageKey) || SHIPMENT_STAGES[0];
        const curIdx = SHIPMENT_STAGES.findIndex((s) => s.key === (cc.shipment_stage || "pledged"));
        const clickedIdx = SHIPMENT_STAGES.findIndex((s) => s.key === stageKey);
        let msg = "";
        if (clickedIdx > curIdx) {
          msg = `Upcoming milestone — ${stObj.label} (pending completion of earlier stage).`;
        } else if (stageKey === "inducted") {
          msg = `Authenticated by Dr. Praveen Shenoy (${cc.hod_receipt_code || "HOD Verified"}) · Inducted to Lab Inventory as ${cc.inducted_asset_tag || "Lab Asset"}.`;
        } else if (stageKey === "arrived_sit") {
          msg = `Arrived at Department of Aeronautical Engineering, SIT Valachil${cc.shipment_updated_at ? ` · Updated ${cc.shipment_updated_at}` : ""}.`;
        } else if (stageKey === "in_transit") {
          msg = `${cc.courier_tracking ? `Tracking: ${cc.courier_tracking}` : "Dispatched via " + cc.dispatch_method}${cc.expected_delivery_date ? ` · ETA: ${cc.expected_delivery_date}` : ""}.`;
        } else if (stageKey === "procured") {
          msg = cc.is_joint_collab || cc.pledge_type === "joint_share" ? "Single-source joint alumni shipment procured with component purchase bill attached." : "Component procured with vendor bill attached and prepared for dispatch to SIT Valachil.";
        } else {
          msg = cc.is_joint_collab || cc.pledge_type === "joint_share" ? `Single-source joint alumni shipment pledged on ${cc.created_at} (component purchase bill attached).` : `Pledged on ${cc.created_at} via ${cc.dispatch_method} (component purchase bill attached).`;
        }
        const span = bar.querySelector("span");
        if (span) span.innerHTML = `<strong style="color:#7dd3fc;">${esc(stObj.label)}:</strong> ${esc(msg)}`;
      });
    });

    document.querySelectorAll("[data-update-ship-stage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.getAttribute("data-update-ship-stage"));
        const reqId = Number(btn.getAttribute("data-comp-req-id"));
        const req = state.alumniPortalData && (state.alumniPortalData.component_requests || []).find((x) => x.id === reqId);
        const cc = req && (req.contributions || []).find((c) => c.id === cid);
        if (cc) UI.openUpdateShipmentStageModal(cc, req, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-open-badge-contrib]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.getAttribute("data-open-badge-contrib"));
        const reqId = Number(btn.getAttribute("data-comp-req-id"));
        const req = state.alumniPortalData && (state.alumniPortalData.component_requests || []).find((x) => x.id === reqId);
        const cc = req && (req.contributions || []).find((c) => c.id === cid);
        if (cc) {
          UI.openBadgeOfHonourModal({ ...cc, component_name: req.component_name, club_short_name: req.club_short_name }, null);
        }
      });
    });

    document.querySelectorAll("[data-open-badge-patron]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.getAttribute("data-open-badge-patron"));
        const p = state.alumniPortalData && (state.alumniPortalData.component_patrons || []).find((x) => x.id === pid);
        if (p) UI.openBadgeOfHonourModal(p, null);
      });
    });

    document.querySelectorAll("[data-open-honour-badge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const email = btn.getAttribute("data-open-honour-badge");
        const h = state.alumniPortalData && (state.alumniPortalData.honour_roll || []).find((x) => x.email === email);
        if (h && h.badges_of_honour && h.badges_of_honour.length) {
          UI.openBadgeOfHonourModal(h.badges_of_honour[0], h);
        }
      });
    });

    document.querySelectorAll("[data-approve-comp-req]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewComponentRequest(Number(btn.getAttribute("data-approve-comp-req")), "published");
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-decline-comp-req]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewComponentRequest(Number(btn.getAttribute("data-decline-comp-req")), "declined");
          UI.showToast(res.message, "info");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    const regOnceBtn = document.getElementById("btn-alumni-register-once");
    if (regOnceBtn) {
      regOnceBtn.addEventListener("click", () => {
        UI.openAuthModal(state.bootstrap.demo_accounts, () => loadAllAndRender(), { initialTab: "alumni" });
      });
    }

    document.querySelectorAll("[data-confirm-comp-receipt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const contribId = Number(btn.getAttribute("data-confirm-comp-receipt"));
        const reqIdAttr = Number(btn.getAttribute("data-comp-req-id") || 0);
        let foundContrib = null;
        let foundReq = null;

        if (state.alumniPortalData && state.alumniPortalData.component_requests) {
          for (const r of state.alumniPortalData.component_requests) {
            if (reqIdAttr && r.id !== reqIdAttr) continue;
            const match = (r.contributions || []).find((c) => c.id === contribId);
            if (match) {
              foundContrib = match;
              foundReq = r;
              break;
            }
          }
        }
        if (!foundContrib && state.govData && state.govData.pending_component_shipments) {
          foundContrib = state.govData.pending_component_shipments.find((s) => s.id === contribId) || null;
          foundReq = foundContrib;
        }
        if (foundContrib) {
          UI.openConfirmComponentReceiptModal(foundContrib, foundReq, () => loadAllAndRender());
        }
      });
    });

    document.querySelectorAll("[data-job-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.jobFilter = btn.getAttribute("data-job-filter");
        render();
      });
    });

    [document.getElementById("btn-post-alumni-job"), document.getElementById("btn-hero-post-job")].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        UI.openPostJobModal(user, async () => {
          state.alumniSubtab = "jobs";
          if (state.context === "alumni") state.tab = "jobs";
          await loadAllAndRender();
        });
      });
    });

    document.querySelectorAll("[data-apply-job]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-apply-job"));
        const job = state.alumniPortalData && (state.alumniPortalData.jobs || []).find((j) => j.id === id);
        if (job) UI.openApplyJobModal(job, user, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-toggle-job]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.updateJobStatus(Number(btn.getAttribute("data-toggle-job")), btn.getAttribute("data-next"));
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    [document.getElementById("btn-propose-rd"), document.getElementById("btn-hero-propose-rd")].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        UI.openRdCollabModal(user, async () => {
          state.alumniSubtab = "rd";
          await loadAllAndRender();
        });
      });
    });

    document.querySelectorAll("[data-review-rd]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const decision = btn.getAttribute("data-decision");
        const note = window.prompt("Optional Head of Department (HOD) response:", decision === "active_collab" ? "Approved as official SIT Aeronautical R&D collaboration." : "Let us connect this Saturday at 11:00 AM IST to align scope.");
        if (note === null) return;
        try {
          const res = await API.reviewRdCollab(Number(btn.getAttribute("data-review-rd")), { status: decision, faculty_response: note });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-open-citation]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const email = btn.getAttribute("data-open-citation");
        const h = state.alumniPortalData && (state.alumniPortalData.honour_roll || []).find((x) => x.email === email);
        if (h) UI.openOfficialCitationModal(h);
      });
    });

    const conferHonorBtn = document.getElementById("btn-confer-honor");
    if (conferHonorBtn && state.alumniPortalData) {
      conferHonorBtn.addEventListener("click", () => {
        UI.openConferHonorModal(state.alumniPortalData.honour_roll, () => loadAllAndRender());
      });
    }

    // R3: Design Challenges & Aerospace Playbooks bindings
    const postChallengeBtn = document.getElementById("btn-post-challenge");
    if (postChallengeBtn) {
      postChallengeBtn.addEventListener("click", () => {
        UI.openPostChallengeModal((state.bootstrap && state.bootstrap.clubs) || [], user, async () => {
          state.alumniSubtab = "challenges";
          if (state.context === "alumni") state.tab = "challenges";
          await loadAllAndRender();
        });
      });
    }

    document.querySelectorAll("[data-chl-club]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.challengeClubFilter = btn.getAttribute("data-chl-club") || "all";
        render();
      });
    });

    document.querySelectorAll("[data-chl-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.challengeStatusFilter = btn.getAttribute("data-chl-status") || "all";
        render();
      });
    });

    const chlTrackSel = document.getElementById("chl-track-select");
    if (chlTrackSel) {
      chlTrackSel.addEventListener("change", (e) => {
        state.challengeTrackFilter = e.target.value;
        render();
      });
    }

    document.querySelectorAll("[data-submit-challenge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.getAttribute("data-submit-challenge"));
        const ch = state.alumniPortalData && (state.alumniPortalData.challenges || []).find((x) => x.id === cid);
        if (ch) {
          UI.openSubmitChallengeModal(ch, user, () => loadAllAndRender());
        }
      });
    });

    document.querySelectorAll("[data-review-submission]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = Number(btn.getAttribute("data-review-submission"));
        const cid = Number(btn.getAttribute("data-challenge-id"));
        const ch = state.alumniPortalData && (state.alumniPortalData.challenges || []).find((x) => x.id === cid);
        const sub = ch && (ch.submissions || []).find((s) => s.id === sid);
        if (ch && sub) {
          UI.openReviewSubmissionModal(sub, ch, user, () => loadAllAndRender());
        }
      });
    });

    const publishPlaybookBtn = document.getElementById("btn-publish-playbook");
    if (publishPlaybookBtn) {
      publishPlaybookBtn.addEventListener("click", () => {
        UI.openPublishPlaybookModal((state.bootstrap && state.bootstrap.clubs) || [], user, async () => {
          state.alumniSubtab = "challenges";
          if (state.context === "alumni") state.tab = "challenges";
          await loadAllAndRender();
        });
      });
    }

    document.querySelectorAll("[data-plb-club]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.playbookClubFilter = btn.getAttribute("data-plb-club") || "all";
        render();
      });
    });

    document.querySelectorAll("[data-plb-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.playbookCategoryFilter = btn.getAttribute("data-plb-cat") || "all";
        render();
      });
    });

    const plbSearchIn = document.getElementById("plb-search-input");
    if (plbSearchIn) {
      plbSearchIn.addEventListener("input", (e) => {
        state.playbookSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("plb-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    document.querySelectorAll("[data-helpful-playbook]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = Number(btn.getAttribute("data-helpful-playbook"));
        if (!user) {
          UI.showToast("Please sign in with your USN or Alumni Code to endorse playbooks.", "info");
          UI.openAuthModal(() => loadAllAndRender());
          return;
        }
        try {
          const payload = { participant_identifier: user.usn || user.alumni_reg_no || user.email };
          const res = await API.markPlaybookHelpful(pid, payload);
          if (res.playbook && state.alumniPortalData && Array.isArray(state.alumniPortalData.playbooks)) {
            const idx = state.alumniPortalData.playbooks.findIndex((p) => p.id === pid);
            if (idx >= 0) state.alumniPortalData.playbooks[idx] = res.playbook;
          }
          const cntEl = document.querySelector(`[data-helpful-count="${pid}"]`);
          if (cntEl && res.playbook) cntEl.textContent = String(res.playbook.helpful_count || 0);
          UI.showToast(res.message || "Marked playbook as helpful.", res.already_marked ? "info" : "success");
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    // Alumni proposal modals
    document.querySelectorAll("[data-open-alumni-proposal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        UI.openAlumniProposalModal(user, btn.getAttribute("data-open-alumni-proposal"), () => loadAllAndRender());
      });
    });

    const hubProposeBtn = document.getElementById("btn-hub-propose-alumni");
    if (hubProposeBtn) {
      hubProposeBtn.addEventListener("click", () => UI.openAlumniProposalModal(user, "hub", () => loadAllAndRender()));
    }

    document.querySelectorAll("[data-volunteer-need]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-volunteer-need"));
        const source =
          state.context === "hub"
            ? (state.hubData && state.hubData.alumni && state.hubData.alumni.expertise_needs) || []
            : state.context === "alumni"
            ? (state.alumniPortalData && state.alumniPortalData.workshops && state.alumniPortalData.workshops.expertise_needs) || []
            : (state.clubData && state.clubData.alumni && state.clubData.alumni.expertise_needs) || [];
        const need = source.find((n) => n.id === id);
        if (need) UI.openVolunteerNeedModal(need, user, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-rsvp-session]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-rsvp-session"));
        const source =
          state.context === "hub"
            ? (state.hubData && state.hubData.alumni && state.hubData.alumni.upcoming_sessions) || []
            : state.context === "alumni"
            ? (state.alumniPortalData && state.alumniPortalData.workshops && state.alumniPortalData.workshops.upcoming_sessions) || []
            : (state.clubData && state.clubData.alumni && state.clubData.alumni.upcoming_sessions) || [];
        const session = source.find((s) => s.id === id);
        if (session) UI.openWorkshopRSVPModal(session, user, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-review-alumni]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewAlumniProposal(Number(btn.getAttribute("data-review-alumni")), {
            status: btn.getAttribute("data-decision"),
            review_note: "Reviewed via Avartan portal.",
          });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-complete-alumni]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const summary = window.prompt("Short student outcome summary for the Alumni Impact Wall:", "High student participation and hands-on lab takeaways.");
        if (summary === null) return;
        try {
          const res = await API.reviewAlumniProposal(Number(btn.getAttribute("data-complete-alumni")), {
            status: "completed",
            impact_summary: summary,
          });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    const postNeedBtn = document.getElementById("btn-post-need");
    if (postNeedBtn) postNeedBtn.addEventListener("click", () => UI.openPostNeedModal(state.context, () => loadAllAndRender()));
    const postMilestoneBtn = document.getElementById("btn-publish-milestone");
    if (postMilestoneBtn) postMilestoneBtn.addEventListener("click", () => UI.openPostProgressModal(state.context, () => loadAllAndRender()));

    const applyLookupBtn = document.getElementById("btn-apply-usn-lookup");
    const applyLookupInput = document.getElementById("apply-usn-lookup");
    const appForm = document.getElementById("club-application-form");
    if (applyLookupBtn && applyLookupInput && appForm) {
      const runApplyLookup = async () => {
        const q = applyLookupInput.value.trim();
        if (!q) {
          UI.showToast("Enter your SIT Enrollment Number (USN).", "error");
          return;
        }
        try {
          const res = await API.lookupAlumni(q);
          const p = res.profile;
          const setField = (n, v) => {
            const el = appForm.querySelector(`[name="${n}"]`);
            if (el && v) el.value = v;
          };
          setField("applicant_name", p.full_name);
          setField("usn", p.usn || p.alumni_reg_no);
          setField("email", p.email);
          UI.showToast(`Profile auto-filled for ${p.full_name}.`, "success");
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      };
      applyLookupBtn.addEventListener("click", runApplyLookup);
      applyLookupInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runApplyLookup();
        }
      });
    }
    if (appForm) {
      appForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await API.submitApplication(Object.fromEntries(new FormData(appForm).entries()));
          UI.showToast(res.message, "success");
          appForm.reset();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    // Inventory subtabs & filters
    document.querySelectorAll("[data-inv-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.invSubtab = btn.getAttribute("data-inv-subtab");
        render();
      });
    });

    const invSearch = document.getElementById("inv-search-input");
    if (invSearch) {
      invSearch.addEventListener("input", (e) => {
        state.invSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("inv-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    const invCat = document.getElementById("inv-cat-select");
    if (invCat) {
      invCat.addEventListener("change", (e) => {
        state.invCategory = e.target.value;
        render();
      });
    }

    const qrLookupForm = document.getElementById("qr-lookup-form");
    if (qrLookupForm) {
      qrLookupForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        let tag = new FormData(qrLookupForm).get("tag").trim();
        if (tag.toUpperCase().startsWith("AVARTAN|") || tag.toUpperCase().startsWith("SITAERO|")) tag = tag.split("|")[1];
        try {
          const data = await API.inventoryByTag(tag);
          UI.openAssetQRModal(data.item, data.history, state.clubData.permissions.can_manage_inventory, () => loadAllAndRender());
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    document.querySelectorAll("[data-open-qr]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const data = await API.inventoryByTag(btn.getAttribute("data-open-qr"));
          UI.openAssetQRModal(data.item, data.history, state.clubData.permissions.can_manage_inventory, () => loadAllAndRender());
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-quick-issue]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-quick-issue"));
        const item = state.clubData.inventory.items.find((i) => i.id === id);
        if (item) UI.openIssueModal(item, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-return-loan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-return-loan"));
        const tx = state.clubData.inventory.active_loans.find((t) => t.id === id);
        if (tx) UI.openReturnModal(tx, () => loadAllAndRender());
      });
    });

    const addItemBtn = document.getElementById("btn-add-item");
    if (addItemBtn) addItemBtn.addEventListener("click", () => UI.openAddItemModal(state.context, () => loadAllAndRender()));

    const printAllQrBtn = document.getElementById("btn-print-all-qr");
    if (printAllQrBtn && state.clubData) {
      printAllQrBtn.addEventListener("click", () => UI.openPrintableQRSheet(state.clubData.inventory.items, state.clubData.club.short_name));
    }

    // SAOSC Fleet, Lakshya Safety & Print, Parallax 3D & Booking
    const fleetForm = document.getElementById("saosc-fleet-form");
    if (fleetForm) {
      fleetForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await API.addFleet(Object.fromEntries(new FormData(fleetForm).entries()));
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    const safetyForm = document.getElementById("lakshya-safety-form");
    if (safetyForm) {
      safetyForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await API.submitSafety(Object.fromEntries(new FormData(safetyForm).entries()));
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    document.querySelectorAll("[data-review-safety]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewSafety(Number(btn.getAttribute("data-review-safety")), {
            status: btn.getAttribute("data-decision"),
            decision_note: "Reviewed digitally.",
          });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    const printForm = document.getElementById("lakshya-print-form");
    if (printForm) {
      printForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(printForm);
        try {
          const res = await API.submitPrintJob({
            part_name: fd.get("part_name"),
            mission_code: fd.get("mission_code"),
            material: fd.get("material"),
            estimated_grams: Number(fd.get("estimated_grams")),
          });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    document.querySelectorAll("[data-advance-print]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.updatePrintJob(Number(btn.getAttribute("data-advance-print")), btn.getAttribute("data-next"));
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-3d-model], [data-load-3d]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-3d-model") || btn.getAttribute("data-load-3d");
        state.viewerModel = key;
        state.viewerActivePart = "all";
        if (state.viewerInstance) {
          state.viewerInstance.setModel(key);
          document.querySelectorAll("[data-3d-model]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-3d-model") === key));
          syncViewerSubsystemsUI();
          if (btn.hasAttribute("data-load-3d")) {
            const vc = document.querySelector(".viewer-card");
            if (vc) vc.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
      });
    });

    document.querySelectorAll("[data-3d-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-3d-mode");
        state.viewerRenderMode = mode;
        if (state.viewerInstance) state.viewerInstance.setRenderMode(mode);
        document.querySelectorAll("[data-3d-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    // Playable Animated Department & Lab Showcase Reel Modal
    document.querySelectorAll("[data-reel-launch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (typeof global.openShowcaseReelModal === "function") {
          global.openShowcaseReelModal(btn.getAttribute("data-reel-launch") || "hub");
        }
      });
    });

    const tourBtn = document.getElementById("btn-3d-tour");
    if (tourBtn) {
      tourBtn.addEventListener("click", () => {
        const v = state.viewerInstance;
        if (!v) return;
        if (typeof v.startGuidedTour !== "function") {
          UI.showToast("Guided camera tours require WebGL acceleration.", "info");
          return;
        }
        if (v.tourActive) {
          v.stopGuidedTour();
        } else {
          v.startGuidedTour(0);
        }
      });
    }
    const tourPrevBtn = document.getElementById("btn-tour-prev");
    if (tourPrevBtn) {
      tourPrevBtn.addEventListener("click", () => {
        const v = state.viewerInstance;
        if (v && typeof v.goToShot === "function") v.goToShot((v.tourIndex || 0) - 1);
      });
    }
    const tourNextBtn = document.getElementById("btn-tour-next");
    if (tourNextBtn) {
      tourNextBtn.addEventListener("click", () => {
        const v = state.viewerInstance;
        if (v && typeof v.goToShot === "function") v.goToShot((v.tourIndex || 0) + 1);
      });
    }
    const tourStopBtn = document.getElementById("btn-tour-stop");
    if (tourStopBtn) {
      tourStopBtn.addEventListener("click", () => {
        const v = state.viewerInstance;
        if (v && typeof v.stopGuidedTour === "function") v.stopGuidedTour();
      });
    }

    const explodeSlider = document.getElementById("viewer-explode-slider");
    const explodeVal = document.getElementById("viewer-explode-val");
    const explodeToggle = document.getElementById("btn-3d-explode-toggle");
    if (explodeSlider) {
      explodeSlider.addEventListener("input", () => {
        if (state.viewerInstance && typeof state.viewerInstance.stopGuidedTour === "function") {
          state.viewerInstance.stopGuidedTour();
        }
        const pct = Number(explodeSlider.value);
        state.viewerExplode = pct / 100;
        if (state.viewerInstance) state.viewerInstance.setExplode(state.viewerExplode);
        if (explodeVal) explodeVal.textContent = `${pct}%`;
        if (explodeToggle) explodeToggle.textContent = pct > 50 ? "Reassemble" : "Explode Parts";
      });
    }
    if (explodeToggle) {
      explodeToggle.addEventListener("click", () => {
        if (state.viewerInstance && typeof state.viewerInstance.stopGuidedTour === "function") {
          state.viewerInstance.stopGuidedTour();
        }
        const nextPct = state.viewerExplode > 0.5 ? 0 : 85;
        state.viewerExplode = nextPct / 100;
        if (state.viewerInstance) state.viewerInstance.setExplode(state.viewerExplode);
        if (explodeSlider) explodeSlider.value = nextPct;
        if (explodeVal) explodeVal.textContent = `${nextPct}%`;
        explodeToggle.textContent = nextPct > 50 ? "Reassemble" : "Explode Parts";
      });
    }

    const flowBtn = document.getElementById("btn-3d-flow");
    if (flowBtn) {
      flowBtn.addEventListener("click", () => {
        if (!state.viewerInstance) return;
        const next = !state.viewerInstance.showAirflow;
        state.viewerInstance.setAirflow(next);
        flowBtn.classList.toggle("active", next);
      });
    }
    const ziBtn = document.getElementById("btn-3d-zoom-in");
    if (ziBtn) ziBtn.addEventListener("click", () => state.viewerInstance && state.viewerInstance.adjustZoom(0.15));
    const zoBtn = document.getElementById("btn-3d-zoom-out");
    if (zoBtn) zoBtn.addEventListener("click", () => state.viewerInstance && state.viewerInstance.adjustZoom(-0.15));

    // Interactive Hover/Tap Engineering Callout Pins (#11)
    document.querySelectorAll(".callout-pin").forEach((pin) => {
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        const wasPinned = pin.classList.contains("pinned");
        document.querySelectorAll(".callout-pin.pinned").forEach((p) => p.classList.remove("pinned"));
        if (!wasPinned) pin.classList.add("pinned");
      });
    });

    // Interactive Animated Avartan Mission Evolution Timeline (#10)
    const updateTimelineInPlace = () => {
      const stage = document.querySelector(".timeline-stage-card");
      const playBtn = document.getElementById("btn-timeline-play");
      if (!stage) return;
      const tmp = document.createElement("div");
      tmp.innerHTML = renderMissionTimelineSection();
      const freshStage = tmp.querySelector(".timeline-stage-card");
      if (freshStage) stage.replaceWith(freshStage);
      if (playBtn) playBtn.textContent = state.timelinePlaying ? "❚❚ Pause Evolution" : "▶ Play Evolution";
      bindTimelineInnerEvents();
    };

    const bindTimelineInnerEvents = () => {
      document.querySelectorAll("[data-tl-index]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (state.timelineTimer) {
            clearInterval(state.timelineTimer);
            state.timelineTimer = null;
            state.timelinePlaying = false;
          }
          state.timelineIndex = Number(btn.getAttribute("data-tl-index"));
          updateTimelineInPlace();
        });
      });
      const prevBtn = document.getElementById("btn-tl-prev");
      if (prevBtn) {
        prevBtn.addEventListener("click", () => {
          if (state.timelineIndex > 0) {
            state.timelineIndex -= 1;
            updateTimelineInPlace();
          }
        });
      }
      const nextBtn = document.getElementById("btn-tl-next");
      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          if (state.timelineIndex < MISSION_TIMELINE.length - 1) {
            state.timelineIndex += 1;
            updateTimelineInPlace();
          }
        });
      }
    };

    bindTimelineInnerEvents();
    const tlPlayBtn = document.getElementById("btn-timeline-play");
    if (tlPlayBtn) {
      tlPlayBtn.addEventListener("click", () => {
        if (state.timelinePlaying) {
          clearInterval(state.timelineTimer);
          state.timelineTimer = null;
          state.timelinePlaying = false;
          tlPlayBtn.textContent = "▶ Play Evolution";
        } else {
          state.timelinePlaying = true;
          if (state.timelineIndex >= MISSION_TIMELINE.length - 1) {
            state.timelineIndex = 0;
          }
          updateTimelineInPlace();
          state.timelineTimer = setInterval(() => {
            if (state.timelineIndex < MISSION_TIMELINE.length - 1) {
              state.timelineIndex += 1;
              updateTimelineInPlace();
            } else {
              clearInterval(state.timelineTimer);
              state.timelineTimer = null;
              state.timelinePlaying = false;
              const pb = document.getElementById("btn-timeline-play");
              if (pb) pb.textContent = "▶ Play Evolution";
            }
          }, 1900);
        }
      });
    }

    const bookingForm = document.getElementById("parallax-booking-form");
    if (bookingForm) {
      bookingForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await API.createBooking(Object.fromEntries(new FormData(bookingForm).entries()));
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    // Governance Actions
    document.querySelectorAll("[data-review-app]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewApplication(Number(btn.getAttribute("data-review-app")), { status: btn.getAttribute("data-decision") });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-gov-return]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-gov-return"));
        const tx = state.govData.escalations.find((e) => e.id === id);
        if (tx) UI.openReturnModal(tx, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-change-role]").forEach((sel) => {
      sel.addEventListener("change", async (e) => {
        try {
          const res = await API.updateMemberRole(Number(sel.getAttribute("data-change-role")), { club_role: e.target.value });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    const handoverForm = document.getElementById("batch-handover-form");
    if (handoverForm) {
      handoverForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(handoverForm);
        const batch = Number(fd.get("batch_year"));
        if (!batch) return;
        try {
          const res = await API.batchHandover({ batch_year: batch, force: fd.get("force") === "on" });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    const noDuesFilterBtn = document.getElementById("btn-nodues-filter");
    if (noDuesFilterBtn) {
      noDuesFilterBtn.addEventListener("click", async () => {
        const inp = document.getElementById("nodues-search");
        state.noDuesQuery = inp ? inp.value : "";
        await loadGovernance();
        render();
      });
    }

    const annualBtn = document.getElementById("btn-annual-report");
    if (annualBtn) {
      annualBtn.addEventListener("click", async () => {
        try {
          const report = await API.annualReport();
          UI.openAnnualReportModal(report);
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    // SITMNG SIDE / IDT Showcase Bindings
    document.querySelectorAll("[data-idt-stage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.idtStageFilter = btn.getAttribute("data-idt-stage") || "all";
        render();
      });
    });

    document.querySelectorAll("[data-idt-club]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.idtClubFilter = btn.getAttribute("data-idt-club") || "all";
        render();
      });
    });

    const idtSearchInput = document.getElementById("idt-search-input");
    if (idtSearchInput) {
      idtSearchInput.addEventListener("input", (e) => {
        state.idtSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("idt-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    [document.getElementById("btn-submit-idt"), document.getElementById("btn-submit-idt-card")]
      .filter(Boolean)
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          UI.openIdtSubmitModal(user, async () => {
            state.idtData = await API.idtProjects();
            await loadAllAndRender();
          });
        });
      });

    const idtSignInPrompt = document.getElementById("btn-idt-signin-prompt");
    if (idtSignInPrompt) {
      idtSignInPrompt.addEventListener("click", () => {
        UI.openAuthModal(state.bootstrap.demo_accounts || [], () => loadAllAndRender());
      });
    }

    document.querySelectorAll("[data-idt-feedback]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.getAttribute("data-idt-feedback"));
        const proj = ((state.idtData && state.idtData.projects) || []).find((p) => p.id === pid);
        if (!proj) return;
        UI.openIdtFeedbackModal(proj, user, async () => {
          state.idtData = await API.idtProjects();
          await loadAllAndRender();
        });
      });
    });

    document.querySelectorAll("[data-approve-idt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewIdtProject(Number(btn.getAttribute("data-approve-idt")), "published");
          UI.showToast(res.message, "success");
          if (state.tab === "idt") state.idtData = await API.idtProjects();
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-decline-idt]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await API.reviewIdtProject(Number(btn.getAttribute("data-decline-idt")), "declined");
          UI.showToast(res.message, "success");
          if (state.tab === "idt") state.idtData = await API.idtProjects();
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });

    // Unified Cross-Lab Sensor & Actuator Borrow Requisition Bindings (Lab Gear + Club Inventory + Governance)
    [document.getElementById("btn-borrow-signin"), document.getElementById("btn-borrow-signin-card")]
      .filter(Boolean)
      .forEach((btn) => {
        btn.addEventListener("click", () => {
          UI.openAuthModal(state.bootstrap.demo_accounts || [], () => loadAllAndRender());
        });
      });

    document.querySelectorAll("[data-borrow-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.borrowSubtab = btn.getAttribute("data-borrow-subtab") || "catalog";
        render();
      });
    });

    document.querySelectorAll("[data-borrow-club]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.borrowClubFilter = btn.getAttribute("data-borrow-club") || "all";
        render();
      });
    });

    const borrowCatSelect = document.getElementById("borrow-cat-select");
    if (borrowCatSelect) {
      borrowCatSelect.addEventListener("change", (e) => {
        state.borrowCatFilter = e.target.value;
        render();
      });
    }

    const borrowSearchInput = document.getElementById("borrow-search-input");
    if (borrowSearchInput) {
      borrowSearchInput.addEventListener("input", (e) => {
        state.borrowSearch = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = document.getElementById("borrow-search-input");
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
    }

    document.querySelectorAll("[data-apply-borrow-hub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = Number(btn.getAttribute("data-apply-borrow-hub"));
        const item = state.borrowData && (state.borrowData.items || []).find((i) => i.id === itemId);
        if (item) {
          UI.openBorrowRequestModal(item, user, async () => {
            state.borrowSubtab = "mine";
            await loadAllAndRender();
          });
        }
      });
    });

    document.querySelectorAll("[data-issue-borrow-hub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = Number(btn.getAttribute("data-issue-borrow-hub"));
        const item = state.borrowData && (state.borrowData.items || []).find((i) => i.id === itemId);
        if (item) {
          UI.openIssueModal(item, () => loadAllAndRender());
        }
      });
    });

    document.querySelectorAll("[data-apply-borrow-club]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = Number(btn.getAttribute("data-apply-borrow-club"));
        const item = state.clubData && state.clubData.inventory && (state.clubData.inventory.items || []).find((i) => i.id === itemId);
        if (item) {
          const enriched = { ...item, club_short_name: state.clubData.club.short_name };
          UI.openBorrowRequestModal(enriched, user, async () => {
            state.invSubtab = "requests";
            await loadAllAndRender();
          });
        }
      });
    });

    document.querySelectorAll("[data-review-borrow]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const reqId = Number(btn.getAttribute("data-review-borrow"));
        const decision = btn.getAttribute("data-borrow-decision");
        let note = "";
        if (decision === "reject") {
          const entered = window.prompt("Optional reason for declining this borrow application:", "Hardware reserved for upcoming competition bench testing.");
          if (entered === null) return;
          note = entered;
        }
        try {
          const res = await API.reviewBorrowRequest(reqId, { decision, review_note: note });
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    });
  }

  window.addEventListener("popstate", (e) => {
    const ctx = (e.state && e.state.context) || detectInitialContext();
    const tab = (e.state && e.state.tab) || detectInitialTab(ctx);
    switchContext(ctx, tab, false);
  });

  window.addEventListener("hashchange", () => checkDeepLinkProfile());
  window.addEventListener("avartan-pwa-change", () => {
    if (state.bootstrap && !document.querySelector(".modal-backdrop:not(.hidden)")) {
      render();
    }
  });

  // Boot
  if (window.history && window.history.replaceState && !window.history.state) {
    try {
      window.history.replaceState({ context: state.context, tab: state.tab }, "");
    } catch (_) {}
  }
  applyTheme(state.context);
  loadAllAndRender();
})(window);
