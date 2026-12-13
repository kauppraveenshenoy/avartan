/**
 * Shared UI utilities, HTML escaping, Toasts, Modals, and Printable Generators.
 */
(function (global) {
  "use strict";

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, type = "info") {
    const stack = document.getElementById("toast-root");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 4200);
  }

  function openModal({ title, bodyHtml, wide = false, onMount }) {
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-panel ${wide ? "wide" : ""}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button class="modal-close" type="button" id="modal-close-btn" aria-label="Close">&times;</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
      </div>
    `;
    root.classList.remove("hidden");
    root.setAttribute("aria-hidden", "false");

    const closeBtn = document.getElementById("modal-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    root.onclick = (e) => {
      if (e.target === root) closeModal();
    };
    if (typeof onMount === "function") onMount(root);
  }

  function closeModal() {
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.classList.add("hidden");
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = "";
  }

  function roleBadge(role) {
    const map = {
      hod: ["HOD · Super Admin", "badge-blue"],
      faculty: ["Faculty", "badge-blue"],
      faculty_coordinator: ["Faculty Coordinator", "badge-blue"],
      club_lead: ["Club Lead", "badge-green"],
      custodian: ["Lab Custodian", "badge-green"],
      member: ["Selected Member", "badge-slate"],
      student: ["Aeronautical Student", "badge-slate"],
      alumni: ["Verified Alumnus", "badge-amber"],
      alumni_mentor: ["Alumni Mentor", "badge-amber"],
    };
    const [label, cls] = map[role] || [role || "Guest", "badge-slate"];
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }

  function statusBadge(status) {
    const s = String(status || "");
    if (["Good", "Flight Ready", "approved", "CLEARED", "Confirmed", "Completed", "returned", "matched", "Cleared", "Cleared for Assembly"].includes(s)) {
      return `<span class="badge badge-green">${esc(s)}</span>`;
    }
    if (["Needs Calibration", "pending", "Queued", "Printing", "PENDING RETURN", "In Maintenance", "open", "Design Phase", "Field Drop Testing", "Static Fire Qualified"].includes(s)) {
      return `<span class="badge badge-amber">${esc(s)}</span>`;
    }
    if (["Damaged", "damaged_return", "declined", "rejected", "flagged", "HOLD — OVERDUE", "HOLD — DAMAGED ITEM"].includes(s)) {
      return `<span class="badge badge-red">${esc(s)}</span>`;
    }
    if (["issued", "consumed", "completed"].includes(s)) {
      return `<span class="badge badge-blue">${esc(s)}</span>`;
    }
    return `<span class="badge badge-slate">${esc(s)}</span>`;
  }

  function defaultDueDate(daysAhead = 7) {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return d.toISOString().slice(0, 10);
  }

  // ---------------------------------------------------------------------------
  // Printable QR Label Sheet for Lab Shelves (SAOSC / Lakshya / Parallax)
  // ---------------------------------------------------------------------------
  function openPrintableQRSheet(items, clubName) {
    const win = window.open("", "_blank", "width=900,height=720");
    if (!win) {
      showToast("Popup blocked — please allow popups to print QR label sheets.", "error");
      return;
    }
    const cards = items
      .map((item) => {
        const payload = `AVARTAN|${item.asset_tag}`;
        const svg = global.AvartanQR.renderQRCodeSVG(payload, 128, "#0B1D3A");
        return `
          <div class="sticker">
            <div class="sticker-club">${esc(clubName)} · AVARTAN</div>
            ${svg}
            <div class="sticker-tag">${esc(item.asset_tag)}</div>
            <div class="sticker-name">${esc(item.name)}</div>
            <div class="sticker-bin">${esc(item.bin_location)}</div>
          </div>
        `;
      })
      .join("");

    win.document.write(`<!DOCTYPE html>
      <html>
      <head>
        <title>${esc(clubName)} — Printable QR Asset Stickers</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 20px; color: #0B1D3A; }
          .head { display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #0B1D3A; padding-bottom:10px; margin-bottom:18px; }
          .grid { display:grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
          .sticker { border: 1.5px dashed #64748b; border-radius: 10px; padding: 12px 10px; text-align:center; page-break-inside:avoid; }
          .sticker-club { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; color: #475569; margin-bottom: 4px; }
          .sticker-tag { font-family: ui-monospace, monospace; font-size: 13px; font-weight: 800; margin-top: 4px; }
          .sticker-name { font-size: 11px; font-weight: 600; margin-top: 2px; color: #1e293b; }
          .sticker-bin { font-size: 10px; color: #64748b; margin-top: 2px; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="head">
          <div>
            <h2 style="margin:0;">${esc(clubName)} — Lab Shelf QR Asset Labels</h2>
            <div style="font-size:12px;color:#475569;">Department of Aeronautical Engineering, Srinivas Institute of Technology</div>
          </div>
          <button class="no-print" onclick="window.print()" style="padding:8px 16px;font-weight:700;cursor:pointer;">Print Labels</button>
        </div>
        <div class="grid">${cards}</div>
      </body>
      </html>`);
    win.document.close();
  }

  // ---------------------------------------------------------------------------
  // QR Asset Detail + Quick Issue/Return Drawer Modal
  // ---------------------------------------------------------------------------
  function openAssetQRModal(item, history, canManage, onRefresh) {
    const qrPayload = `AVARTAN|${item.asset_tag}`;
    const qrSvg = global.AvartanQR.renderQRCodeSVG(qrPayload, 176, "#0B1D3A");
    const activeLoans = (history || []).filter((h) => h.status === "issued");

    const histRows = (history || []).length
      ? history
          .map(
            (h) => `
          <tr>
            <td><strong>${esc(h.borrower_name)}</strong><br/><span class="mono" style="font-size:0.76rem;color:var(--ink-subtle)">${esc(h.borrower_usn)}</span></td>
            <td>${esc(h.quantity)} ${esc(item.unit)}</td>
            <td>${esc(h.purpose)}</td>
            <td>${esc((h.issued_at || "").slice(0, 10))}${h.due_date ? `<br/><small>Due: ${esc(h.due_date)}</small>` : ""}</td>
            <td>${statusBadge(h.is_overdue ? `OVERDUE (${h.days_overdue}d)` : h.status)}</td>
            <td>
              ${
                canManage && h.status === "issued"
                  ? `<button class="btn btn-success btn-xs" data-return-tx="${h.id}">Process Return</button>`
                  : `<span style="font-size:0.78rem;color:var(--ink-subtle)">${esc(h.return_condition || "—")}</span>`
              }
            </td>
          </tr>
        `
          )
          .join("")
      : `<tr><td colspan="6" class="empty-state">No logbook transactions recorded yet for this component.</td></tr>`;

    openModal({
      title: `Asset QR & Audit Trail — ${item.asset_tag}`,
      wide: true,
      bodyHtml: `
        <div class="grid-2" style="align-items:start;margin-bottom:18px;">
          <div class="qr-sticker-card">
            <div style="font-size:0.72rem;font-weight:800;letter-spacing:0.08em;color:var(--ink-subtle);">${esc(item.club_slug.toUpperCase())} · AVARTAN</div>
            ${qrSvg}
            <div class="mono" style="font-weight:800;font-size:1rem;">${esc(item.asset_tag)}</div>
            <div style="font-size:0.82rem;color:var(--ink-muted);">${esc(item.bin_location)}</div>
            <button type="button" class="btn btn-secondary btn-xs" id="btn-print-single-qr" style="margin-top:8px;">Print Sticker</button>
          </div>
          <div>
            <h4 style="margin:0 0 6px;font-size:1.05rem;">${esc(item.name)}</h4>
            <p style="margin:0 0 10px;color:var(--ink-muted);font-size:0.88rem;">${esc(item.specs || "Standard aeronautical lab hardware.")}</p>
            <div class="chip-row" style="margin-bottom:12px;">
              <span class="chip">${esc(item.category)}</span>
              <span class="chip">Stock: ${esc(item.available_qty)} / ${esc(item.total_qty)} ${esc(item.unit)}</span>
              ${statusBadge(item.condition_status)}
              ${item.requires_faculty_signoff ? `<span class="badge badge-red">Faculty Sign-Off Mandatory</span>` : ""}
              ${!item.allow_non_member_borrow ? `<span class="badge badge-amber">Selected Members Only</span>` : `<span class="badge badge-blue">Open to Aero Students (USN)</span>`}
            </div>
            ${
              canManage
                ? `<div class="toolbar-group">
                    <button type="button" class="btn btn-primary btn-sm" id="btn-quick-issue-from-qr">
                      ${item.item_type === "consumable" || item.item_type === "controlled" ? "Log Stock Deduction" : "Issue Sensor / Component"}
                    </button>
                    ${
                      activeLoans.length > 0
                        ? `<span class="badge badge-amber">${activeLoans.length} Active Loan(s)</span>`
                        : ""
                    }
                  </div>`
                : `<div class="callout callout-info" style="margin:0;">Sign in as a selected <strong>${esc(item.club_slug.toUpperCase())} Custodian / Lead</strong>, Faculty, or HOD to issue or log returns.</div>`
            }
          </div>
        </div>
        <h4 style="margin:0 0 8px;">Chain-of-Custody Audit Log</h4>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Borrower</th><th>Qty</th><th>Purpose</th><th>Date</th><th>Status</th><th>Action / Condition</th></tr>
            </thead>
            <tbody>${histRows}</tbody>
          </table>
        </div>
      `,
      onMount(root) {
        const printBtn = root.querySelector("#btn-print-single-qr");
        if (printBtn) {
          printBtn.addEventListener("click", () => openPrintableQRSheet([item], item.club_slug.toUpperCase()));
        }
        const issueBtn = root.querySelector("#btn-quick-issue-from-qr");
        if (issueBtn) {
          issueBtn.addEventListener("click", () => openIssueModal(item, onRefresh));
        }
        root.querySelectorAll("[data-return-tx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const txId = Number(btn.getAttribute("data-return-tx"));
            const tx = history.find((x) => x.id === txId);
            if (tx) openReturnModal(tx, onRefresh);
          });
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Issue / Consume Hardware Modal
  // ---------------------------------------------------------------------------
  function openIssueModal(item, onSuccess) {
    const isConsumable = item.item_type === "consumable" || item.item_type === "controlled";
    openModal({
      title: isConsumable
        ? `Log Stock Usage — ${item.asset_tag}`
        : `Issue Lab Component — ${item.asset_tag}`,
      bodyHtml: `
        <div class="callout callout-info">
          <strong>${esc(item.name)}</strong> · Available: <strong>${esc(item.available_qty)} / ${esc(item.total_qty)} ${esc(item.unit)}</strong> (${esc(item.bin_location)})
        </div>
        <form id="issue-form" class="form-grid">
          <div class="form-field">
            <label>Borrower Student Name *</label>
            <input class="input" name="borrower_name" required placeholder="e.g., Meghana Bhat" />
          </div>
          <div class="form-field">
            <label>Student USN *</label>
            <input class="input mono" name="borrower_usn" required placeholder="e.g., 4SN24AE018" />
          </div>
          <div class="form-field">
            <label>Borrower Email</label>
            <input class="input" type="email" name="borrower_email" placeholder="student@sitmng.ac.in" />
          </div>
          <div class="form-field">
            <label>Quantity (${esc(item.unit)}) *</label>
            <input class="input" type="number" name="quantity" min="1" max="${esc(item.available_qty)}" value="1" required />
          </div>
          ${
            !isConsumable
              ? `<div class="form-field">
                  <label>Expected Return Date *</label>
                  <input class="input" type="date" name="due_date" value="${defaultDueDate(7)}" required />
                </div>`
              : ""
          }
          <div class="form-field ${isConsumable ? "full" : ""}">
            <label>Project / Competition / Lab Purpose *</label>
            <input class="input" name="purpose" required placeholder="e.g., SAE Aero Quadcopter Bench Test" />
          </div>
          <div class="form-field full">
            <label>Custodian Handover Notes (cables, condition, accessories)</label>
            <input class="input" name="notes" placeholder="e.g., Includes I2C jumper cable and protective case" />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;margin-top:6px;">
            <button type="button" class="btn btn-secondary" id="cancel-issue">Cancel</button>
            <button type="submit" class="btn btn-primary">${isConsumable ? "Record Usage" : "Confirm Issue in Logbook"}</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-issue").addEventListener("click", closeModal);
        root.querySelector("#issue-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.issueItem({
              item_id: item.id,
              borrower_name: fd.get("borrower_name"),
              borrower_usn: fd.get("borrower_usn"),
              borrower_email: fd.get("borrower_email"),
              quantity: Number(fd.get("quantity")),
              due_date: fd.get("due_date") || undefined,
              purpose: fd.get("purpose"),
              notes: fd.get("notes"),
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Process Return Modal
  // ---------------------------------------------------------------------------
  function openReturnModal(tx, onSuccess) {
    openModal({
      title: `Process Return — ${tx.asset_tag}`,
      bodyHtml: `
        <div class="callout">
          <strong>${esc(tx.item_name)}</strong> (×${esc(tx.quantity)})<br/>
          Borrowed by <strong>${esc(tx.borrower_name)}</strong> (<span class="mono">${esc(tx.borrower_usn)}</span>) for <em>${esc(tx.purpose)}</em>
        </div>
        <form id="return-form" class="form-grid">
          <div class="form-field full">
            <label>Inspected Return Condition *</label>
            <select class="select" name="return_condition" required>
              <option value="Good">Good — Return to Available Lab Stock</option>
              <option value="Needs Calibration">Needs Calibration — Flag for Custodian Calibration</option>
              <option value="Damaged">Damaged — Quarantine & Escalate to HOD/Faculty</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Custodian Inspection Notes</label>
            <textarea class="textarea" name="notes" placeholder="e.g., Pins intact, tested on bench, returned with box."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-ret">Cancel</button>
            <button type="submit" class="btn btn-success">Confirm Return & Close Log</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-ret").addEventListener("click", closeModal);
        root.querySelector("#return-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.returnItem({
              transaction_id: tx.id,
              return_condition: fd.get("return_condition"),
              notes: fd.get("notes"),
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Add New Inventory Item Modal
  // ---------------------------------------------------------------------------
  function openAddItemModal(clubSlug, onSuccess) {
    const prefix = clubSlug === "saosc" ? "SAOSC" : clubSlug === "lakshya" ? "LAK" : "PAR";
    openModal({
      title: `Register New Hardware — ${clubSlug.toUpperCase()}`,
      bodyHtml: `
        <form id="add-item-form" class="form-grid">
          <div class="form-field">
            <label>Asset Tag (QR ID) *</label>
            <input class="input mono" name="asset_tag" required placeholder="${prefix}-SNS-09" />
          </div>
          <div class="form-field">
            <label>Component Name *</label>
            <input class="input" name="name" required placeholder="e.g., BMP388 Precision Barometer" />
          </div>
          <div class="form-field">
            <label>Category *</label>
            <input class="input" name="category" required placeholder="Sensor / Actuator / Avionics / XR Headset" />
          </div>
          <div class="form-field">
            <label>Tracking Type *</label>
            <select class="select" name="item_type">
              <option value="returnable">Returnable Hardware (Logbook Issue/Return)</option>
              <option value="consumable">Consumable Material (Filament / Parts Deduction)</option>
              <option value="controlled">Controlled Stock (Mandatory Faculty Sign-Off)</option>
              <option value="xr_rig">XR Rig / Lab Workstation (Slot Bookable)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Total Quantity *</label>
            <input class="input" type="number" name="total_qty" min="1" value="5" required />
          </div>
          <div class="form-field">
            <label>Unit</label>
            <input class="input" name="unit" value="units" placeholder="units / modules / spools" />
          </div>
          <div class="form-field full">
            <label>Lab Shelf / Bin Location *</label>
            <input class="input" name="bin_location" required placeholder="e.g., Bin B6 — Barometric Sensors" />
          </div>
          <div class="form-field full">
            <label>Technical Specifications</label>
            <input class="input" name="specs" placeholder="Voltage, interface (I2C/SPI/CAN), range, calibration notes" />
          </div>
          <div class="form-field">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="allow_non_member_borrow" checked /> Allow non-member Aeronautical students (logged via USN)
            </label>
          </div>
          <div class="form-field">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="requires_faculty_signoff" /> Require Faculty / HOD Sign-Off
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-add-item">Cancel</button>
            <button type="submit" class="btn btn-primary">Save & Generate QR Tag</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-add-item").addEventListener("click", closeModal);
        root.querySelector("#add-item-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.createItem({
              club_slug: clubSlug,
              asset_tag: fd.get("asset_tag"),
              name: fd.get("name"),
              category: fd.get("category"),
              item_type: fd.get("item_type"),
              total_qty: Number(fd.get("total_qty")),
              unit: fd.get("unit"),
              bin_location: fd.get("bin_location"),
              specs: fd.get("specs"),
              allow_non_member_borrow: fd.get("allow_non_member_borrow") === "on",
              requires_faculty_signoff: fd.get("requires_faculty_signoff") === "on",
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Alumni Non-Monetary Workshop / Tech Talk Proposal Modal
  // ---------------------------------------------------------------------------
  function openAlumniProposalModal(user, defaultClub, onSuccess) {
    openModal({
      title: "Propose a Workshop, Tech Talk or Design Review (Non-Monetary)",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>Strictly Non-Monetary Policy:</strong> Avartan clubs do not solicit or accept financial donations here. Thank you for investing your <em>time, technical workshops, tech talks, and mentorship</em> in our students!
        </div>
        <form id="alumni-proposal-form" class="form-grid">
          <div class="form-field">
            <label>Your Full Name *</label>
            <input class="input" name="alumni_name" required value="${esc(user ? user.full_name : "")}" placeholder="e.g., Deepak M. K." />
          </div>
          <div class="form-field">
            <label>Email Address *</label>
            <input class="input" type="email" name="alumni_email" required value="${esc(user ? user.email : "")}" placeholder="you@company.com" />
          </div>
          <div class="form-field">
            <label>SIT Graduation Batch Year</label>
            <input class="input" type="number" name="alumni_batch" value="${esc(user && user.batch_year ? user.batch_year : "")}" placeholder="e.g., 2020" />
          </div>
          <div class="form-field">
            <label>Current Organization & Role *</label>
            <input class="input" name="alumni_org" required value="${esc(user ? user.company_or_title : "")}" placeholder="e.g., Propulsion Engineer, HAL / Startup" />
          </div>
          <div class="form-field">
            <label>Contribution Format *</label>
            <select class="select" name="contribution_type" required>
              <option value="Hands-On Workshop">Hands-On Workshop</option>
              <option value="Tech Talk / Guest Lecture">Tech Talk / Guest Lecture</option>
              <option value="Project Design Review">Project Design Review</option>
              <option value="Competition Mock Jury">Competition Mock Jury</option>
              <option value="Industry Problem Statement">Industry Problem Statement</option>
            </select>
          </div>
          <div class="form-field">
            <label>Target Club *</label>
            <select class="select" name="club_slug" required>
              <option value="saosc" ${defaultClub === "saosc" ? "selected" : ""}>SAOSC (Drones & RC Planes)</option>
              <option value="lakshya" ${defaultClub === "lakshya" ? "selected" : ""}>Srinivas Lakshya Innovation Centre (Rockets/CubeSats)</option>
              <option value="parallax" ${defaultClub === "parallax" ? "selected" : ""}>Aero Parallax (AR/VR in Aero)</option>
              <option value="all" ${!defaultClub || defaultClub === "hub" ? "selected" : ""}>Department-Wide (All Aero Students)</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Session / Workshop Title *</label>
            <input class="input" name="title" required placeholder="e.g., Hands-On PX4 Autonomous Flight Log Debugging" />
          </div>
          <div class="form-field full">
            <label>Technical Abstract & What Students Will Learn *</label>
            <textarea class="textarea" name="abstract" required placeholder="Describe topics covered, demos, or design deliverables students will gain..."></textarea>
          </div>
          <div class="form-field">
            <label>Delivery Mode *</label>
            <select class="select" name="delivery_mode" required>
              <option value="On-Campus at SIT">On-Campus at SIT, Mangaluru</option>
              <option value="Live Online">Live Online (Zoom / Meet)</option>
              <option value="Hybrid">Hybrid (Online + Lab Bench)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Proposed Date *</label>
            <input class="input" type="date" name="proposed_date" value="${defaultDueDate(14)}" required />
          </div>
          <div class="form-field">
            <label>Duration</label>
            <input class="input" name="duration_hours" value="2 Hours" placeholder="e.g., 2 Hours / Half-Day" />
          </div>
          <div class="form-field">
            <label>Recommended Seat Cap</label>
            <input class="input" type="number" name="max_seats" value="40" min="5" max="250" />
          </div>
          <div class="form-field full">
            <label>Student Prerequisites / Software Needed</label>
            <input class="input" name="prerequisites" value="Open to selected club members and interested Aeronautical students" />
          </div>
          <div class="form-field full">
            <label class="checkbox-card">
              <input type="checkbox" name="non_monetary_confirmed" checked required />
              <span><strong>Non-Monetary Pledge:</strong> I confirm this contribution is purely voluntary knowledge-sharing (workshop, tech talk, design review, or mentorship) with zero monetary solicitation or sponsorship obligation.</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-al-prop">Cancel</button>
            <button type="submit" class="btn btn-primary">Submit Proposal to HOD</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-al-prop").addEventListener("click", closeModal);
        root.querySelector("#alumni-proposal-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.submitAlumniProposal({
              alumni_name: fd.get("alumni_name"),
              alumni_email: fd.get("alumni_email"),
              alumni_batch: fd.get("alumni_batch"),
              alumni_org: fd.get("alumni_org"),
              contribution_type: fd.get("contribution_type"),
              club_slug: fd.get("club_slug"),
              title: fd.get("title"),
              abstract: fd.get("abstract"),
              delivery_mode: fd.get("delivery_mode"),
              proposed_date: fd.get("proposed_date"),
              duration_hours: fd.get("duration_hours"),
              max_seats: Number(fd.get("max_seats") || 40),
              prerequisites: fd.get("prerequisites"),
              non_monetary_confirmed: fd.get("non_monetary_confirmed") === "on",
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Alumni Volunteer on Open Lab Expertise Need Modal
  // ---------------------------------------------------------------------------
  function openVolunteerNeedModal(need, user, onSuccess) {
    openModal({
      title: `Volunteer to Help ${need.club_short_name} (Non-Monetary)`,
      bodyHtml: `
        <div class="callout">
          <strong>${esc(need.title)}</strong> (${esc(need.contribution_type)})<br/>
          <span style="color:var(--ink-muted)">${esc(need.description)}</span>
        </div>
        <form id="volunteer-need-form" class="form-grid">
          <div class="form-field">
            <label>Your Name *</label>
            <input class="input" name="alumni_name" required value="${esc(user ? user.full_name : "")}" />
          </div>
          <div class="form-field">
            <label>Email *</label>
            <input class="input" type="email" name="alumni_email" required value="${esc(user ? user.email : "")}" />
          </div>
          <div class="form-field">
            <label>SIT Batch Year</label>
            <input class="input" type="number" name="alumni_batch" value="${esc(user && user.batch_year ? user.batch_year : "")}" placeholder="e.g., 2021" />
          </div>
          <div class="form-field">
            <label>Organization & Role *</label>
            <input class="input" name="alumni_org" required value="${esc(user ? user.company_or_title : "")}" placeholder="e.g., Aero Engineer, Company" />
          </div>
          <div class="form-field">
            <label>Delivery Mode *</label>
            <select class="select" name="delivery_mode">
              <option value="Live Online">Live Online</option>
              <option value="On-Campus at SIT">On-Campus at SIT</option>
              <option value="Hybrid">Hybrid</option>
            </select>
          </div>
          <div class="form-field">
            <label>Preferred Date *</label>
            <input class="input" type="date" name="proposed_date" value="${defaultDueDate(10)}" required />
          </div>
          <div class="form-field full">
            <label>Short Note for the Lab Team & HOD</label>
            <textarea class="textarea" name="note" placeholder="Share how you'd like to structure the workshop or design review..."></textarea>
          </div>
          <div class="form-field full">
            <label class="checkbox-card">
              <input type="checkbox" name="non_monetary_confirmed" checked required />
              <span>Confirmed: Voluntary non-monetary technical mentorship / session (no financial contribution involved).</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-vol">Cancel</button>
            <button type="submit" class="btn btn-primary">Confirm Volunteer Slot</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-vol").addEventListener("click", closeModal);
        root.querySelector("#volunteer-need-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.volunteerForNeed(need.id, {
              alumni_name: fd.get("alumni_name"),
              alumni_email: fd.get("alumni_email"),
              alumni_batch: fd.get("alumni_batch"),
              alumni_org: fd.get("alumni_org"),
              delivery_mode: fd.get("delivery_mode"),
              proposed_date: fd.get("proposed_date"),
              note: fd.get("note"),
              non_monetary_confirmed: fd.get("non_monetary_confirmed") === "on",
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Student Workshop RSVP Modal
  // ---------------------------------------------------------------------------
  function openWorkshopRSVPModal(session, user, onSuccess) {
    openModal({
      title: `Register Seat — ${session.title}`,
      bodyHtml: `
        <div class="callout callout-info">
          <strong>${esc(session.contribution_type)}</strong> by <strong>${esc(session.alumni_name)}</strong> (${esc(session.alumni_org)})<br/>
          Date: <strong>${esc(session.proposed_date)}</strong> · ${esc(session.duration_hours)} · ${esc(session.delivery_mode)}
        </div>
        <form id="rsvp-form" class="form-grid">
          <div class="form-field">
            <label>Student Name *</label>
            <input class="input" name="student_name" required value="${esc(user ? user.full_name : "")}" placeholder="Your full name" />
          </div>
          <div class="form-field">
            <label>USN *</label>
            <input class="input mono" name="usn" required value="${esc(user && user.usn ? user.usn : "")}" placeholder="e.g., 4SN24AE018" />
          </div>
          <div class="form-field full">
            <label>Email *</label>
            <input class="input" type="email" name="email" required value="${esc(user ? user.email : "")}" placeholder="student@sitmng.ac.in" />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-rsvp">Cancel</button>
            <button type="submit" class="btn btn-primary">Confirm Free Seat</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-rsvp").addEventListener("click", closeModal);
        root.querySelector("#rsvp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.registerWorkshop(session.id, {
              student_name: fd.get("student_name"),
              usn: fd.get("usn"),
              email: fd.get("email"),
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Sign-In, Alumni Sign-Up & 1-Click Role Preview Modal
  // ---------------------------------------------------------------------------
  function openAuthModal(demoAccounts, onAuthChange) {
    const demoHtml = (demoAccounts || [])
      .map(
        (acc) => `
        <button type="button" class="demo-card" data-demo-email="${esc(acc.email)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
            <strong>${esc(acc.full_name)}</strong>
            ${roleBadge(acc.global_role)}
          </div>
          <small>${esc(acc.company_or_title || acc.email)}</small>
          ${acc.club_roles ? `<small class="mono" style="color:var(--accent);margin-top:2px;">${esc(acc.club_roles)}</small>` : ""}
        </button>
      `
      )
      .join("");

    openModal({
      title: "Sign In to Avartan — SIT Aeronautical Platform",
      wide: true,
      bodyHtml: `
        <div class="subtab-bar" id="auth-tabs">
          <button type="button" class="subtab-btn active" data-auth-tab="demo">1-Click Role Preview</button>
          <button type="button" class="subtab-btn" data-auth-tab="login">Email / USN Sign In</button>
          <button type="button" class="subtab-btn" data-auth-tab="alumni">Register as SIT Alumnus</button>
        </div>

        <div id="auth-panel-demo">
          <p style="margin:0 0 8px;color:var(--ink-muted);font-size:0.86rem;">
            Switch instantly between HOD, Faculty Coordinator, Selected Club Custodians, Non-Member Student, and Verified Alumni roles to test every permission level (default demo password: <code class="mono">avartan2026</code>).
          </p>
          <div class="demo-grid">${demoHtml}</div>
        </div>

        <div id="auth-panel-login" class="hidden">
          <form id="login-form" class="form-grid">
            <div class="form-field full">
              <label>College Email or Student USN *</label>
              <input class="input" name="identifier" required placeholder="hod.aero@sitmng.ac.in or 4SN23AE014" />
            </div>
            <div class="form-field full">
              <label>Password *</label>
              <input class="input" type="password" name="password" required placeholder="••••••••" />
            </div>
            <div class="form-field full" style="flex-direction:row;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">Sign In</button>
            </div>
          </form>
        </div>

        <div id="auth-panel-alumni" class="hidden">
          <form id="alumni-reg-form" class="form-grid">
            <div class="form-field">
              <label>Full Name *</label>
              <input class="input" name="full_name" required placeholder="Your full name" />
            </div>
            <div class="form-field">
              <label>Email *</label>
              <input class="input" type="email" name="email" required placeholder="alumnus@domain.com" />
            </div>
            <div class="form-field">
              <label>Graduation Batch Year *</label>
              <input class="input" type="number" name="batch_year" required placeholder="e.g., 2020" />
            </div>
            <div class="form-field">
              <label>Current Organization & Role *</label>
              <input class="input" name="company_or_title" required placeholder="e.g., Flight Test Engineer, Company" />
            </div>
            <div class="form-field">
              <label>Former Club (Optional)</label>
              <select class="select" name="former_club">
                <option value="">Department General</option>
                <option value="saosc">SAOSC</option>
                <option value="lakshya">Srinivas Lakshya Innovation Centre</option>
                <option value="parallax">Aero Parallax</option>
              </select>
            </div>
            <div class="form-field">
              <label>Create Password *</label>
              <input class="input" type="password" name="password" required minlength="6" />
            </div>
            <div class="form-field full">
              <label class="checkbox-card">
                <input type="checkbox" name="non_monetary_pledge" checked required />
                <span>I understand Avartan's Alumni Circle is strictly <strong>non-monetary</strong>—focused exclusively on workshops, tech talks, design reviews, and student mentorship.</span>
              </label>
            </div>
            <div class="form-field full" style="flex-direction:row;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary">Create Verified Alumni Profile</button>
            </div>
          </form>
        </div>
      `,
      onMount(root) {
        const tabs = root.querySelectorAll("[data-auth-tab]");
        const panels = {
          demo: root.querySelector("#auth-panel-demo"),
          login: root.querySelector("#auth-panel-login"),
          alumni: root.querySelector("#auth-panel-alumni"),
        };
        tabs.forEach((t) => {
          t.addEventListener("click", () => {
            const key = t.getAttribute("data-auth-tab");
            tabs.forEach((b) => b.classList.toggle("active", b === t));
            Object.entries(panels).forEach(([k, p]) => p.classList.toggle("hidden", k !== key));
          });
        });

        root.querySelectorAll("[data-demo-email]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            try {
              const res = await global.AvartanAPI.demoLogin(btn.getAttribute("data-demo-email"));
              showToast(`Signed in as ${res.user.full_name}`, "success");
              closeModal();
              if (onAuthChange) onAuthChange();
            } catch (err) {
              showToast(err.message, "error");
            }
          });
        });

        root.querySelector("#login-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.login({
              identifier: fd.get("identifier"),
              password: fd.get("password"),
            });
            showToast(`Welcome back, ${res.user.full_name}`, "success");
            closeModal();
            if (onAuthChange) onAuthChange();
          } catch (err) {
            showToast(err.message, "error");
          }
        });

        root.querySelector("#alumni-reg-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.registerAlumni({
              full_name: fd.get("full_name"),
              email: fd.get("email"),
              batch_year: fd.get("batch_year"),
              company_or_title: fd.get("company_or_title"),
              former_club: fd.get("former_club"),
              password: fd.get("password"),
              non_monetary_pledge: fd.get("non_monetary_pledge") === "on",
            });
            showToast(`Welcome to Avartan Alumni Circle, ${res.user.full_name}!`, "success");
            closeModal();
            if (onAuthChange) onAuthChange();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Publish Lab Milestone / Post Expertise Need Modals
  // ---------------------------------------------------------------------------
  function openPostProgressModal(clubSlug, onSuccess) {
    openModal({
      title: `Publish Lab Progress Update — ${clubSlug.toUpperCase()}`,
      bodyHtml: `
        <form id="post-progress-form" class="form-grid">
          <div class="form-field full">
            <label>Milestone Title *</label>
            <input class="input" name="title" required placeholder="e.g., Successful Autonomous Waypoint Test at SIT Field" />
          </div>
          <div class="form-field">
            <label>Category *</label>
            <select class="select" name="category">
              <option value="Flight Test">Flight Test</option>
              <option value="Competition">Competition</option>
              <option value="Propulsion Test">Propulsion Test</option>
              <option value="XR Milestone">XR Milestone</option>
              <option value="Workshop">Workshop</option>
              <option value="Avionics">Avionics</option>
            </select>
          </div>
          <div class="form-field">
            <label>Highlight Metric Badge</label>
            <input class="input" name="metrics_badge" placeholder="e.g., 1st Place · 22 Teams or 850m Apogee" />
          </div>
          <div class="form-field full">
            <label>Engineering Summary (Visible to Alumni & Department Hub) *</label>
            <textarea class="textarea" name="summary" required placeholder="Share technical progress, outcomes, and student credits..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-post">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish to Subdomain & Hub</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-post").addEventListener("click", closeModal);
        root.querySelector("#post-progress-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.createPost({
              club_slug: clubSlug,
              title: fd.get("title"),
              category: fd.get("category"),
              metrics_badge: fd.get("metrics_badge"),
              summary: fd.get("summary"),
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  function openPostNeedModal(clubSlug, onSuccess) {
    openModal({
      title: `Post Alumni Expertise Need (Non-Monetary) — ${clubSlug.toUpperCase()}`,
      bodyHtml: `
        <div class="callout callout-info">
          Request specific technical guidance, workshops, or design reviews from Avartan alumni. <strong>No monetary requests permitted.</strong>
        </div>
        <form id="post-need-form" class="form-grid">
          <div class="form-field full">
            <label>Expertise / Workshop Topic Needed *</label>
            <input class="input" name="title" required placeholder="e.g., Composite Wing Layup & Structural Testing Session" />
          </div>
          <div class="form-field">
            <label>Format *</label>
            <select class="select" name="contribution_type">
              <option value="Hands-On Workshop">Hands-On Workshop</option>
              <option value="Tech Talk / Guest Lecture">Tech Talk / Guest Lecture</option>
              <option value="Project Design Review">Project Design Review</option>
              <option value="Competition Mock Jury">Competition Mock Jury</option>
            </select>
          </div>
          <div class="form-field">
            <label>Target Timeframe *</label>
            <input class="input" name="target_timeframe" required placeholder="e.g., Next Month / Before SAE Event" />
          </div>
          <div class="form-field full">
            <label>Technical Context for Alumni *</label>
            <textarea class="textarea" name="description" required placeholder="Explain what your student team is working on and what kind of guidance would help most..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-need">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish to Alumni Board</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-need").addEventListener("click", closeModal);
        root.querySelector("#post-need-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.createExpertiseNeed({
              club_slug: clubSlug,
              title: fd.get("title"),
              contribution_type: fd.get("contribution_type"),
              target_timeframe: fd.get("target_timeframe"),
              description: fd.get("description"),
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) onSuccess();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  function openAnnualReportModal(report) {
    const clubRows = report.clubs
      .map(
        (c) => `
      <tr>
        <td><strong>${esc(c.name)}</strong><br/><span class="mono" style="font-size:0.75rem;">${esc(c.subdomain)}</span></td>
        <td>${esc(c.selected_members)}</td>
        <td>${esc(c.inventory_skus)}</td>
        <td>${esc(c.total_transactions)}</td>
        <td>${esc(c.milestones_published)}</td>
        <td>${esc(c.alumni_sessions)}</td>
      </tr>`
      )
      .join("");

    const sessionRows = report.alumni_sessions
      .map(
        (s) => `
      <tr>
        <td><strong>${esc(s.title)}</strong><br/><small>${esc(s.contribution_type)} · ${esc(s.delivery_mode)}</small></td>
        <td>${esc(s.alumni_name)} ${s.alumni_batch ? `(${esc(s.alumni_batch)})` : ""}<br/><small>${esc(s.alumni_org)}</small></td>
        <td>${esc(s.proposed_date)}</td>
        <td>${statusBadge(s.status)}</td>
      </tr>`
      )
      .join("");

    openModal({
      title: "NAAC / NBA Annual Technical Clubs Activity Summary",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info">
          <strong>${esc(report.department)}</strong> — ${esc(report.institution)}<br/>
          HOD: <strong>${esc(report.hod)}</strong> · Generated: <span class="mono">${esc(report.generated_at)}</span><br/>
          <small>${esc(report.non_monetary_note)}</small>
        </div>
        <h4 style="margin:0 0 8px;">Club Subdomains Operational Summary</h4>
        <div class="table-wrap" style="margin-bottom:18px;">
          <table>
            <thead><tr><th>Club / Subdomain</th><th>Selected Members</th><th>Tracked SKUs</th><th>Logbook Txns</th><th>Milestones</th><th>Alumni Sessions</th></tr></thead>
            <tbody>${clubRows}</tbody>
          </table>
        </div>
        <h4 style="margin:0 0 8px;">Verified Non-Monetary Alumni Workshops & Tech Talks</h4>
        <div class="table-wrap" style="margin-bottom:14px;">
          <table>
            <thead><tr><th>Session</th><th>Alumnus & Organization</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>${sessionRows}</tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-secondary" onclick="window.print()">Print / Save PDF</button>
          <button type="button" class="btn btn-primary" id="close-annual-btn">Done</button>
        </div>
      `,
      onMount(root) {
        root.querySelector("#close-annual-btn").addEventListener("click", closeModal);
      },
    });
  }

  global.AvartanUI = {
    esc,
    showToast,
    openModal,
    closeModal,
    roleBadge,
    statusBadge,
    defaultDueDate,
    openPrintableQRSheet,
    openAssetQRModal,
    openIssueModal,
    openReturnModal,
    openAddItemModal,
    openAlumniProposalModal,
    openVolunteerNeedModal,
    openWorkshopRSVPModal,
    openAuthModal,
    openPostProgressModal,
    openPostNeedModal,
    openAnnualReportModal,
  };
})(window);
