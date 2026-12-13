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

  const CLUB_IMAGES = {
    saosc: "/static/images/club-saosc.jpg",
    lakshya: "/static/images/club-lakshya.jpg",
    parallax: "/static/images/club-parallax.jpg",
  };

  function detectInitialContext() {
    const injected = global.__INITIAL_HOST_CLUB__;
    if (["saosc", "lakshya", "parallax"].includes(injected)) return injected;
    const seg = (window.location.pathname || "/").replace(/^\/+/, "").split("/")[0].toLowerCase();
    if (["saosc", "lakshya", "parallax"].includes(seg)) return seg;
    return "hub";
  }

  const state = {
    context: detectInitialContext(), // 'hub' | 'saosc' | 'lakshya' | 'parallax'
    tab: "overview",
    invSubtab: "catalog",
    invSearch: "",
    invCategory: "all",
    galleryFilter: "All",
    eventFilter: "All",
    memberSearch: "",
    alumniSubtab: "honours", // 'honours' | 'jobs' | 'rd' | 'workshops'
    jobFilter: "All",
    noDuesQuery: "",
    bootstrap: null,
    hubData: null,
    hubContributors: null,
    alumniPortalData: null,
    clubData: null,
    govData: null,
    noDuesData: null,
    viewerInstance: null,
    viewerModel: "turbofan",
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
      hub: "Avartan — Dept. of Aeronautical Engineering, SIT",
      saosc: "SAOSC · saosc.avartan.in — Open-Source Drones & RC Lab",
      lakshya: "Srinivas Lakshya Innovation Centre · lakshya.avartan.in",
      parallax: "Aero Parallax · parallax.avartan.in — AR/VR in Aerospace",
    };
    document.title = titles[ctx] || titles.hub;
  }

  async function switchContext(newCtx, newTab = "overview", pushUrl = true) {
    destroyViewer();
    state.context = newCtx;
    state.tab = newTab;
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
        window.history.pushState({ context: newCtx, tab: newTab }, "", targetPath);
      } catch (_) {}
    }
    await loadAllAndRender();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function switchTab(newTab) {
    destroyViewer();
    state.tab = newTab;
    if (newTab === "governance") {
      await loadGovernance();
    } else if (state.context === "hub" && newTab === "contributors" && !state.hubContributors) {
      try {
        const res = await API.contributors();
        state.hubContributors = res.contributors || [];
      } catch (err) {
        UI.showToast(err.message, "error");
      }
    } else if (state.context === "hub" && newTab === "alumni") {
      try {
        state.alumniPortalData = await API.alumniPortal();
      } catch (err) {
        UI.showToast(err.message, "error");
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

  async function loadAllAndRender() {
    try {
      state.bootstrap = await API.bootstrap(state.context);
      if (state.context === "hub") {
        state.hubData = await API.hubOverview();
        state.clubData = null;
        if (state.tab === "contributors") {
          state.hubContributors = (await API.contributors()).contributors || [];
        } else if (state.tab === "alumni") {
          state.alumniPortalData = await API.alumniPortal();
        }
      } else {
        state.clubData = await API.clubDetail(state.context);
        state.hubData = null;
      }
      if (state.tab === "governance") {
        await loadGovernance();
      }
      render();
      checkDeepLinkProfile();
    } catch (err) {
      UI.showToast(err.message, "error");
    }
  }

  let deepLinkHandledHash = "";
  async function checkDeepLinkProfile() {
    const hash = window.location.hash || "";
    if (!hash.startsWith("#profile/") || hash === deepLinkHandledHash) return;
    deepLinkHandledHash = hash;
    const key = decodeURIComponent(hash.slice("#profile/".length));
    if (!key) return;
    try {
      const data = await API.contributorDossier(key);
      UI.openRecruiterDossierModal(data.dossier);
    } catch (err) {
      UI.showToast(err.message, "error");
    }
  }

  function heroOrbitSVG() {
    return `
      <svg class="hero-orbit-ring" viewBox="0 0 400 400" fill="none" aria-hidden="true">
        <circle cx="200" cy="200" r="185" stroke="white" stroke-width="1" stroke-dasharray="4 8"/>
        <ellipse cx="200" cy="200" rx="175" ry="72" transform="rotate(-24 200 200)" stroke="#7DD3FC" stroke-width="1.2"/>
        <ellipse cx="200" cy="200" rx="150" ry="56" transform="rotate(26 200 200)" stroke="#FDE68A" stroke-width="1"/>
        <circle cx="348" cy="134" r="4" fill="#7DD3FC"/>
      </svg>`;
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

  function svgAwardIcon() {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>`;
  }

  function svgLockIcon() {
    return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
  }

  // ---------------------------------------------------------------------------
  // Top Subdomain Bar & Minimalist Account Header
  // ---------------------------------------------------------------------------
  function renderTopBar() {
    const user = state.bootstrap.user;
    const subdomains = [
      { key: "hub", label: "avartan.in", dot: "#1E3A5F" },
      { key: "saosc", label: "saosc.avartan.in", dot: "#0F766E" },
      { key: "lakshya", label: "lakshya.avartan.in", dot: "#B45309" },
      { key: "parallax", label: "parallax.avartan.in", dot: "#4338CA" },
    ];

    return `
      <div class="subdomain-bar">
        <div class="container subdomain-bar-inner">
          <div class="subdomain-tabs">
            <span class="subdomain-label">Domains</span>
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
              user
                ? `<button type="button" class="account-trigger" id="btn-open-account" aria-label="Account menu">
                    <span class="account-monogram">${esc(userMonogram(user.full_name))}</span>
                    <span>${esc(user.full_name)}</span>
                    <span class="account-role-dot">${esc(user.global_role)}</span>
                  </button>`
                : `<button type="button" class="account-signin-link" id="btn-open-auth">Sign in</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderHeader() {
    const user = state.bootstrap.user;
    const isHub = state.context === "hub";
    const club = state.clubData ? state.clubData.club : null;

    const brandName = isHub ? "Avartan" : club.short_name;
    const brandSub = isHub
      ? "Orbital Cycle of Flight & Mentorship · Dept. of Aeronautical Engg., SIT"
      : `${club.name} · ${club.subdomain}`;

    let navItems = [];
    if (isHub) {
      navItems = [
        { id: "overview", label: "Department Hub" },
        { id: "alumni", label: "Alumni Portal" },
        { id: "contributors", label: "Contributors & Talent" },
        { id: "apply", label: "Apply to Clubs" },
      ];
    } else {
      const vaultLabel =
        club.requires_vault_login
          ? state.clubData.inventory.locked
            ? "Lab Vault (Login)"
            : "Lab Vault (Unlocked)"
          : "XR Inventory & QR";
      navItems = [
        { id: "overview", label: "About Us" },
        { id: "whatwedo", label: "What We Do" },
        { id: "workshops", label: "Workshops & Competitions" },
        { id: "members", label: "Associated Members" },
        { id: "inventory", label: vaultLabel },
        { id: "alumni", label: "Alumni (₹0)" },
      ];
    }

    if (userCanGovern(user)) {
      navItems.push({ id: "governance", label: user.global_role === "hod" ? "HOD Center" : "Governance" });
    }

    return `
      <header class="site-header">
        <div class="container header-inner">
          <div class="brand-lockup" data-switch-ctx="${isHub ? "hub" : state.context}">
            <div class="brand-crest" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(-28 12 12)"/>
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(28 12 12)" opacity="0.5"/>
                <circle cx="12" cy="12" r="2" fill="currentColor"/>
              </svg>
            </div>
            <div>
              <h2 class="brand-title">${esc(brandName)}${isHub ? `<span class="brand-sanskrit">आवर्तन</span>` : ""}</h2>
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
    const clubBadges = (m.memberships || [])
      .map(
        (mb) =>
          `<span class="badge badge-slate" style="border-color:${esc(mb.accent_color)}55;color:${esc(mb.accent_color)};">${esc(mb.club_short_name)} · ${esc(mb.club_role.replace("_", " "))}</span>`
      )
      .join("");
    const profileKey = m.usn || m.id;
    return `
      <div class="member-card reveal" style="--delay:${(idx % 6) * 55}ms">
        <div>
          <div class="member-head">
            ${UI.avatarHtml(m.full_name, m.avatar_url)}
            <div>
              <strong style="display:block;font-size:1.02rem;line-height:1.2;">${esc(m.full_name)}</strong>
              <div class="mono" style="font-size:0.74rem;color:var(--ink-subtle);margin-top:2px;">
                ${m.usn ? esc(m.usn) : esc(m.global_role.toUpperCase())}${m.batch_year ? ` · Batch ${esc(m.batch_year)}` : ""}
              </div>
              <div style="margin-top:5px;display:flex;gap:5px;flex-wrap:wrap;">${clubBadges}</div>
            </div>
          </div>
          <p style="margin:11px 0 8px;font-size:0.84rem;color:var(--ink);font-weight:600;line-height:1.4;">${esc(m.recruiter_headline || m.company_or_title)}</p>
          ${
            (m.skills_list || []).length
              ? `<div class="chip-row" style="margin-top:0;margin-bottom:10px;">
                  ${m.skills_list.slice(0, 4).map((s) => `<span class="chip">${esc(s)}</span>`).join("")}
                </div>`
              : ""
          }
          ${
            topContrib
              ? `<div class="contribution-preview">
                  <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:2px;">
                    <span style="font-size:0.7rem;font-weight:700;text-transform:uppercase;color:var(--accent-dark);">Featured Verified Work</span>
                    <span class="badge badge-green" style="font-size:0.66rem;padding:1px 7px;">${esc(topContrib.impact_metric)}</span>
                  </div>
                  <strong style="display:block;font-size:0.82rem;">${esc(topContrib.title)}</strong>
                </div>`
              : ""
          }
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--border);padding-top:12px;">
          ${UI.socialLinksHtml(m)}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span style="font-size:0.75rem;color:var(--ink-subtle);"><strong>${m.contributions_count || 0}</strong> HOD-verified record(s)</span>
            <button type="button" class="btn btn-primary btn-xs" data-open-dossier="${esc(profileKey)}">Recruiter Portfolio &rarr;</button>
          </div>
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
          <div class="section-kicker">VISUAL SHOWCASE FOR RECRUITERS &amp; ALUMNI</div>
          <h2 class="section-title">Lab Spaces, Sensors, Workshops &amp; Team Gallery</h2>
          <p class="section-desc">Real equipment, student teams, and hands-on laboratory highlights—click any photo to inspect full screen.</p>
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
  // HUB VIEWS (avartan.in)
  // ---------------------------------------------------------------------------
  function renderHubHero() {
    const inst = state.bootstrap.institution;
    const stats = state.bootstrap.stats;
    return `
      <section class="hero">
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Avartan · ${esc(inst.college)}</div>
            <h1>Orbital Cycle of <span class="hero-accent-word">Aeronautical Discovery</span> &amp; Mentorship</h1>
            <p>
              Unified departmental platform for <strong>${esc(inst.department)}</strong> uniting <strong>SAOSC</strong>, <strong>Srinivas Lakshya Innovation Centre</strong>, and <strong>Aero Parallax</strong>—verified student portfolios, serialized hardware vaults, and non-monetary alumni mentorship.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" data-tab="alumni">Alumni Portal</button>
              <button type="button" class="btn btn-hero-ghost" data-tab="contributors">Recruiter Portfolios</button>
              <button type="button" class="btn btn-hero-ghost" data-switch-ctx="saosc" data-open-tab="inventory">SAOSC Vault</button>
            </div>
          </div>
          <div class="hero-visual">
            <div class="hero-photo-frame">
              <img src="/static/images/hero-avartan.jpg" alt="Avartan Aerospace Engineering Labs, SIT Mangaluru" />
            </div>
            <div class="hero-meta-panel">
              <div class="hero-meta-title">Departmental Overview</div>
              <div class="hero-meta-row"><span>Head of Department</span><strong>${esc(inst.hod)}</strong></div>
              <div class="hero-meta-row"><span>Subdomain Centers</span><strong>${stats.clubs_count} Specialized Labs</strong></div>
              <div class="hero-meta-row"><span>Alumni Policy</span><strong>Non-Monetary (₹0)</strong></div>
              <div class="hero-meta-row"><span>Open Lab Needs</span><strong>${stats.open_alumni_needs} Active</strong></div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderHubOverview() {
    const stats = state.bootstrap.stats;
    const clubs = state.bootstrap.clubs;
    const posts = state.hubData.progress_posts;
    const upcoming = state.hubData.alumni.upcoming_sessions;
    const contributors = state.hubData.featured_contributors || [];
    const flyers = state.hubData.events_media || [];
    const gallery = state.hubData.gallery_preview || [];

    return `
      ${renderHubHero()}
      <div class="container page-body page-transition">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Active Subdomain Labs</div>
            <div class="kpi-value">${stats.clubs_count}</div>
            <div class="kpi-sub">SAOSC · Lakshya · Aero Parallax</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Selected Student Members</div>
            <div class="kpi-value">${stats.selected_members}</div>
            <div class="kpi-sub">HOD-verified recruiter portfolios</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Serialized Lab Hardware</div>
            <div class="kpi-value">${stats.tracked_components}</div>
            <div class="kpi-sub">Login-protected vaults &amp; QR tags</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Alumni Workshops &amp; Talks</div>
            <div class="kpi-value">${stats.alumni_sessions}</div>
            <div class="kpi-sub">100% knowledge · zero financial fees</div>
          </div>
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">UNIFIED SUBDOMAIN NETWORK</div>
            <h2 class="section-title">Three Specialized Aerospace Labs</h2>
            <p class="section-desc">Each center hosts its own About Us, What We Do, Workshops &amp; Brochures, Associated Members showcase, and hardware vault.</p>
          </div>
        </div>

        <div class="grid-3">
          ${clubs
            .map(
              (c, idx) => `
            <div class="card card-hover club-card reveal" style="--delay:${idx * 70}ms">
              <div class="club-card-media">
                <img src="${CLUB_IMAGES[c.slug] || "/static/images/hero-avartan.jpg"}" alt="${esc(c.name)}" />
                <span class="club-media-badge">${esc(c.subdomain)}</span>
                <span class="club-media-loc">${esc(c.location)}</span>
              </div>
              <div class="club-card-body">
                <div>
                  <h3>${esc(c.name)}</h3>
                  <p>${esc(c.description)}</p>
                  <div class="chip-row">
                    ${c.focus_list.slice(0, 4).map((f) => `<span class="chip">${esc(f)}</span>`).join("")}
                  </div>
                </div>
                <div>
                  <div style="margin-bottom:10px;">${UI.socialLinksHtml(c)}</div>
                  <div class="club-metrics">
                    <div><strong>${c.member_count}</strong><span>Selected Roster</span></div>
                    <div><strong>${c.asset_count}</strong><span>Tracked Assets</span></div>
                    <div><strong>${c.open_needs}</strong><span>Alumni Needs</span></div>
                  </div>
                  <div style="margin-top:12px;">
                    <button type="button" class="btn btn-secondary btn-sm" style="width:100%;" data-switch-ctx="${esc(c.slug)}">Open ${esc(c.short_name)} &rarr;</button>
                  </div>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">RECRUITER-READY ECOSYSTEM</div>
            <h2 class="section-title">Verified Associated Members &amp; Student Talent</h2>
            <p class="section-desc">Students and alumni highlight HOD-verified club projects, competition awards, and lab stewardship—with shareable links and LinkedIn/Instagram profiles for recruiters.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-tab="contributors">Browse All Contributors &rarr;</button>
        </div>

        <div class="member-grid">
          ${contributors.slice(0, 3).map((m, idx) => renderMemberCard(m, idx)).join("")}
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">WORKSHOPS, COMPETITIONS &amp; BROCHURES</div>
            <h2 class="section-title">Recent Flyers, Posters &amp; Competition Wins</h2>
            <p class="section-desc">Highlights from hands-on technical camps, inter-college drone challenges, and sounding rocketry symposia.</p>
          </div>
        </div>

        <div class="flyer-grid">
          ${flyers.slice(0, 3).map((ev, idx) => renderFlyerCard(ev, idx)).join("")}
        </div>

        ${renderGallerySection(gallery, "hub", false)}

        <div class="section-header">
          <div>
            <div class="section-kicker">RETURNING FULL CIRCLE</div>
            <h2 class="section-title">Alumni Knowledge &amp; Workshop Circle</h2>
            <p class="section-desc">Strictly non-monetary alumni involvement through workshops, tech talks, and design reviews.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-tab="alumni">Open Full Alumni Portal &rarr;</button>
        </div>

        ${renderNonMonetaryBanner("hub")}

        <div class="grid-2">
          <div class="card">
            <h3 style="margin:0 0 12px;font-size:1.08rem;">Live Lab Progress Feed (All 3 Subdomains)</h3>
            ${posts
              .slice(0, 5)
              .map(
                (p) => `
              <div class="feed-item">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span class="badge badge-slate" style="border-color:${esc(p.accent_color)}55;color:${esc(p.accent_color)}">${esc(p.club_short_name)}</span>
                    <span class="chip">${esc(p.category)}</span>
                  </div>
                  ${p.metrics_badge ? `<span class="badge badge-green">${esc(p.metrics_badge)}</span>` : ""}
                </div>
                <strong style="font-size:0.95rem;">${esc(p.title)}</strong>
                <p style="margin:4px 0 0;font-size:0.84rem;color:var(--ink-muted);">${esc(p.summary)}</p>
              </div>`
              )
              .join("")}
          </div>

          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <h3 style="margin:0;font-size:1.08rem;">Upcoming Approved Alumni Sessions</h3>
              <button type="button" class="btn btn-primary btn-xs" id="btn-hub-propose-alumni">+ Propose Session</button>
            </div>
            ${
              upcoming.length
                ? upcoming
                    .map(
                      (s) => `
                  <div class="feed-item">
                    <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:5px;">
                      <span class="badge badge-blue">${esc(s.contribution_type)}</span>
                      <span class="mono" style="font-size:0.78rem;color:var(--ink-subtle);">${esc(s.proposed_date)}</span>
                    </div>
                    <strong style="display:block;font-size:0.95rem;">${esc(s.title)}</strong>
                    <div style="font-size:0.82rem;color:var(--ink-muted);margin:3px 0 9px;">
                      By <strong>${esc(s.alumni_name)}</strong> (${esc(s.alumni_org)}${s.alumni_batch ? ` · Batch ${s.alumni_batch}` : ""}) · ${esc(s.delivery_mode)}
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span class="chip">${esc(s.club_short_name)} · ${s.registered_count}/${s.max_seats} seats</span>
                      ${
                        s.is_registered
                          ? `<span class="badge badge-green">Registered</span>`
                          : `<button type="button" class="btn btn-secondary btn-xs" data-rsvp-session="${s.id}">RSVP Free Seat</button>`
                      }
                    </div>
                  </div>`
                    )
                    .join("")
                : `<div class="empty-state">No upcoming sessions scheduled yet.</div>`
            }
            ${
              (state.hubData.alumni.expertise_needs || []).filter((n) => n.status === "open").length
                ? `<div style="margin-top:18px;padding-top:16px;border-top:1px dashed var(--border-strong);">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                      <span class="section-kicker" style="margin:0;">OPEN LAB NEEDS SEEKING ALUMNI</span>
                      <button type="button" class="btn btn-secondary btn-xs" data-tab="alumni">View All &rarr;</button>
                    </div>
                    ${(state.hubData.alumni.expertise_needs || [])
                      .filter((n) => n.status === "open")
                      .slice(0, 3)
                      .map(
                        (n) => `
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
                        <div>
                          <span class="badge badge-slate" style="color:${esc(n.accent_color)};margin-right:6px;">${esc(n.club_short_name)}</span>
                          <strong style="font-size:0.86rem;">${esc(n.title)}</strong>
                        </div>
                        <button type="button" class="btn btn-primary btn-xs" data-volunteer-need="${n.id}">Volunteer</button>
                      </div>`
                      )
                      .join("")}
                  </div>`
                : ""
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderHubContributorsView() {
    const all = state.hubContributors || state.hubData.featured_contributors || [];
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
      <div class="container page-body page-transition">
        <div class="charter-banner" style="background:linear-gradient(125deg, #07152e 0%, #102a56 60%, #1b386b 100%);">
          <div class="charter-content">
            <span class="charter-badge">HOD-Verified Recruiter Ecosystem · SIT Aeronautical Engineering</span>
            <h3>Showcase Verified Club Engineering Work Directly to Recruiters</h3>
            <p>
              Every student and alumnus associated with <strong>SAOSC</strong>, <strong>Srinivas Lakshya</strong>, or <strong>Aero Parallax</strong> builds a department-verified portfolio highlighting real drones flown, rockets tested, workshops led, and sensors engineered—complete with a shareable resume link, PDF verification dossier, LinkedIn, and Instagram.
            </p>
          </div>
          <div class="charter-media">
            <img src="/static/images/gallery-workshop-flight.jpg" alt="SIT Aeronautical engineering students" />
          </div>
        </div>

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
          <span class="charter-badge">Zero Financial Solicitation · 100% Knowledge &amp; Mentorship</span>
          <h3>Return Full Circle: Share Your Expertise with SIT Aeronautical Clubs</h3>
          <p>
            Avartan does <strong>not</strong> seek or accept monetary donations. Alumni elevate SAOSC, Srinivas Lakshya, and Aero Parallax exclusively through hands-on workshops, technical talks, project design reviews, and pre-competition guidance.
          </p>
          <div class="charter-pillars">
            <span class="charter-pillar">Career &amp; Internship Openings</span>
            <span class="charter-pillar">R&amp;D with Dr. Praveen Shenoy</span>
            <span class="charter-pillar">Workshops &amp; Tech Talks</span>
            <span class="charter-pillar">Avartan Orbital Honours</span>
          </div>
          <div class="toolbar-group" style="margin-top:8px;">
            <button type="button" class="btn btn-hero" data-open-alumni-proposal="${esc(targetClub)}">Propose Workshop / Tech Talk</button>
            ${
              targetClub === "hub"
                ? `<button type="button" class="btn btn-hero-ghost" data-tab="alumni">Enter Exclusive Alumni Portal &rarr;</button>`
                : `<button type="button" class="btn btn-hero-ghost" data-switch-hub-tab="alumni">Open Main Alumni Portal (Jobs · R&amp;D · Honours) &rarr;</button>`
            }
          </div>
        </div>
        <div class="charter-media">
          <img src="/static/images/alumni-circle.jpg" alt="Aerospace blueprints and mentorship craft" loading="lazy" />
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // EXCLUSIVE MAIN-DOMAIN ALUMNI PORTAL (avartan.in ONLY!)
  // Pillars: 1) Orbital Honour Wall  2) Career & Internship Board
  //          3) Direct R&D Desk (Dr. Praveen Shenoy)  4) Workshops (₹0)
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
    const fac = data.faculty_incharge;

    let pillarHtml = "";
    if (state.alumniSubtab === "honours") {
      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">PRATYAVARTAN HONOURS · RECOGNITION WITHOUT MONETARY GIFTS</div>
            <h2 class="section-title">Avartan Orbital Honour Wall</h2>
            <p class="section-desc">Alumni who return full circle with workshops, job/internship referrals, or R&amp;D collaborations earn tiered aerospace honours and official HOD-signed digital citations shareable on LinkedIn.</p>
          </div>
          ${isHod ? `<button type="button" class="btn btn-primary btn-sm" id="btn-confer-honor">+ Confer HOD Distinction Citation</button>` : ""}
        </div>

        <div class="grid-4 kpi-grid" style="margin-bottom:24px;">
          ${tiers
            .map(
              (t) => `
            <div class="kpi-card">
              <div style="margin-bottom:6px;"><span class="tier-seal ${esc(t.key)}">${esc(t.name)}</span></div>
              <div class="mono" style="font-size:0.76rem;color:var(--accent-dark);font-weight:700;margin-bottom:4px;">${esc(t.points)}</div>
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
                    return `
                  <div class="honour-card tier-${esc(h.tier_key)} reveal" style="--delay:${idx * 50}ms">
                    <div>
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px;">
                        <span class="tier-seal ${esc(h.tier_key)}">${svgAwardIcon()} ${esc(h.tier)}</span>
                        <span class="mono" style="font-size:0.73rem;color:var(--ink-subtle);">${h.impact_score} pts</span>
                      </div>
                      <div class="member-head" style="margin-bottom:12px;">
                        ${UI.avatarHtml(h.name, h.avatar_url)}
                        <div>
                          <strong style="display:block;font-size:1.02rem;color:var(--ink);">${esc(h.name)}</strong>
                          <div style="font-size:0.8rem;color:var(--ink-muted);">${esc(h.organization)}</div>
                          ${h.batch_year ? `<div class="mono" style="font-size:0.71rem;color:var(--ink-subtle);">Batch of ${esc(h.batch_year)}</div>` : ""}
                        </div>
                      </div>
                      <div class="chip-row" style="margin-bottom:12px;">
                        <span class="chip mono">${h.workshops_count} Workshops</span>
                        <span class="chip mono">${h.jobs_count} Careers</span>
                        <span class="chip mono">${h.rd_count} R&amp;D</span>
                      </div>
                      <p style="margin:0;font-size:0.83rem;line-height:1.58;color:var(--ink-muted);">${esc(h.citation_note)}</p>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:10px;padding-top:14px;border-top:1px solid var(--border);">
                      ${UI.socialLinksHtml(h)}
                      <button type="button" class="btn btn-secondary btn-sm" style="width:100%;" data-open-citation="${esc(h.email)}">Official Citation &amp; LinkedIn Badge</button>
                    </div>
                  </div>`;
                  })
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">Alumni contributing workshops, career openings, or R&amp;D collaborations are automatically honoured here.</div>`
          }
        </div>
      `;
    } else if (state.alumniSubtab === "jobs") {
      const types = ["All", "Full-Time", "Internship", "Direct Alumni Referral", "Project Fellowship"];
      const filteredJobs = jobs.filter((j) => state.jobFilter === "All" || j.role_type === state.jobFilter);
      pillarHtml = `
        <div class="section-header">
          <div>
            <div class="section-kicker">CAREERS, INTERNSHIPS &amp; ALUMNI REFERRALS</div>
            <h2 class="section-title">Alumni Job &amp; Internship Board</h2>
            <p class="section-desc">SIT alumni share open roles and direct referrals; students apply directly with their HOD-verified Avartan Recruiter Portfolio linked via USN.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-post-alumni-job">+ Post Job / Internship Opening</button>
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
                  .map(
                    (j, idx) => `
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
                    <div style="font-size:0.86rem;font-weight:700;color:var(--accent-dark);margin-bottom:8px;">${esc(j.company)} · ${esc(j.location_mode)}</div>
                    <p style="margin:0 0 10px;font-size:0.85rem;color:var(--ink-muted);">${esc(j.description)}</p>
                    <div class="chip-row" style="margin-bottom:10px;">
                      <span class="chip">${esc(j.experience_level)}</span>
                      ${(j.skills_list || []).slice(0, 5).map((s) => `<span class="chip">${esc(s)}</span>`).join("")}
                    </div>
                    <div style="font-size:0.8rem;color:var(--ink-subtle);">
                      Shared by <strong>${esc(j.alumni_name)}</strong> ${j.alumni_batch ? `(Batch ${j.alumni_batch})` : ""} · Apply via: <span class="mono">${esc(j.application_target)}</span>
                    </div>
                    ${
                      (j.applicants || []).length
                        ? `<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--surface-alt);border:1px solid var(--border);">
                            <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;color:var(--ink-subtle);margin-bottom:6px;">Interested SIT Students (${j.applicants.length}) — Click USN for Verified Portfolio</div>
                            ${j.applicants
                              .map(
                                (a) => `
                              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;font-size:0.8rem;">
                                <span><strong>${esc(a.student_name)}</strong> (<span class="mono">${esc(a.usn)}</span>)</span>
                                <button type="button" class="btn btn-secondary btn-xs" data-open-dossier="${esc(a.usn)}">Verified Portfolio &rarr;</button>
                              </div>`
                              )
                              .join("")}
                          </div>`
                        : ""
                    }
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;">
                    <span style="font-size:0.78rem;color:var(--ink-subtle);"><strong>${j.interest_count}</strong> student(s) expressed interest</span>
                    <div class="toolbar-group">
                      ${
                        j.status === "open"
                          ? j.has_applied
                            ? `<span class="badge badge-green">Portfolio Shared</span>`
                            : `<button type="button" class="btn btn-primary btn-xs" data-apply-job="${j.id}">Apply with Verified Portfolio</button>`
                          : ""
                      }
                      ${
                        isHod || (user && user.email.toLowerCase() === j.alumni_email.toLowerCase())
                          ? `<button type="button" class="btn btn-secondary btn-xs" data-toggle-job="${j.id}" data-next="${j.status === "open" ? "closed" : "open"}">${j.status === "open" ? "Close" : "Reopen"}</button>`
                          : ""
                      }
                    </div>
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No openings match this filter yet. Alumni can post a role above!</div>`
          }
        </div>
      `;
    } else if (state.alumniSubtab === "rd") {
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
            <div class="section-kicker" style="margin-bottom:6px;">Direct R&amp;D &amp; Academic Collaboration Desk</div>
            <h3 style="margin:0 0 6px;color:var(--ink);font-size:1.25rem;">Faculty In-Charge — ${esc(fac.name)}</h3>
            <p style="margin:0;color:var(--ink-muted);font-size:0.88rem;max-width:660px;line-height:1.58;">
              <strong style="color:var(--ink);">${esc(fac.title)}</strong> · ${esc(fac.department)}.<br/>
              Propose joint aerospace prototypes, industry capstones, testing partnerships, MoUs, or co-authored papers with SIT Mangaluru.
            </p>
            <div class="mono" style="font-size:0.76rem;color:var(--accent);margin-top:10px;">Direct Desk: ${esc(fac.email)}</div>
          </div>
          <div>
            <button type="button" class="btn btn-primary" id="btn-propose-rd">+ Propose R&amp;D Collaboration</button>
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
                          <strong>Dr. Praveen Shenoy (Faculty In-Charge):</strong> ${esc(r.faculty_response)}
                        </div>`
                      : ""
                  }
                  ${
                    isHod && r.status !== "completed" && r.status !== "declined"
                      ? `<div class="toolbar-group" style="padding-top:8px;border-top:1px solid var(--border);">
                          ${r.status === "pending_review" ? `<button type="button" class="btn btn-secondary btn-xs" data-review-rd="${r.id}" data-decision="discussion_scheduled">Schedule Call</button>` : ""}
                          ${r.status !== "active_collab" ? `<button type="button" class="btn btn-success btn-xs" data-review-rd="${r.id}" data-decision="active_collab">Activate Collaboration</button>` : `<button type="button" class="btn btn-primary btn-xs" data-review-rd="${r.id}" data-decision="completed">Mark Completed</button>`}
                        </div>`
                      : ""
                  }
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">No R&amp;D collaboration proposals yet. Click above to connect directly with Dr. Praveen Shenoy.</div>`
          }
        </div>
      `;
    } else {
      pillarHtml = renderAlumniView(data.workshops, "hub", false, isHod, true);
    }

    return `
      <section class="hero">
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Main-Domain Alumni Portal · avartan.in</div>
            <h1>Avartan <span class="hero-accent-word">Alumni Portal</span> — Careers, R&amp;D &amp; Honours</h1>
            <p>
              Exclusively on the main departmental domain for SIT Aeronautical alumni to share job &amp; internship roles, collaborate directly with <strong>Dr. Praveen Shenoy</strong> on R&amp;D, conduct workshops, and receive official <strong>Avartan Honours</strong>—strictly without monetary solicitation.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" id="btn-hero-post-job">+ Post Opening</button>
              <button type="button" class="btn btn-hero-ghost" id="btn-hero-propose-rd">Propose R&amp;D</button>
              <button type="button" class="btn btn-hero-ghost" data-open-alumni-proposal="hub">Propose Workshop (₹0)</button>
            </div>
          </div>
          <div class="hero-visual">
            <div class="hero-photo-frame">
              <img src="/static/images/alumni-circle.jpg" alt="SIT Aeronautical Alumni Mentorship & R&D Circle" />
            </div>
            <div class="hero-meta-panel">
              <div class="hero-meta-title">Zero-Fee Alumni Charter</div>
              <div class="hero-meta-row"><span>Honoured Alumni</span><strong>${honours.length} Fellows</strong></div>
              <div class="hero-meta-row"><span>Open Career Roles</span><strong>${jobs.filter((j) => j.status === "open").length} Active</strong></div>
              <div class="hero-meta-row"><span>SIT R&amp;D Collabs</span><strong>${rds.length} Active / Proposed</strong></div>
              <div class="hero-meta-row"><span>Faculty In-Charge</span><strong>Dr. Praveen Shenoy</strong></div>
            </div>
          </div>
        </div>
      </section>

      <div class="container page-body page-transition">
        <div class="portal-pillar-tabs">
          <button type="button" class="portal-pillar-btn ${state.alumniSubtab === "honours" ? "active" : ""}" data-alumni-subtab="honours">
            <strong>${svgAwardIcon()} Orbital Honour Wall (${honours.length})</strong>
            <span>4 Aerospace Tiers &amp; LinkedIn Citations</span>
          </button>
          <button type="button" class="portal-pillar-btn ${state.alumniSubtab === "jobs" ? "active" : ""}" data-alumni-subtab="jobs">
            <strong>Career &amp; Internships (${jobs.filter((j) => j.status === "open").length})</strong>
            <span>Alumni Openings &amp; Direct Referrals</span>
          </button>
          <button type="button" class="portal-pillar-btn ${state.alumniSubtab === "rd" ? "active" : ""}" data-alumni-subtab="rd">
            <strong>R&amp;D &amp; SIT Collabs (${rds.length})</strong>
            <span>Direct Desk to Dr. Praveen Shenoy</span>
          </button>
          <button type="button" class="portal-pillar-btn ${state.alumniSubtab === "workshops" ? "active" : ""}" data-alumni-subtab="workshops">
            <strong>Workshops &amp; Talks (${(data.workshops.upcoming_sessions || []).length})</strong>
            <span>Zero-Fee Technical Sessions &amp; Needs</span>
          </button>
        </div>

        ${pillarHtml}
      </div>
    `;
  }

  function renderAlumniView(alumniData, targetClub, canPostNeed, canApprove, embedded = false) {
    const needs = alumniData.expertise_needs || [];
    const upcoming = alumniData.upcoming_sessions || [];
    const pending = alumniData.pending_proposals || [];
    const impact = alumniData.impact_wall || [];

    const inner = `
        ${embedded ? "" : renderNonMonetaryBanner(targetClub)}

        <div class="section-header">
          <div>
            <div class="section-kicker">PULL-BASED MENTORSHIP REQUESTS</div>
            <h2 class="section-title">Lab Expertise Needs Board</h2>
            <p class="section-desc">Concrete non-monetary areas where our student clubs want alumni guidance right now. Volunteer with one click.</p>
          </div>
          ${canPostNeed && targetClub !== "hub" ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-post-need">+ Post Lab Expertise Need</button>` : ""}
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
                      <span class="badge badge-slate" style="color:${esc(n.accent_color)}">${esc(n.club_short_name)}</span>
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
                        ? `<span style="font-size:0.78rem;color:var(--ink-subtle);">No funding required</span>
                           <button type="button" class="btn btn-primary btn-xs" data-volunteer-need="${n.id}">Volunteer to Conduct</button>`
                        : `<span style="font-size:0.8rem;color:var(--emerald);font-weight:700;">Matched: ${esc(n.matched_alumni_name)}</span>`
                    }
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">No open expertise requests for this filter yet.</div>`
          }
        </div>

        <div class="section-header">
          <div>
            <h2 class="section-title">Upcoming Approved Workshops &amp; Tech Talks</h2>
            <p class="section-desc">Approved by Dr. Praveen Shenoy / Faculty Coordinators and open for free student seat registration.</p>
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
                    <span class="badge badge-green">Free · Non-Monetary</span>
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
                      ${s.is_registered ? `<span class="badge badge-green">Seat Confirmed</span>` : `<button type="button" class="btn btn-primary btn-xs" data-rsvp-session="${s.id}">RSVP Seat</button>`}
                    </div>
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">No upcoming approved sessions yet. Propose one above!</div>`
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
            <p class="section-desc">Recognizing SIT Aeronautical alumni who gave back through workshops, tech talks, and pre-competition reviews.</p>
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
    const clubs = state.bootstrap.clubs;
    const user = state.bootstrap.user;
    return `
      <div class="container page-body page-transition">
        <div class="section-header">
          <div>
            <div class="section-kicker">CURATED MERIT-BASED INDUCTION</div>
            <h2 class="section-title">Selective Club Induction — Apply to Join</h2>
            <p class="section-desc">Membership in SAOSC, Srinivas Lakshya Innovation Centre, and Aero Parallax is intentionally limited to a selected cohort approved by Club Leads and Faculty Coordinators.</p>
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:22px;">
          ${clubs
            .map(
              (c) => `
            <div class="card" style="border-top:3px solid ${esc(c.accent_color)}">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong>${esc(c.short_name)}</strong>
                ${c.recruitment_open ? `<span class="badge badge-green">Selection Open</span>` : `<span class="badge badge-slate">Closed</span>`}
              </div>
              <p style="margin:0;font-size:0.84rem;color:var(--ink-muted);">${esc(c.recruitment_note)}</p>
            </div>`
            )
            .join("")}
        </div>

        <div class="card" style="max-width:760px;">
          <h3 style="margin:0 0 12px;">Student Application Form</h3>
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
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>${esc(club.subdomain)} · Est. ${esc(club.founded_year)} · ${esc(club.location)}</div>
            <h1>${esc(club.name)}</h1>
            <p>${esc(club.description)}</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" data-tab="inventory">
                ${club.requires_vault_login ? (inventory.locked ? "Lab Vault Sign In" : "Open Hardware Vault") : "XR Inventory & QR"}
              </button>
              <button type="button" class="btn btn-hero-ghost" data-tab="workshops">Workshops &amp; Flyers (${(events_media || []).length})</button>
              <button type="button" class="btn btn-hero-ghost" data-tab="members">Members (${(associated_members || []).length})</button>
            </div>
          </div>
          <div class="hero-visual">
            <div class="hero-photo-frame">
              <img src="${bgImg}" alt="${esc(club.name)}" />
            </div>
            <div class="hero-meta-panel">
              <div class="hero-meta-title">${esc(club.short_name)} Specifications</div>
              <div class="hero-meta-row"><span>Associated Members</span><strong>${(associated_members || []).length} Contributors</strong></div>
              <div class="hero-meta-row"><span>Serialized Hardware</span><strong>${invSummary.total_serials || invSummary.total_units || 0} Units</strong></div>
              <div class="hero-meta-row"><span>Vault Access</span><strong>${inventory.locked ? "Authentication Required" : permissions.can_manage_inventory ? "Custodian / HOD" : "Authorized Member"}</strong></div>
              <div class="hero-meta-row"><span>Channels</span><strong>${club.instagram_url || club.linkedin_url ? "Instagram · LinkedIn" : "SIT Aero"}</strong></div>
            </div>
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
              <div style="font-size:0.75rem;text-transform:uppercase;color:var(--ink-subtle);font-weight:700;">Faculty Coordinator &amp; Head of Department</div>
              <strong>${esc(facultyLead ? facultyLead.full_name : "Dr. Praveen Shenoy")}</strong> — Professor, HOD &amp; Sole Faculty Coordinator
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
    const { club, permissions, club_specific, inventory, gallery_photos } = state.clubData;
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
            <div class="section-kicker">INTERACTIVE BROWSER WEBXR PREVIEW</div>
            <h2 class="section-title">Aero Parallax 3D Aerospace Studio</h2>
            <p class="section-desc">Drag to orbit 360°, toggle wireframe and airflow streamlines, and inspect models built for SIT aeronautical coursework.</p>
          </div>
        </div>
        <div class="viewer-card" style="margin-bottom:24px;">
          <div class="viewer-toolbar">
            <div class="toolbar-group">
              <button type="button" class="sub-pill ${state.viewerModel === "turbofan" ? "active" : ""}" data-3d-model="turbofan">Turbofan Cutaway</button>
              <button type="button" class="sub-pill ${state.viewerModel === "airfoil" ? "active" : ""}" data-3d-model="airfoil">NACA 2412 Airfoil</button>
              <button type="button" class="sub-pill ${state.viewerModel === "cubesat" ? "active" : ""}" data-3d-model="cubesat">1U CubeSat (× Lakshya)</button>
            </div>
            <div class="toolbar-group">
              <button type="button" class="sub-pill" id="btn-3d-wire">Toggle Wireframe</button>
              <button type="button" class="sub-pill" id="btn-3d-flow">Toggle Airflow</button>
              <button type="button" class="sub-pill" id="btn-3d-zoom-in">Zoom +</button>
              <button type="button" class="sub-pill" id="btn-3d-zoom-out">Zoom −</button>
            </div>
          </div>
          <div class="viewer-canvas-wrap">
            <canvas id="parallax-3d-canvas"></canvas>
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
      ${renderClubHero()}
      <div class="container page-body page-transition">
        ${pillarsHtml}
        ${workbenchHtml}
        ${renderGallerySection(gallery_photos, club.slug, permissions.is_club_member)}
      </div>
    `;
  }

  // Tab 3: WORKSHOPS & COMPETITIONS (with Flyers & Brochures Showcase + Upload!)
  function renderClubWorkshopsView() {
    const { club, events_media, alumni, permissions } = state.clubData;
    const filters = ["All", "Workshop", "Competition", "Flyer", "Brochure"];
    const filtered = (events_media || []).filter((e) => state.eventFilter === "All" || e.event_type === state.eventFilter);

    return `
      ${renderClubHero()}
      <div class="container page-body page-transition">
        <div class="section-header">
          <div>
            <div class="section-kicker">FLYERS, BROCHURES &amp; ACHIEVEMENTS</div>
            <h2 class="section-title">${esc(club.short_name)} Workshops, Competitions &amp; Brochures</h2>
            <p class="section-desc">Official event flyers, downloadable brochures, student training camps, and inter-college competition results—click any poster to inspect or print.</p>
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

        <div class="section-header">
          <div>
            <div class="section-kicker">UPCOMING ALUMNI-LED SESSIONS (₹0)</div>
            <h2 class="section-title">Upcoming Non-Monetary Alumni Workshops for ${esc(club.short_name)}</h2>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-tab="alumni">Full Alumni Workshop Portal &rarr;</button>
        </div>

        <div class="grid-2">
          ${
            (alumni.upcoming_sessions || []).length
              ? alumni.upcoming_sessions
                  .map(
                    (s) => `
                <div class="card">
                  <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;">
                    <span class="badge badge-blue">${esc(s.contribution_type)}</span>
                    <span class="badge badge-green">Free · Alumni-Led</span>
                  </div>
                  <h3 style="margin:4px 0 6px;font-size:1.05rem;">${esc(s.title)}</h3>
                  <p style="margin:0 0 10px;font-size:0.86rem;color:var(--ink-muted);">${esc(s.abstract)}</p>
                  <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;">
                    <span class="mono" style="font-size:0.78rem;">${esc(s.proposed_date)} · ${esc(s.delivery_mode)}</span>
                    ${s.is_registered ? `<span class="badge badge-green">Registered</span>` : `<button type="button" class="btn btn-primary btn-xs" data-rsvp-session="${s.id}">RSVP Seat</button>`}
                  </div>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state" style="grid-column:1/-1;">Alumni can propose a free hands-on workshop anytime via the Alumni tab.</div>`
          }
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
      ${renderClubHero()}
      <div class="container page-body page-transition">
        <div class="section-header">
          <div>
            <div class="section-kicker">RECRUITER-VERIFIED CONTRIBUTOR ECOSYSTEM</div>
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
      ${renderClubHero()}
      <div class="container page-body page-transition">
        <div class="vault-login-shell animate-in">
          <div class="vault-login-info">
            <div>
              <div class="hero-eyebrow" style="margin-bottom:10px;">${svgLockIcon()} Authorized Member Access</div>
              <h2 style="margin:0 0 10px;color:var(--ink);font-size:1.45rem;">${esc(club.short_name)} Hardware &amp; Sensor Vault</h2>
              <p style="margin:0;color:var(--ink-muted);font-size:0.88rem;line-height:1.6;">
                Complete sensor &amp; actuator counts, individual serial numbers, calibration logs, and QR issue/return records are restricted to authenticated <strong style="color:var(--ink);">${esc(club.short_name)} Members, Custodians, and the HOD</strong>.
              </p>
            </div>
            <div class="vault-stat-grid">
              <div class="vault-stat-box"><strong>${sum.total_units || 0}</strong><span>Tracked Units</span></div>
              <div class="vault-stat-box"><strong>${sum.total_serials || 0}</strong><span>Logged Serials</span></div>
              <div class="vault-stat-box"><strong>${sum.sensor_units || 0}</strong><span>Sensors &amp; Avionics</span></div>
              <div class="vault-stat-box"><strong>${sum.actuator_units || 0}</strong><span>Actuators &amp; Servos</span></div>
            </div>
            <div style="font-size:0.77rem;color:var(--ink-subtle);">
              Not a selected member yet? Apply during the open selection window via the Department Hub.
            </div>
          </div>

          <div class="vault-login-form-pane">
            <h3 style="margin:0 0 4px;font-size:1.12rem;color:var(--ink);">Sign in to unlock vault</h3>
            <p style="margin:0 0 18px;font-size:0.83rem;color:var(--ink-muted);">Enter your SIT College Email or Student USN and password.</p>
            <form id="vault-login-form" class="form-grid">
              <div class="form-field full">
                <label>College Email or USN</label>
                <input class="input" name="identifier" required placeholder="${club.slug === "saosc" ? "karthik.saosc@sitmng.ac.in or 4SN23AE014" : "ananya.lakshya@sitmng.ac.in or 4SN23AE007"}" />
              </div>
              <div class="form-field full">
                <label>Password</label>
                <input class="input" type="password" name="password" required placeholder="••••••••" />
              </div>
              <div class="form-field full" style="margin-top:4px;">
                <button type="submit" class="btn btn-primary" style="width:100%;">Unlock ${esc(club.short_name)} Vault &rarr;</button>
              </div>
            </form>

            ${
              authorizedDemos.length
                ? `<details class="minimal-trial-details">
                    <summary>
                      <span>Authorized trial accounts (pw: <code class="mono">avartan2026</code>)</span>
                      <span class="mono" style="font-size:0.72rem;">+</span>
                    </summary>
                    <div class="minimal-trial-list">
                      ${authorizedDemos
                        .slice(0, 4)
                        .map(
                          (acc) => `
                        <button type="button" class="minimal-trial-row" data-vault-demo="${esc(acc.email)}">
                          <div><strong>${esc(acc.full_name)}</strong><small>${esc(acc.company_or_title)}</small></div>
                          <span class="mono" style="font-size:0.68rem;color:var(--ink-subtle);text-transform:uppercase;">${esc(acc.global_role)}</span>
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
                        ${tx.is_club_member ? `<span class="badge badge-green" style="margin-left:4px;">Member</span>` : `<span class="badge badge-amber" style="margin-left:4px;">Non-Member</span>`}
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
                  : `<tr><td colspan="6" class="empty-state">All lab hardware is safely checked in!</td></tr>`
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
      ${renderClubHero()}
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
              <strong style="display:block;font-size:0.96rem;">10-Second QR / Serial Number Terminal</strong>
              <span style="font-size:0.82rem;color:var(--ink-muted);">Scan a QR sticker or enter an asset tag / serial number (e.g., <code class="mono">${club.slug === "saosc" ? "SAOSC-FC-01 or SN-PX6C-25-001" : club.slug === "lakshya" ? "LAK-DAQ-01 or SN-LDAQ-25-001" : "PAR-VR-01"}</code>).</span>
            </div>
            <form id="qr-lookup-form" class="toolbar-group">
              <input class="input input-inline mono" name="tag" placeholder="Scan / Type Tag or Serial #…" required />
              <button type="submit" class="btn btn-primary btn-sm">Inspect Unit</button>
            </form>
          </div>
        </div>

        <div class="subtab-bar">
          <button type="button" class="subtab-btn ${state.invSubtab === "catalog" ? "active" : ""}" data-inv-subtab="catalog">Complete Serialized Registry (${inventory.items.length} SKUs)</button>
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
      return `<div class="container page-body"><div class="card empty-state">Sign in as HOD (Dr. Praveen Shenoy), Faculty Coordinator, or Club Lead to open Governance.</div></div>`;
    }
    const g = state.govData;
    const noDues = state.noDuesData || { records: [] };
    const user = state.bootstrap.user;

    return `
      <div class="container page-body page-transition">
        <div class="section-header">
          <div>
            <div class="section-kicker">INSTITUTIONAL GOVERNANCE</div>
            <h2 class="section-title">${g.is_hod ? "HOD Command Center — Dr. Praveen Shenoy" : "Club Governance & Custodian Console"}</h2>
            <p class="section-desc">Unified oversight across ${g.visible_clubs.map((c) => c.toUpperCase()).join(", ")}: overdue escalations, selective membership inductions, alumni approvals, batch handover, and Lab Clearance (No-Dues).</p>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-annual-report">Generate NAAC/NBA Annual Report</button>
            <a class="btn btn-primary btn-sm" href="/api/reports/no-dues?format=csv" download>Download No-Dues CSV</a>
          </div>
        </div>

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
          (g.pending_rd || []).length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid var(--accent);">
                <h3 style="margin:0 0 10px;">Alumni R&amp;D &amp; SIT Collaboration Proposals (Direct to Dr. Praveen Shenoy)</h3>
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
            <h2 class="section-title">Semester-End Lab Clearance ("No-Dues") Report</h2>
            <p class="section-desc">Instant check across SAOSC, Lakshya, and Aero Parallax before semester exams or graduation.</p>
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
                          When a final-year batch graduates, execute one-click handover: verifies Lab No-Dues, revokes student custodian privileges cleanly, and automatically transitions graduates into <strong>Verified Alumni Mentors</strong> tagged with their club!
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
              <div class="footer-brand">Avartan <span style="color:var(--ink-subtle);font-weight:400;font-size:0.86rem;">आवर्तन</span></div>
              <p style="margin:0 0 8px;line-height:1.6;">
                Orbital revolution &amp; returning cycle of aeronautical wisdom.<br/>
                Department of Aeronautical Engineering, Srinivas Institute of Technology, Valachil, Mangaluru.
              </p>
              <div style="font-size:0.78rem;color:var(--ink-muted);">Head of Department &amp; Sole Faculty In-Charge: <strong style="color:var(--ink);">Dr. Praveen Shenoy</strong></div>
            </div>
            <div>
              <h4 class="footer-heading">Subdomains</h4>
              <div class="footer-links">
                <button type="button" class="footer-link-btn" data-switch-ctx="hub">avartan.in — Departmental Hub</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="saosc">saosc.avartan.in — Drones &amp; RC Planes</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="lakshya">lakshya.avartan.in — Rockets &amp; CubeSats</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="parallax">parallax.avartan.in — AR/VR Studio</button>
              </div>
            </div>
            <div>
              <h4 class="footer-heading">Recruiters &amp; Alumni</h4>
              <div class="footer-links">
                <button type="button" class="footer-link-btn" data-switch-hub-tab="alumni">Exclusive Main-Domain Alumni Portal</button>
                <button type="button" class="footer-link-btn" data-switch-hub-tab="contributors">Recruiter Talent &amp; Verified Portfolios</button>
                <button type="button" class="footer-link-btn" data-switch-hub-apply="1">Apply for Selective Club Membership</button>
                <span style="font-size:0.76rem;color:var(--emerald);margin-top:4px;font-weight:500;">Zero Financial Solicitation · Pure Knowledge Circle</span>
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

    const user = state.bootstrap.user;
    let bodyHtml = "";

    if (state.tab === "governance") {
      bodyHtml = renderGovernanceView();
    } else if (state.context === "hub") {
      if (state.tab === "alumni") {
        bodyHtml = renderMainDomainAlumniPortal();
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
        bodyHtml = `${renderClubHero()}${renderAlumniView(state.clubData.alumni, state.context, perms.can_manage_inventory, perms.can_approve_alumni)}`;
      } else {
        bodyHtml = renderClubAboutView();
      }
    }

    app.innerHTML = `${renderTopBar()}${renderHeader()}<main>${bodyHtml}</main>${renderFooter()}`;
    bindEvents();
    initScrollReveal();

    // Boot interactive 3D aerospace viewer on Aero Parallax "What We Do"
    if (state.context === "parallax" && state.tab === "whatwedo") {
      const canvas = document.getElementById("parallax-3d-canvas");
      if (canvas && global.AerospaceViewer3D) {
        state.viewerInstance = new global.AerospaceViewer3D(canvas, { modelKey: state.viewerModel });
      }
    }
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
            UI.showToast("Signed out cleanly.", "info");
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
        UI.showToast("Signed out cleanly.", "info");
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

    // Exclusive Main-Domain Alumni Portal bindings (Subtabs, Jobs, R&D, Citations & HOD Honors)
    document.querySelectorAll("[data-alumni-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.alumniSubtab = btn.getAttribute("data-alumni-subtab");
        render();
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
        const note = window.prompt("Optional Faculty In-Charge response from Dr. Praveen Shenoy:", decision === "active_collab" ? "Approved as official SIT Aeronautical R&D collaboration." : "Let us connect this Saturday at 11:00 AM IST to align scope.");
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
        const source = state.context === "hub" ? state.hubData.alumni.expertise_needs : state.clubData.alumni.expertise_needs;
        const need = source.find((n) => n.id === id);
        if (need) UI.openVolunteerNeedModal(need, user, () => loadAllAndRender());
      });
    });

    document.querySelectorAll("[data-rsvp-session]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-rsvp-session"));
        const source = state.context === "hub" ? state.hubData.alumni.upcoming_sessions : state.clubData.alumni.upcoming_sessions;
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

    const appForm = document.getElementById("club-application-form");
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
        if (state.viewerInstance) {
          state.viewerInstance.setModel(key);
          document.querySelectorAll("[data-3d-model]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-3d-model") === key));
          window.scrollTo({ top: 180, behavior: "smooth" });
        }
      });
    });

    const wireBtn = document.getElementById("btn-3d-wire");
    if (wireBtn) wireBtn.addEventListener("click", () => state.viewerInstance && state.viewerInstance.setWireframe(!state.viewerInstance.wireframe));
    const flowBtn = document.getElementById("btn-3d-flow");
    if (flowBtn) flowBtn.addEventListener("click", () => state.viewerInstance && state.viewerInstance.setAirflow(!state.viewerInstance.showAirflow));
    const ziBtn = document.getElementById("btn-3d-zoom-in");
    if (ziBtn) ziBtn.addEventListener("click", () => state.viewerInstance && state.viewerInstance.adjustZoom(0.15));
    const zoBtn = document.getElementById("btn-3d-zoom-out");
    if (zoBtn) zoBtn.addEventListener("click", () => state.viewerInstance && state.viewerInstance.adjustZoom(-0.15));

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
  }

  window.addEventListener("popstate", (e) => {
    const ctx = (e.state && e.state.context) || "hub";
    const tab = (e.state && e.state.tab) || "overview";
    switchContext(ctx, tab, false);
  });

  window.addEventListener("hashchange", () => checkDeepLinkProfile());

  // Boot
  applyTheme(state.context);
  loadAllAndRender();
})(window);
