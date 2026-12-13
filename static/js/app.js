/**
 * Avartan Unified Platform — Subdomain-Aware Frontend Controller.
 * Unifies:
 *   - avartan.in (Department Hub + Non-Monetary Alumni Circle + Applications + HOD Command Center)
 *   - saosc.avartan.in (SAOSC Drones/RC + Digital Sensor Logbook & QR + Fleet Tracker)
 *   - lakshya.avartan.in (Lakshya Missions + Controlled Stock + Safety Sign-Off + 3D Print Queue)
 *   - parallax.avartan.in (Aero Parallax Interactive 3D Aerospace Viewer + XR Rig Booking)
 */
(function (global) {
  "use strict";

  const API = global.AvartanAPI;
  const UI = global.AvartanUI;
  const esc = UI.esc;

  const state = {
    context: global.__INITIAL_HOST_CLUB__ || "hub", // 'hub' | 'saosc' | 'lakshya' | 'parallax'
    tab: "overview",
    invSubtab: "catalog",
    invSearch: "",
    invCategory: "all",
    noDuesQuery: "",
    bootstrap: null,
    hubData: null,
    clubData: null,
    govData: null,
    noDuesData: null,
    viewerInstance: null,
    viewerModel: "turbofan",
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
    applyTheme(newCtx);

    if (pushUrl && window.history && window.history.pushState) {
      const targetPath = newCtx === "hub" ? "/" : `/${newCtx}`;
      try {
        window.history.pushState({ context: newCtx, tab: newTab }, "", targetPath);
      } catch (_) {}
    }
    await loadAllAndRender();
  }

  async function switchTab(newTab) {
    destroyViewer();
    state.tab = newTab;
    if (newTab === "governance") {
      await loadGovernance();
    }
    render();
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
      } else {
        state.clubData = await API.clubDetail(state.context);
        state.hubData = null;
      }
      if (state.tab === "governance") {
        await loadGovernance();
      }
      render();
    } catch (err) {
      UI.showToast(err.message, "error");
    }
  }

  // ---------------------------------------------------------------------------
  // Top Subdomain Bar & Header
  // ---------------------------------------------------------------------------
  function renderTopBar() {
    const user = state.bootstrap.user;
    const subdomains = [
      { key: "hub", label: "avartan.in", dot: "#38BDF8" },
      { key: "saosc", label: "saosc.avartan.in", dot: "#14B8A6" },
      { key: "lakshya", label: "lakshya.avartan.in", dot: "#F97316" },
      { key: "parallax", label: "parallax.avartan.in", dot: "#A78BFA" },
    ];

    return `
      <div class="subdomain-bar">
        <div class="container subdomain-bar-inner">
          <div class="subdomain-tabs">
            <span class="subdomain-label">Subdomains</span>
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
                ? `<span class="user-chip">
                    <span>${esc(user.full_name)}</span>
                    <span class="role-tag">${esc(user.global_role)}</span>
                  </span>
                  <button type="button" class="sub-pill" id="btn-open-auth">Switch Role</button>
                  <button type="button" class="sub-pill" id="btn-logout">Sign Out</button>`
                : `<button type="button" class="sub-pill active" id="btn-open-auth">Sign In / Role Preview</button>`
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
        { id: "alumni", label: "Alumni Workshops (No-Money)" },
        { id: "apply", label: "Apply to Clubs" },
      ];
    } else {
      const specialtyLabel =
        state.context === "saosc"
          ? "Fleet & Competitions"
          : state.context === "lakshya"
          ? "Missions, Safety & 3D Print"
          : "3D Studio & XR Booking";
      navItems = [
        { id: "overview", label: "Lab Overview" },
        { id: "inventory", label: state.context === "saosc" ? "Sensor Logbook & QR" : "Lab Inventory & QR" },
        { id: "specialty", label: specialtyLabel },
        { id: "alumni", label: "Alumni Sessions" },
        { id: "roster", label: "Selected Roster" },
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
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(-28 12 12)"/>
                <ellipse cx="12" cy="12" rx="9.5" ry="4.4" transform="rotate(28 12 12)" opacity="0.65"/>
                <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
                <circle cx="19.2" cy="8.2" r="1.4" fill="#38BDF8" stroke="none"/>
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

  const CLUB_IMAGES = {
    saosc: "/static/images/club-saosc.jpg",
    lakshya: "/static/images/club-lakshya.jpg",
    parallax: "/static/images/club-parallax.jpg",
  };

  function heroOrbitSVG() {
    return `
      <svg class="hero-orbit-ring" viewBox="0 0 400 400" fill="none" aria-hidden="true">
        <circle cx="200" cy="200" r="185" stroke="white" stroke-width="1" stroke-dasharray="4 8"/>
        <ellipse cx="200" cy="200" rx="175" ry="72" transform="rotate(-24 200 200)" stroke="#7DD3FC" stroke-width="1.2"/>
        <ellipse cx="200" cy="200" rx="150" ry="56" transform="rotate(26 200 200)" stroke="#FDE68A" stroke-width="1"/>
        <circle cx="348" cy="134" r="4" fill="#7DD3FC"/>
      </svg>`;
  }

  // ---------------------------------------------------------------------------
  // HUB VIEW (avartan.in)
  // ---------------------------------------------------------------------------
  function renderHubHero() {
    const inst = state.bootstrap.institution;
    const stats = state.bootstrap.stats;
    return `
      <section class="hero">
        <img class="hero-bg-img" src="/static/images/hero-avartan.jpg" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>Avartan · ${esc(inst.college)}</div>
            <h1>Orbital Cycle of <span class="hero-accent-word">Aeronautical Discovery</span> &amp; Mentorship</h1>
            <p>
              Unified departmental ecosystem for <strong>${esc(inst.department)}</strong> connecting <strong>SAOSC</strong>, <strong>Srinivas Lakshya Innovation Centre</strong>, and <strong>Aero Parallax</strong>—where lab sensors are digitized, membership is earned, and alumni return full circle with workshops and tech talks.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" data-tab="alumni">Contribute a Workshop / Tech Talk</button>
              <button type="button" class="btn btn-hero-ghost" data-switch-ctx="saosc">Open SAOSC Sensor Logbook</button>
              <button type="button" class="btn btn-hero-ghost" data-tab="apply">Apply for Club Selection</button>
            </div>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">TELEMETRY // DEPARTMENTAL AXIS</div>
            <div class="hero-meta-row"><span>Head of Department</span><strong>${esc(inst.hod)}</strong></div>
            <div class="hero-meta-row"><span>Active Subdomain Labs</span><strong>${stats.clubs_count} Centers</strong></div>
            <div class="hero-meta-row"><span>Alumni Charter</span><strong>Knowledge Only (₹0)</strong></div>
            <div class="hero-meta-row"><span>Open Expertise Needs</span><strong>${stats.open_alumni_needs} Active</strong></div>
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

    return `
      ${renderHubHero()}
      <div class="container page-body">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Active Subdomain Labs</div>
            <div class="kpi-value">${stats.clubs_count}</div>
            <div class="kpi-sub">SAOSC · Lakshya · Aero Parallax</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Selected Student Members</div>
            <div class="kpi-value">${stats.selected_members}</div>
            <div class="kpi-sub">Curated merit-based lab rosters</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Digitized Lab Hardware</div>
            <div class="kpi-value">${stats.tracked_components}</div>
            <div class="kpi-sub">QR-tagged sensors, actuators &amp; XR rigs</div>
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
            <p class="section-desc">Each center operates on its own dedicated subdomain with bespoke engineering tools while sharing department-wide governance, hardware accountability, and alumni visibility.</p>
          </div>
        </div>

        <div class="grid-3">
          ${clubs
            .map(
              (c) => `
            <div class="card card-hover club-card animate-in">
              <div class="club-card-media">
                <img src="${CLUB_IMAGES[c.slug] || "/static/images/hero-avartan.jpg"}" alt="${esc(c.name)}" loading="lazy" />
                <span class="club-media-badge">${esc(c.subdomain)}</span>
                <span class="club-media-loc">${esc(c.location)}</span>
              </div>
              <div class="club-card-body">
                <div>
                  <h3>${esc(c.name)}</h3>
                  <p>${esc(c.description)}</p>
                  <div class="chip-row">
                    ${c.focus_list.slice(0, 5).map((f) => `<span class="chip">${esc(f)}</span>`).join("")}
                  </div>
                </div>
                <div>
                  <div class="club-metrics">
                    <div><strong>${c.member_count}</strong><span>Selected Roster</span></div>
                    <div><strong>${c.asset_count}</strong><span>Tracked Assets</span></div>
                    <div><strong>${c.open_needs}</strong><span>Alumni Needs</span></div>
                  </div>
                  <div style="margin-top:12px;">
                    <button type="button" class="btn btn-primary btn-sm" style="width:100%;background:${esc(c.accent_color)};box-shadow:none;" data-switch-ctx="${esc(c.slug)}">Explore ${esc(c.short_name)} Subdomain &rarr;</button>
                  </div>
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>

        <div class="section-header">
          <div>
            <div class="section-kicker">RETURNING FULL CIRCLE</div>
            <h2 class="section-title">Alumni Knowledge &amp; Workshop Circle</h2>
            <p class="section-desc">Highlighting real student progress so alumni can step in with workshops, tech talks, and design reviews—strictly without monetary contributions.</p>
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

  // ---------------------------------------------------------------------------
  // ALUMNI NON-MONETARY CONTRIBUTION PORTAL (Shared on Hub & Club Subdomains)
  // ---------------------------------------------------------------------------
  function renderNonMonetaryBanner(targetClub) {
    return `
      <div class="charter-banner animate-in">
        <div class="charter-content">
          <span class="charter-badge">Zero Financial Solicitation · 100% Knowledge &amp; Mentorship</span>
          <h3>Return Full Circle: Share Your Expertise with SIT Aeronautical Clubs</h3>
          <p>
            Avartan does <strong>not</strong> seek or accept monetary donations. Alumni elevate SAOSC, Srinivas Lakshya, and Aero Parallax exclusively through hands-on workshops, technical talks, project design reviews, and pre-competition guidance.
          </p>
          <div class="charter-pillars">
            <span class="charter-pillar">Hands-On Workshops</span>
            <span class="charter-pillar">Tech Talks</span>
            <span class="charter-pillar">Design Reviews</span>
            <span class="charter-pillar">Mock Jury</span>
            <span class="charter-pillar">Industry Challenges</span>
          </div>
          <div style="margin-top:8px;">
            <button type="button" class="btn btn-hero" data-open-alumni-proposal="${esc(targetClub)}">Propose a Workshop or Tech Talk &rarr;</button>
          </div>
        </div>
        <div class="charter-media">
          <img src="/static/images/alumni-circle.jpg" alt="Aerospace blueprints and mentorship craft" loading="lazy" />
        </div>
      </div>
    `;
  }

  function renderAlumniView(alumniData, targetClub, canPostNeed, canApprove) {
    const needs = alumniData.expertise_needs || [];
    const upcoming = alumniData.upcoming_sessions || [];
    const pending = alumniData.pending_proposals || [];
    const impact = alumniData.impact_wall || [];

    return `
      <div class="container page-body">
        ${renderNonMonetaryBanner(targetClub)}

        <div class="section-header">
          <div>
            <h2 class="section-title">Lab Expertise Needs Board (Pull-Based Requests)</h2>
            <p class="section-desc">Concrete non-monetary areas where our student clubs want alumni guidance right now. Volunteer with one click.</p>
          </div>
          ${
            canPostNeed && targetClub !== "hub"
              ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-post-need">+ Post Lab Expertise Need</button>`
              : ""
          }
        </div>

        <div class="grid-3">
          ${
            needs.length
              ? needs
                  .map(
                    (n) => `
                <div class="card card-hover" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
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
                      ${
                        canApprove
                          ? `<button type="button" class="btn btn-secondary btn-xs" data-complete-alumni="${s.id}">Mark Completed</button>`
                          : ""
                      }
                      ${
                        s.is_registered
                          ? `<span class="badge badge-green">Seat Confirmed</span>`
                          : `<button type="button" class="btn btn-primary btn-xs" data-rsvp-session="${s.id}">RSVP Seat</button>`
                      }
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
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // SELECTIVE MEMBERSHIP APPLICATION VIEW (Hub)
  // ---------------------------------------------------------------------------
  function renderApplyView() {
    const clubs = state.bootstrap.clubs;
    const user = state.bootstrap.user;
    return `
      <div class="container page-body">
        <div class="section-header">
          <div>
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
  // CLUB SUBDOMAIN VIEWS (saosc / lakshya / parallax)
  // ---------------------------------------------------------------------------
  function renderClubHero() {
    const { club, members, inventory, permissions } = state.clubData;
    const bgImg = CLUB_IMAGES[club.slug] || "/static/images/hero-avartan.jpg";
    return `
      <section class="hero">
        <img class="hero-bg-img" src="${bgImg}" alt="" />
        ${heroOrbitSVG()}
        <div class="container hero-inner animate-in">
          <div class="hero-copy">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span>${esc(club.subdomain)} · ${esc(club.location)}</div>
            <h1>${esc(club.name)}</h1>
            <p>${esc(club.description)}</p>
            <div class="hero-actions">
              <button type="button" class="btn btn-hero" data-tab="inventory">
                ${club.slug === "saosc" ? "Open Digital Sensor Logbook" : "Open Lab Inventory & QR"}
              </button>
              <button type="button" class="btn btn-hero-ghost" data-tab="specialty">
                ${club.slug === "saosc" ? "Fleet & Flight Logs" : club.slug === "lakshya" ? "Missions, Safety & 3D Print" : "Launch 3D WebXR Studio"}
              </button>
              <button type="button" class="btn btn-hero-ghost" data-tab="alumni">Alumni Workshops (No-Money)</button>
            </div>
          </div>
          <div class="hero-meta-panel">
            <div class="hero-meta-title">LAB STATUS // ${esc(club.short_name.toUpperCase())}</div>
            <div class="hero-meta-row"><span>Selected Active Roster</span><strong>${members.length} Members</strong></div>
            <div class="hero-meta-row"><span>Tracked Lab SKUs</span><strong>${inventory.items.length} Assets</strong></div>
            <div class="hero-meta-row"><span>Active Issued Loans</span><strong>${inventory.active_loans.length} Open</strong></div>
            <div class="hero-meta-row"><span>Your Lab Access</span><strong>${permissions.can_manage_inventory ? "Custodian / Admin" : permissions.is_club_member ? "Selected Member" : "Public Visitor"}</strong></div>
          </div>
        </div>
      </section>
    `;
  }

  function renderClubOverview() {
    const { club, posts, inventory, alumni, permissions } = state.clubData;
    return `
      ${renderClubHero()}
      <div class="container page-body">
        <div class="kpi-grid hero-overlap animate-in">
          <div class="kpi-card">
            <div class="kpi-label">Tracked Components</div>
            <div class="kpi-value">${inventory.items.reduce((a, i) => a + i.total_qty, 0)}</div>
            <div class="kpi-sub">${inventory.items.length} unique QR-tagged SKUs</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Currently Issued Out</div>
            <div class="kpi-value">${inventory.active_loans.length}</div>
            <div class="kpi-sub">${inventory.overdue_count > 0 ? `${inventory.overdue_count} overdue escalation(s)` : "All active loans on schedule"}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Upcoming Alumni Sessions</div>
            <div class="kpi-value">${alumni.upcoming_sessions.length}</div>
            <div class="kpi-sub">Knowledge-only workshops &amp; talks</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Open Expertise Needs</div>
            <div class="kpi-value">${alumni.expertise_needs.filter((n) => n.status === "open").length}</div>
            <div class="kpi-sub">Ready for alumni volunteers</div>
          </div>
        </div>

        <div class="section-header">
          <div>
            <h2 class="section-title">${esc(club.short_name)} Lab Progress &amp; Milestones</h2>
            <p class="section-desc">Updates published here automatically feed the main Avartan departmental hub and Alumni Progress Digest.</p>
          </div>
          <div class="toolbar-group">
            ${
              permissions.is_club_member
                ? `<button type="button" class="btn btn-primary btn-sm" id="btn-publish-milestone">+ Publish Lab Milestone</button>`
                : ""
            }
          </div>
        </div>

        <div class="grid-2">
          ${
            posts.length
              ? posts
                  .map(
                    (p) => `
                <div class="card">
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
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // DIGITAL SENSOR LOGBOOK & QR INVENTORY (Shared Engine, Tailored per Club)
  // ---------------------------------------------------------------------------
  function renderInventoryView() {
    const { club, inventory, permissions } = state.clubData;
    const canManage = permissions.can_manage_inventory;

    const filteredItems = inventory.items.filter((item) => {
      const matchCat = state.invCategory === "all" || item.category === state.invCategory;
      const q = state.invSearch.trim().toLowerCase();
      const matchQ =
        !q ||
        item.asset_tag.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.bin_location.toLowerCase().includes(q) ||
        (item.specs || "").toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    let tabBody = "";
    if (state.invSubtab === "catalog") {
      tabBody = `
        <div class="toolbar">
          <div class="toolbar-group">
            <input class="input input-inline" id="inv-search-input" value="${esc(state.invSearch)}" placeholder="Search sensor, tag, specs, bin…" />
            <select class="select" style="width:auto;" id="inv-cat-select">
              <option value="all">All Categories</option>
              ${inventory.categories
                .map((cat) => `<option value="${esc(cat)}" ${state.invCategory === cat ? "selected" : ""}>${esc(cat)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-print-all-qr">Print QR Sticker Sheet</button>
            ${canManage ? `<button type="button" class="btn btn-primary btn-sm" id="btn-add-item">+ Add Component</button>` : ""}
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Asset Tag</th>
                <th>Component &amp; Specs</th>
                <th>Shelf / Bin</th>
                <th>Stock</th>
                <th>Status &amp; Policy</th>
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
                        return `
                    <tr>
                      <td><span class="asset-tag-pill">${esc(i.asset_tag)}</span></td>
                      <td>
                        <strong>${esc(i.name)}</strong><br/>
                        <small style="color:var(--ink-muted)">${esc(i.specs)}</small>
                      </td>
                      <td style="font-size:0.82rem;">${esc(i.bin_location)}</td>
                      <td style="white-space:nowrap;">
                        <strong>${i.available_qty} / ${i.total_qty}</strong> ${esc(i.unit)}
                        <div class="stock-meter"><div class="stock-meter-fill" style="width:${pct}%;background:${barColor}"></div></div>
                      </td>
                      <td>
                        <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start;">
                          ${UI.statusBadge(i.condition_status)}
                          ${i.requires_faculty_signoff ? `<span class="badge badge-red">Faculty Sign-Off</span>` : ""}
                          ${!i.allow_non_member_borrow ? `<span class="badge badge-amber">Selected Members Only</span>` : `<span class="chip">USN Borrow OK</span>`}
                        </div>
                      </td>
                      <td>
                        <div class="toolbar-group">
                          <button type="button" class="btn btn-secondary btn-xs" data-open-qr="${esc(i.asset_tag)}">QR / Audit</button>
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
                  : `<tr><td colspan="6" class="empty-state">No matching components found.</td></tr>`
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
              <tr><th>Component</th><th>Borrower &amp; USN</th><th>Qty</th><th>Purpose</th><th>Issued / Due</th><th>Custodian Action</th></tr>
            </thead>
            <tbody>
              ${
                loans.length
                  ? loans
                      .map(
                        (tx) => `
                    <tr>
                      <td>
                        <span class="mono" style="font-weight:700;">${esc(tx.asset_tag)}</span><br/>
                        <small>${esc(tx.item_name)}</small>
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
                        ${
                          canManage
                            ? `<button type="button" class="btn btn-success btn-xs" data-return-loan="${tx.id}">Process Return</button>`
                            : `<span style="font-size:0.78rem;color:var(--ink-subtle);">Custodian only</span>`
                        }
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
              <tr><th>Asset</th><th>Type</th><th>Borrower (USN)</th><th>Purpose</th><th>Issued By</th><th>Status / Condition</th></tr>
            </thead>
            <tbody>
              ${allTx
                .map(
                  (tx) => `
                <tr>
                  <td><span class="mono" style="font-weight:700;">${esc(tx.asset_tag)}</span><br/><small>${esc(tx.item_name)}</small></td>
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
      <div class="container page-body">
        <div class="card" style="margin-bottom:18px;background:var(--surface-alt);">
          <div class="toolbar" style="margin-bottom:0;">
            <div>
              <strong style="display:block;font-size:0.96rem;">10-Second QR / Asset Tag Terminal</strong>
              <span style="font-size:0.82rem;color:var(--ink-muted);">Scan a bin QR sticker or enter an asset tag (e.g., <code class="mono">${club.slug === "saosc" ? "SAOSC-IMU-04" : club.slug === "lakshya" ? "LAK-DAQ-01" : "PAR-VR-01"}</code>) for instant issue, return &amp; audit trail.</span>
            </div>
            <form id="qr-lookup-form" class="toolbar-group">
              <input class="input input-inline mono" name="tag" placeholder="Scan / Type Asset Tag…" required />
              <button type="submit" class="btn btn-primary btn-sm">Open Asset Card</button>
            </form>
          </div>
        </div>

        ${
          !canManage
            ? `<div class="callout callout-info">
                <strong>Read-Only Public Catalog:</strong> Only selected <strong>${esc(club.short_name)} Custodians / Club Leads</strong>, Faculty Coordinators, or HOD can issue/return sensors. Use <em>Switch Role</em> in the top bar to test custodian actions!
              </div>`
            : ""
        }

        <div class="subtab-bar">
          <button type="button" class="subtab-btn ${state.invSubtab === "catalog" ? "active" : ""}" data-inv-subtab="catalog">Component Catalog (${inventory.items.length})</button>
          <button type="button" class="subtab-btn ${state.invSubtab === "loans" ? "active" : ""}" data-inv-subtab="loans">Active Issued Loans (${inventory.active_loans.length})</button>
          <button type="button" class="subtab-btn ${state.invSubtab === "audit" ? "active" : ""}" data-inv-subtab="audit">Full Digital Logbook Audit (${inventory.transactions.length})</button>
        </div>

        ${tabBody}
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // CLUB SPECIALTY VIEWS (SAOSC Fleet / Lakshya Missions+Safety / Parallax 3D+VR)
  // ---------------------------------------------------------------------------
  function renderSpecialtyView() {
    const slug = state.context;
    const { permissions, club_specific, inventory } = state.clubData;

    if (slug === "saosc") {
      const fleet = club_specific.fleet || [];
      return `
        ${renderClubHero()}
        <div class="container page-body">
          <div class="section-header">
            <div>
              <h2 class="section-title">SAOSC Open-Source Drone &amp; RC Aircraft Fleet</h2>
              <p class="section-desc">Flight readiness, ArduPilot/PX4/Betaflight stacks, LiPo battery cycles, and inter-college competition assignments.</p>
            </div>
          </div>

          <div class="grid-3" style="margin-bottom:24px;">
            ${fleet
              .map(
                (f) => `
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <span class="mono" style="font-weight:800;color:var(--accent);">${esc(f.callsign)}</span>
                  ${UI.statusBadge(f.status)}
                </div>
                <h3 style="margin:0 0 4px;font-size:1.05rem;">${esc(f.aircraft_name)}</h3>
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
              ? `<div class="card" style="max-width:740px;">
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
              : `<div class="callout callout-info">Sign in as a selected SAOSC member or custodian to add or update flight-test logs.</div>`
          }
        </div>
      `;
    }

    if (slug === "lakshya") {
      const missions = club_specific.missions || [];
      const clearances = club_specific.safety_clearances || [];
      const printJobs = club_specific.print_jobs || [];
      return `
        ${renderClubHero()}
        <div class="container page-body">
          <div class="section-header">
            <div>
              <h2 class="section-title">CubeSat, CanSat &amp; 3D-Printed Sounding Rocket Missions</h2>
              <p class="section-desc">Live program status, thrust/apogee test logs, and safety gate clearance.</p>
            </div>
          </div>
          <div class="grid-3" style="margin-bottom:26px;">
            ${missions
              .map(
                (m) => `
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <span class="mono" style="font-weight:800;color:var(--accent);">${esc(m.code)}</span>
                  ${UI.statusBadge(m.safety_status)}
                </div>
                <h3 style="margin:0 0 4px;font-size:1.05rem;">${esc(m.mission_name)}</h3>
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

          <div class="grid-2">
            <div class="card">
              <h3 style="margin:0 0 8px;">Propellant &amp; Static-Fire Faculty Safety Gate</h3>
              <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">All solid/liquid propellant handling and static-fire trials require verified Faculty Coordinator or HOD digital sign-off.</p>
              ${clearances
                .map(
                  (sc) => `
                <div style="padding:10px 0;border-bottom:1px solid var(--border);">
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
              <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">Track additive manufacturing builds and filament usage across Lakshya missions.</p>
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
        </div>
      `;
    }

    // AERO PARALLAX — Interactive 3D WebXR Studio + XR Rig Slot Booking
    const bookings = club_specific.xr_bookings || [];
    const assets = club_specific.xr_assets || [];
    const xrRigs = inventory.items.filter((i) => i.item_type === "xr_rig" || i.club_slug === "parallax");
    return `
      ${renderClubHero()}
      <div class="container page-body">
        <div class="section-header">
          <div>
            <h2 class="section-title">Aero Parallax Interactive 3D Aerospace Studio</h2>
            <p class="section-desc">Drag to inspect 3D aeronautical assemblies built for SIT coursework and alumni previews—running directly in the browser.</p>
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

        <div class="grid-2">
          <div class="card">
            <h3 style="margin:0 0 8px;">XR Headset &amp; GPU Workstation Time-Slot Booking</h3>
            <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">Selected Aero Parallax members reserve Meta Quest 3 headsets and GPU workstations by lab time slot to avoid conflicts.</p>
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
                    <div class="form-field">
                      <label>Lab Date *</label>
                      <input class="input" type="date" name="booking_date" value="${UI.defaultDueDate(1)}" required />
                    </div>
                    <div class="form-field">
                      <label>Time Slot *</label>
                      <select class="select" name="time_slot" required>
                        <option>09:00 - 11:00</option>
                        <option>11:00 - 13:00</option>
                        <option>14:00 - 16:00</option>
                        <option>16:00 - 18:00</option>
                      </select>
                    </div>
                    <div class="form-field">
                      <label>Project / Course Demo *</label>
                      <input class="input" name="project_purpose" required placeholder="e.g., Cockpit VR Hand-Tracking Test" />
                    </div>
                    <div class="form-field full" style="flex-direction:row;justify-content:flex-end;">
                      <button type="submit" class="btn btn-primary btn-sm">Reserve XR Slot</button>
                    </div>
                  </form>`
                : `<div class="callout callout-info">Sign in as a selected Aero Parallax member, Faculty, or HOD to book XR lab time slots.</div>`
            }
          </div>

          <div class="card">
            <h3 style="margin:0 0 8px;">3D Aerospace Asset &amp; Teaching Module Library</h3>
            <p style="margin:0 0 12px;font-size:0.84rem;color:var(--ink-muted);">Reusable interactive modules built by Aero Parallax for Aeronautical Engineering classes.</p>
            ${assets
              .map(
                (a) => `
              <div style="padding:12px 0;border-bottom:1px solid var(--border);">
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
      </div>
    `;
  }

  function renderClubRosterView() {
    const { club, members, alumni_mentors } = state.clubData;
    return `
      ${renderClubHero()}
      <div class="container page-body">
        <div class="section-header">
          <div>
            <h2 class="section-title">Selected Active Members — ${esc(club.short_name)}</h2>
            <p class="section-desc">Only vetted, inducted students and faculty coordinators hold active lab access and equipment responsibilities.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-switch-hub-apply="1">Apply During Selection Window</button>
        </div>

        <div class="table-wrap" style="margin-bottom:26px;">
          <table>
            <thead><tr><th>Member Name</th><th>USN / ID</th><th>Club Role</th><th>Batch</th><th>Focus</th></tr></thead>
            <tbody>
              ${members
                .map(
                  (m) => `
                <tr>
                  <td><strong>${esc(m.full_name)}</strong></td>
                  <td class="mono">${esc(m.usn || "FACULTY")}</td>
                  <td>${UI.roleBadge(m.club_role)}</td>
                  <td>${esc(m.batch_year || "Faculty")}</td>
                  <td style="font-size:0.84rem;color:var(--ink-muted);">${esc(m.company_or_title)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="section-header">
          <div>
            <h2 class="section-title">Graduated Alumni Mentors from ${esc(club.short_name)}</h2>
            <p class="section-desc">Former lab leads &amp; members who transitioned into Verified Alumni contributing workshops and guidance.</p>
          </div>
        </div>
        <div class="grid-3">
          ${
            alumni_mentors.length
              ? alumni_mentors
                  .map(
                    (a) => `
                <div class="card">
                  <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
                    <strong>${esc(a.full_name)}</strong>
                    <span class="badge badge-amber">Batch ${esc(a.batch_year || "Alumni")}</span>
                  </div>
                  <div style="font-size:0.84rem;color:var(--accent);font-weight:600;margin-bottom:6px;">${esc(a.company_or_title)}</div>
                  <p style="margin:0;font-size:0.83rem;color:var(--ink-muted);">${esc(a.bio)}</p>
                </div>`
                  )
                  .join("")
              : `<div class="card empty-state">Graduating members will automatically appear here after Annual Batch Handover.</div>`
          }
        </div>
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
      <div class="container page-body">
        <div class="section-header">
          <div>
            <h2 class="section-title">${g.is_hod ? "HOD Command Center — Dr. Praveen Shenoy" : "Club Governance & Custodian Console"}</h2>
            <p class="section-desc">Unified oversight across ${g.visible_clubs.map((c) => c.toUpperCase()).join(", ")}: overdue hardware escalations, selective membership inductions, alumni workshop approvals, batch handover, and Lab Clearance (No-Dues).</p>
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
                  <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:10px;align-items:center;">
                    <div>
                      <span class="badge badge-red">${e.status === "damaged_return" ? "DAMAGED RETURN" : `OVERDUE ${e.days_overdue} DAYS`}</span>
                      <strong style="display:block;margin-top:4px;">${esc(e.asset_tag)} — ${esc(e.item_name)}</strong>
                      <small style="color:var(--ink-muted)">${esc(e.borrower_name)} (<span class="mono">${esc(e.borrower_usn)}</span>) · ${esc(e.club_short_name)} · Due ${esc(e.due_date || "N/A")}</small>
                    </div>
                    ${
                      e.status === "issued"
                        ? `<button type="button" class="btn btn-success btn-xs" data-gov-return="${e.id}">Log Return</button>`
                        : ""
                    }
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
                  <div style="padding:10px 0;border-bottom:1px solid var(--border);">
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
          g.pending_safety.length
            ? `<div class="card" style="margin-bottom:22px;border-left:4px solid var(--crimson);">
                <h3 style="margin:0 0 10px;">Pending Lakshya Propellant / Static-Fire Safety Clearances</h3>
                ${g.pending_safety
                  .map(
                    (sc) => `
                  <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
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
              <div class="footer-brand">Avartan <span style="color:#7dd3fc;font-weight:500;font-size:0.9rem;">आवर्तन</span></div>
              <p style="margin:0 0 8px;line-height:1.6;">
                <em>Orbital revolution &amp; returning cycle of aeronautical wisdom.</em><br/>
                Department of Aeronautical Engineering, Srinivas Institute of Technology, Valachil, Mangaluru.
              </p>
              <div style="font-size:0.78rem;color:#cbd5e1;">Head of Department: <strong>Dr. Praveen Shenoy</strong></div>
            </div>
            <div>
              <h4 class="footer-heading">Club Subdomains</h4>
              <div class="footer-links">
                <button type="button" class="footer-link-btn" data-switch-ctx="hub">avartan.in — Departmental Hub</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="saosc">saosc.avartan.in — Drones &amp; RC Planes</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="lakshya">lakshya.avartan.in — Rockets &amp; CubeSats</button>
                <button type="button" class="footer-link-btn" data-switch-ctx="parallax">parallax.avartan.in — AR/VR Studio</button>
              </div>
            </div>
            <div>
              <h4 class="footer-heading">Alumni &amp; Induction</h4>
              <div class="footer-links">
                <button type="button" class="footer-link-btn" data-open-alumni-proposal="hub">Propose Workshop / Tech Talk (₹0)</button>
                <button type="button" class="footer-link-btn" data-switch-hub-apply="1">Apply for Selective Club Membership</button>
                <span style="font-size:0.78rem;color:#6ee7b7;margin-top:4px;">Zero Financial Solicitation · Pure Knowledge Circle</span>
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
        bodyHtml = renderAlumniView(state.hubData.alumni, "hub", false, user && (user.global_role === "hod" || user.global_role === "faculty"));
      } else if (state.tab === "apply") {
        bodyHtml = renderApplyView();
      } else {
        bodyHtml = renderHubOverview();
      }
    } else {
      const perms = state.clubData.permissions;
      if (state.tab === "inventory") {
        bodyHtml = renderInventoryView();
      } else if (state.tab === "specialty") {
        bodyHtml = renderSpecialtyView();
      } else if (state.tab === "alumni") {
        bodyHtml = `${renderClubHero()}${renderAlumniView(state.clubData.alumni, state.context, perms.can_manage_inventory, perms.can_approve_alumni)}`;
      } else if (state.tab === "roster") {
        bodyHtml = renderClubRosterView();
      } else {
        bodyHtml = renderClubOverview();
      }
    }

    app.innerHTML = `${renderTopBar()}${renderHeader()}<main>${bodyHtml}</main>${renderFooter()}`;
    bindEvents();

    // Boot interactive 3D aerospace viewer when on Aero Parallax Specialty Studio
    if (state.context === "parallax" && state.tab === "specialty") {
      const canvas = document.getElementById("parallax-3d-canvas");
      if (canvas && global.AerospaceViewer3D) {
        state.viewerInstance = new global.AerospaceViewer3D(canvas, { modelKey: state.viewerModel });
      }
    }
  }

  function bindEvents() {
    const user = state.bootstrap.user;

    document.querySelectorAll("[data-switch-ctx]").forEach((el) => {
      el.addEventListener("click", () => switchContext(el.getAttribute("data-switch-ctx"), "overview"));
    });

    document.querySelectorAll("[data-switch-hub-apply]").forEach((el) => {
      el.addEventListener("click", () => switchContext("hub", "apply"));
    });

    document.querySelectorAll("[data-tab]").forEach((el) => {
      el.addEventListener("click", () => switchTab(el.getAttribute("data-tab")));
    });

    const authBtn = document.getElementById("btn-open-auth");
    if (authBtn) {
      authBtn.addEventListener("click", () => UI.openAuthModal(state.bootstrap.demo_accounts, () => loadAllAndRender()));
    }

    const logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        await API.logout();
        UI.showToast("Signed out cleanly.", "info");
        if (state.tab === "governance") state.tab = "overview";
        await loadAllAndRender();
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

    // Alumni volunteer on lab need
    document.querySelectorAll("[data-volunteer-need]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-volunteer-need"));
        const source = state.context === "hub" ? state.hubData.alumni.expertise_needs : state.clubData.alumni.expertise_needs;
        const need = source.find((n) => n.id === id);
        if (need) UI.openVolunteerNeedModal(need, user, () => loadAllAndRender());
      });
    });

    // Workshop RSVP
    document.querySelectorAll("[data-rsvp-session]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-rsvp-session"));
        const source = state.context === "hub" ? state.hubData.alumni.upcoming_sessions : state.clubData.alumni.upcoming_sessions;
        const session = source.find((s) => s.id === id);
        if (session) UI.openWorkshopRSVPModal(session, user, () => loadAllAndRender());
      });
    });

    // Review alumni proposal (Approve / Decline)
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

    // Mark alumni session completed (Impact wall)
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

    // Post Expertise Need & Publish Lab Milestone
    const postNeedBtn = document.getElementById("btn-post-need");
    if (postNeedBtn) {
      postNeedBtn.addEventListener("click", () => UI.openPostNeedModal(state.context, () => loadAllAndRender()));
    }
    const postMilestoneBtn = document.getElementById("btn-publish-milestone");
    if (postMilestoneBtn) {
      postMilestoneBtn.addEventListener("click", () => UI.openPostProgressModal(state.context, () => loadAllAndRender()));
    }

    // Selective Membership Application Submit
    const appForm = document.getElementById("club-application-form");
    if (appForm) {
      appForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(appForm);
        try {
          const res = await API.submitApplication(Object.fromEntries(fd.entries()));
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
    if (addItemBtn) {
      addItemBtn.addEventListener("click", () => UI.openAddItemModal(state.context, () => loadAllAndRender()));
    }

    const printAllQrBtn = document.getElementById("btn-print-all-qr");
    if (printAllQrBtn && state.clubData) {
      printAllQrBtn.addEventListener("click", () => {
        UI.openPrintableQRSheet(state.clubData.inventory.items, state.clubData.club.short_name);
      });
    }

    // SAOSC Fleet Form
    const fleetForm = document.getElementById("saosc-fleet-form");
    if (fleetForm) {
      fleetForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(fleetForm);
        try {
          const res = await API.addFleet(Object.fromEntries(fd.entries()));
          UI.showToast(res.message, "success");
          await loadAllAndRender();
        } catch (err) {
          UI.showToast(err.message, "error");
        }
      });
    }

    // Lakshya Safety & 3D Print Queue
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

    // Aero Parallax 3D Controls & Bookings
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
    if (wireBtn) {
      wireBtn.addEventListener("click", () => {
        if (state.viewerInstance) state.viewerInstance.setWireframe(!state.viewerInstance.wireframe);
      });
    }
    const flowBtn = document.getElementById("btn-3d-flow");
    if (flowBtn) {
      flowBtn.addEventListener("click", () => {
        if (state.viewerInstance) state.viewerInstance.setAirflow(!state.viewerInstance.showAirflow);
      });
    }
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
          const res = await API.reviewApplication(Number(btn.getAttribute("data-review-app")), {
            status: btn.getAttribute("data-decision"),
          });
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
          const res = await API.updateMemberRole(Number(sel.getAttribute("data-change-role")), {
            club_role: e.target.value,
          });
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

  // Handle browser Back/Forward smoothly
  window.addEventListener("popstate", (e) => {
    const ctx = (e.state && e.state.context) || "hub";
    const tab = (e.state && e.state.tab) || "overview";
    switchContext(ctx, tab, false);
  });

  // Boot
  applyTheme(state.context);
  loadAllAndRender();
})(window);
