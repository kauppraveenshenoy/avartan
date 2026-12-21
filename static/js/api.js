/**
 * Frontend REST API Client for Avartan Unified Platform (SIT).
 */
(function (global) {
  "use strict";

  async function request(method, url, body) {
    const opts = {
      method,
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    let data = {};
    try {
      data = await res.json();
    } catch (_) {
      data = {};
    }
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  global.AvartanAPI = {
    bootstrap: (club) => request("GET", club ? `/api/bootstrap?club=${encodeURIComponent(club)}` : "/api/bootstrap"),
    hubOverview: () => request("GET", "/api/hub/overview"),
    clubDetail: (slug) => request("GET", `/api/clubs/${encodeURIComponent(slug)}`),
    inventoryByTag: (tag) => request("GET", `/api/inventory/by-tag/${encodeURIComponent(tag)}`),
    alumniOverview: (club) => request("GET", club ? `/api/alumni/overview?club=${encodeURIComponent(club)}` : "/api/alumni/overview"),
    alumniPortal: () => request("GET", "/api/alumni/portal"),
    alumniDirectory: (params = {}) => {
      const p = new URLSearchParams();
      if (params.domain && params.domain !== "all") p.set("domain", params.domain);
      if (params.club && params.club !== "all") p.set("club", params.club);
      if (params.q) p.set("q", params.q);
      if (params.open_only) p.set("open_only", "1");
      const qs = p.toString();
      return request("GET", qs ? `/api/alumni/directory?${qs}` : "/api/alumni/directory");
    },
    updateAlumniDirectoryProfile: (payload) => request("POST", "/api/alumni/profile", payload),
    createMentorshipRequest: (payload) => request("POST", "/api/alumni/mentorship-requests", payload),
    respondMentorshipRequest: (id, payload) => request("POST", `/api/alumni/mentorship-requests/${id}/respond`, payload),
    createQaQuestion: (payload) => request("POST", "/api/alumni/qa/questions", payload),
    moderateQaQuestion: (id, payload) => request("POST", `/api/alumni/qa/questions/${id}/moderate`, payload),
    createQaAnswer: (id, payload) => request("POST", `/api/alumni/qa/questions/${id}/answers`, payload),
    featureQaAnswer: (id, is_featured_by_hod) => request("POST", `/api/alumni/qa/answers/${id}/feature`, { is_featured_by_hod }),
    lookupAlumni: (q) => request("GET", `/api/alumni/lookup?q=${encodeURIComponent(q)}`),
    designChallenges: (params = {}) => {
      const p = new URLSearchParams();
      if (params.club && params.club !== "all") p.set("club", params.club);
      if (params.track && params.track !== "all") p.set("track", params.track);
      if (params.status && params.status !== "all") p.set("status", params.status);
      const qs = p.toString();
      return request("GET", qs ? `/api/alumni/challenges?${qs}` : "/api/alumni/challenges");
    },
    createDesignChallenge: (payload) => request("POST", "/api/alumni/challenges", payload),
    submitChallengeSolution: (id, payload) => request("POST", `/api/alumni/challenges/${id}/submit`, payload),
    reviewChallengeSubmission: (submissionId, payload) =>
      request("POST", `/api/alumni/challenges/submissions/${submissionId}/review`, payload),
    alumniPlaybooks: (params = {}) => {
      const p = new URLSearchParams();
      if (params.club && params.club !== "all") p.set("club", params.club);
      if (params.category && params.category !== "all") p.set("category", params.category);
      if (params.q) p.set("q", params.q);
      const qs = p.toString();
      return request("GET", qs ? `/api/alumni/playbooks?${qs}` : "/api/alumni/playbooks");
    },
    createAlumniPlaybook: (payload) => request("POST", "/api/alumni/playbooks", payload),
    markPlaybookHelpful: (id, payload) => request("POST", `/api/alumni/playbooks/${id}/helpful`, payload || {}),
    createAlumniJob: (payload) => request("POST", "/api/alumni/jobs", payload),
    applyAlumniJob: (id, payload) => request("POST", `/api/alumni/jobs/${id}/interest`, payload),
    updateJobStatus: (id, status) => request("POST", `/api/alumni/jobs/${id}/status`, { status }),
    submitRdCollab: (payload) => request("POST", "/api/alumni/rd", payload),
    reviewRdCollab: (id, payload) => request("POST", `/api/alumni/rd/${id}/review`, payload),
    conferHonor: (payload) => request("POST", "/api/alumni/honors", payload),
    createComponentRequest: (payload) => request("POST", "/api/alumni/component-requests", payload),
    createVoluntaryShipment: (payload) => request("POST", "/api/alumni/voluntary-shipments", payload),
    reviewComponentRequest: (id, approval_status) => request("POST", `/api/alumni/component-requests/${id}/approval`, { approval_status }),
    pledgeComponent: (id, payload) => request("POST", `/api/alumni/component-requests/${id}/pledge`, payload),
    componentPledgeReceipt: (id) => request("GET", `/api/alumni/component-contributions/${id}/receipt`),
    updateShipmentStage: (id, payload) => request("POST", `/api/alumni/component-contributions/${id}/stage`, payload),
    confirmComponentReceipt: (id, payload) => request("POST", `/api/alumni/component-contributions/${id}/receive`, payload || {}),
    idtProjects: (params = {}) => {
      const p = new URLSearchParams();
      if (params.stage && params.stage !== "all") p.set("stage", params.stage);
      if (params.club && params.club !== "all") p.set("club", params.club);
      if (params.q) p.set("q", params.q);
      const qs = p.toString();
      return request("GET", qs ? `/api/idt/projects?${qs}` : "/api/idt/projects");
    },
    createIdtProject: (payload) => request("POST", "/api/idt/projects", payload),
    reviewIdtProject: (id, approval_status) => request("POST", `/api/idt/projects/${id}/approval`, { approval_status }),
    submitIdtFeedback: (id, payload) => request("POST", `/api/idt/projects/${id}/feedback`, payload),
    governanceDashboard: () => request("GET", "/api/governance/dashboard"),
    noDuesReport: (usn) => request("GET", usn ? `/api/reports/no-dues?usn=${encodeURIComponent(usn)}` : "/api/reports/no-dues"),
    annualReport: () => request("GET", "/api/reports/annual"),

    login: (payload) => request("POST", "/api/auth/login", payload),
    demoLogin: (email) => request("POST", "/api/auth/demo-login", { email }),
    registerAlumni: (payload) => request("POST", "/api/auth/register-alumni", payload),
    logout: () => request("POST", "/api/auth/logout"),

    createItem: (payload) => request("POST", "/api/inventory/items", payload),
    issueItem: (payload) => request("POST", "/api/inventory/issue", payload),
    returnItem: (payload) => request("POST", "/api/inventory/return", payload),
    borrowCatalog: (params = {}) => {
      const p = new URLSearchParams();
      if (params.club && params.club !== "all") p.set("club", params.club);
      if (params.category && params.category !== "all") p.set("category", params.category);
      if (params.q) p.set("q", params.q);
      const qs = p.toString();
      return request("GET", qs ? `/api/inventory/borrow-catalog?${qs}` : "/api/inventory/borrow-catalog");
    },
    createBorrowRequest: (payload) => request("POST", "/api/inventory/borrow-requests", payload),
    reviewBorrowRequest: (id, payload) => request("POST", `/api/inventory/borrow-requests/${id}/review`, payload),

    submitAlumniProposal: (payload) => request("POST", "/api/alumni/contributions", payload),
    reviewAlumniProposal: (id, payload) => request("POST", `/api/alumni/contributions/${id}/review`, payload),
    registerWorkshop: (id, payload) => request("POST", `/api/alumni/contributions/${id}/register`, payload),
    createExpertiseNeed: (payload) => request("POST", "/api/alumni/needs", payload),
    volunteerForNeed: (id, payload) => request("POST", `/api/alumni/needs/${id}/volunteer`, payload),

    createPost: (payload) => request("POST", "/api/posts", payload),
    addFleet: (payload) => request("POST", "/api/saosc/fleet", payload),
    submitSafety: (payload) => request("POST", "/api/lakshya/safety", payload),
    reviewSafety: (id, payload) => request("POST", `/api/lakshya/safety/${id}/review`, payload),
    submitPrintJob: (payload) => request("POST", "/api/lakshya/print-jobs", payload),
    updatePrintJob: (id, status) => request("POST", `/api/lakshya/print-jobs/${id}/status`, { status }),
    createBooking: (payload) => request("POST", "/api/parallax/bookings", payload),

    contributors: (club, q) => {
      const p = new URLSearchParams();
      if (club) p.set("club", club);
      if (q) p.set("q", q);
      const qs = p.toString();
      return request("GET", qs ? `/api/contributors?${qs}` : "/api/contributors");
    },
    contributorDossier: (key) => request("GET", `/api/contributors/${encodeURIComponent(key)}`),
    addContribution: (payload) => request("POST", "/api/contributors/contributions", payload),
    updateProfile: (payload) => request("POST", "/api/profile/update", payload),
    createEventMedia: (payload) => request("POST", "/api/events-media", payload),
    addGalleryPhoto: (payload) => request("POST", "/api/gallery", payload),
    uploadMedia: (payload) => request("POST", "/api/media/upload", payload),

    submitApplication: (payload) => request("POST", "/api/applications", payload),
    reviewApplication: (id, payload) => request("POST", `/api/applications/${id}/review`, payload),
    updateMemberRole: (membershipId, payload) => request("POST", `/api/governance/members/${membershipId}/role`, payload),
    batchHandover: (payload) => request("POST", "/api/governance/batch-handover", payload),
  };
})(window);
