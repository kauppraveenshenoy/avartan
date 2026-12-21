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

  function accessibleClubAccent(clubOrColor, fallback = "#0f766e") {
    const slug =
      clubOrColor && typeof clubOrColor === "object"
        ? String(clubOrColor.slug || clubOrColor.club_slug || clubOrColor.linked_club || "").trim().toLowerCase()
        : "";
    const raw =
      clubOrColor && typeof clubOrColor === "object"
        ? String(clubOrColor.accent_color || "").trim().toLowerCase()
        : String(clubOrColor || "").trim().toLowerCase();

    if (slug === "saosc" || raw === "saosc" || raw === "#0d9488") return "#0f766e";
    if (slug === "lakshya" || raw === "lakshya" || raw === "#ea580c") return "#c2410c";
    if (slug === "parallax" || raw === "parallax" || raw === "#7c3aed") return "#4338ca";
    if (slug === "hub" || raw === "hub") return "#1e3a5f";
    if (slug === "alumni" || raw === "alumni") return "#92400e";
    if (raw === "#0284c7" || slug === "department") return "#0369a1";

    if (/^#[0-9a-f]{3,8}$/i.test(raw)) return raw;
    const fb = String(fallback || "#0f766e").trim().toLowerCase();
    if (fb === "#0d9488") return "#0f766e";
    if (fb === "#ea580c") return "#c2410c";
    if (fb === "#0284c7") return "#0369a1";
    if (fb === "#7c3aed") return "#4338ca";
    return fallback || "#0f766e";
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

  function openModal({ title, bodyHtml, wide = false, narrow = false, onMount }) {
    const root = document.getElementById("modal-root");
    if (!root) return;
    const sizeCls = wide ? "wide" : narrow ? "narrow" : "";
    root.innerHTML = `
      <div class="modal-panel ${sizeCls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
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

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const root = document.getElementById("modal-root");
      if (root && !root.classList.contains("hidden")) closeModal();
    }
  });

  function closeModal() {
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.classList.add("hidden");
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = "";
  }

  function roleBadge(role) {
    const map = {
      hod: ["Head of Department", "badge-blue"],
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
    const labelMap = {
      received: "Received & Verified",
      inducted: "HOD Inducted",
      arrived_sit: "Arrived at SIT Desk",
      in_transit: "In Transit to SIT",
      procured: "Ordered / Dispatched",
      pledged: "Pledged",
      partially_received: "Partially Received",
      pending_hod: "Pending HOD Verification",
      published: "Published",
      open: "Open",
      approved: "Approved",
      approved_issued: "Approved & Issued",
      rejected: "Declined",
      completed: "Completed",
      pending: "Pending Review",
      declined: "Declined",
      matched: "Matched",
      returned: "Returned",
      issued: "Issued",
      consumed: "Consumed",
      damaged_return: "Damaged Return",
    };
    const label = labelMap[s] || s;
    if (["Good", "Flight Ready", "approved", "approved_issued", "CLEARED", "Confirmed", "Completed", "returned", "matched", "Cleared", "Cleared for Assembly", "received", "inducted", "published"].includes(s)) {
      return `<span class="badge badge-green">${esc(label)}</span>`;
    }
    if (["Needs Calibration", "pending", "Queued", "Printing", "PENDING RETURN", "In Maintenance", "Design Phase", "Field Drop Testing", "Static Fire Qualified", "pledged", "procured", "in_transit", "arrived_sit", "partially_received", "pending_hod"].includes(s)) {
      return `<span class="badge badge-amber">${esc(label)}</span>`;
    }
    if (["Damaged", "damaged_return", "declined", "rejected", "flagged", "HOLD — OVERDUE", "HOLD — DAMAGED ITEM"].includes(s)) {
      return `<span class="badge badge-red">${esc(label)}</span>`;
    }
    if (["issued", "consumed", "completed", "open"].includes(s)) {
      return `<span class="badge badge-blue">${esc(label)}</span>`;
    }
    return `<span class="badge badge-slate">${esc(label)}</span>`;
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

    const serialRows = (item.serial_units || []).length
      ? item.serial_units
          .map(
            (s) => `
          <tr>
            <td class="mono" style="font-weight:700;">${esc(s.serial_number)}</td>
            <td>${statusBadge(s.unit_status)}</td>
            <td class="mono">${esc(s.assigned_to_usn || "In Lab Shelf")}</td>
            <td class="mono" style="font-size:0.78rem;">${esc(s.purchase_date || "—")}</td>
            <td class="mono" style="font-size:0.78rem;">${esc(s.calibration_date || "—")}</td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="5" class="empty-state">No individual serial numbers recorded yet.</td></tr>`;

    openModal({
      title: `Hardware Specifications, Serial Numbers & Audit — ${item.asset_tag}`,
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
            ${
              item.image_url
                ? `<img src="${esc(item.image_url)}" alt="${esc(item.name)}" style="width:100%;height:125px;object-fit:cover;border-radius:10px;border:1px solid var(--border);margin-bottom:10px;" />`
                : ""
            }
            <h4 style="margin:0 0 4px;font-size:1.08rem;">${esc(item.name)}</h4>
            <div style="font-size:0.82rem;color:var(--ink-subtle);margin-bottom:8px;">
              ${item.manufacturer ? `Manufacturer: <strong>${esc(item.manufacturer)}</strong>` : ""}
              ${item.model_number ? ` · Model: <span class="mono">${esc(item.model_number)}</span>` : ""}
            </div>
            <p style="margin:0 0 10px;color:var(--ink-muted);font-size:0.88rem;">${esc(item.specs || "Standard aeronautical lab hardware.")}</p>
            ${
              item.donor_name
                ? `<div class="donor-inventory-banner" style="margin-bottom:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                      <span class="mono" style="font-size:0.68rem;color:#7dd3fc;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">Alumni Contributed Laboratory Asset</span>
                      ${item.hod_receipt_code ? `<span class="mono" style="font-size:0.7rem;color:#fde68a;">${esc(item.hod_receipt_code)}</span>` : ""}
                    </div>
                    <div style="font-size:0.88rem;color:#ffffff;font-weight:700;">
                      Contributed by ${esc(item.donor_name)}${item.donor_batch ? ` (Batch of ${esc(item.donor_batch)})` : ""}
                    </div>
                    <div style="font-size:0.78rem;color:rgba(226,232,240,0.86);margin-top:2px;">
                      ${esc(item.donor_org || "SIT Aeronautical Engineering Alumnus")}${item.donor_reg_no ? ` · <span class="mono">${esc(item.donor_reg_no)}</span>` : ""}
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:7px;">
                      <span style="font-size:0.72rem;color:#6ee7b7;">Authenticated by Dr. Praveen Shenoy (Head of Department)</span>
                      ${item.donor_linkedin ? `<a class="social-btn linkedin" style="padding:3px 9px;font-size:0.72rem;" href="${esc(item.donor_linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>` : ""}
                    </div>
                  </div>`
                : ""
            }
            <div class="chip-row" style="margin-bottom:12px;">
              <span class="chip">${esc(item.category)}</span>
              <span class="chip">Total: ${esc(item.total_qty)} · Available: ${esc(item.available_qty)} ${esc(item.unit)}</span>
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
                : `<div class="callout callout-info" style="margin:0;">Read-only Lab Member view. Custodians, Leads, Faculty, or HOD can issue or log returns.</div>`
            }
          </div>
        </div>
        <h4 style="margin:0 0 8px;">Individual Serial Number Registry (${(item.serial_units || []).length} Units)</h4>
        <div class="table-wrap" style="margin-bottom:18px;">
          <table>
            <thead>
              <tr><th>Serial Number</th><th>Unit Status</th><th>Holder / USN</th><th>Acquired</th><th>Last Calibrated</th></tr>
            </thead>
            <tbody>${serialRows}</tbody>
          </table>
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
  // Issue / Consume Hardware Modal (Custodians / HOD — Auto-Maps Borrower USN)
  // ---------------------------------------------------------------------------
  function openIssueModal(item, onSuccess) {
    const isConsumable = item.item_type === "consumable" || item.item_type === "controlled";
    const availSerials =
      (item.serial_units || []).length > 0
        ? item.serial_units.filter((s) => s.unit_status === "Available").map((s) => s.serial_number)
        : item.available_serials || [];
    openModal({
      title: isConsumable
        ? `Log Stock Usage — ${item.asset_tag}`
        : `Issue Lab Component — ${item.asset_tag}`,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>${esc(item.name)}</strong> · Available: <strong>${esc(item.available_qty)} / ${esc(item.total_qty)} ${esc(item.unit)}</strong> (${esc(item.bin_location)})
        </div>
        <div id="issue-borrower-slot" style="margin-bottom:14px;"></div>
        <form id="issue-form" class="form-grid">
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
          ${
            availSerials.length
              ? `<div class="form-field full">
                  <label>Specific Unit Serial Number (Auto-picks next available if omitted)</label>
                  <select class="select mono" name="serial_number">
                    <option value="">Auto-assign next available serial unit</option>
                    ${availSerials.map((sn) => `<option value="${esc(sn)}">${esc(sn)} (Available)</option>`).join("")}
                  </select>
                </div>`
              : ""
          }
          <div class="form-field full">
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
        const resolver = mountIdentityResolver(root.querySelector("#issue-borrower-slot"), null, {
          mode: "participant",
          stepLabel: "Map Borrower via SIT Enrollment Number (USN)",
          placeholder: "e.g., 4SN24AE018 or student email",
        });
        root.querySelector("#cancel-issue").addEventListener("click", closeModal);
        root.querySelector("#issue-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const manual = resolver.getManualParticipant();
          const payload = {
            item_id: item.id,
            quantity: Number(fd.get("quantity")),
            serial_number: fd.get("serial_number") || "",
            due_date: fd.get("due_date") || undefined,
            purpose: fd.get("purpose"),
            notes: fd.get("notes"),
          };
          if (manual) {
            payload.borrower_name = manual.student_name;
            payload.borrower_usn = manual.usn;
            payload.borrower_email = manual.email;
          } else {
            payload.participant_identifier = resolver.getIdentifier();
          }
          try {
            const res = await global.AvartanAPI.issueItem(payload);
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
  // Member Self-Service Borrow Requisition Modal (Sensors & Actuators — All 3 Labs)
  // ---------------------------------------------------------------------------
  function openBorrowRequestModal(item, user, onSuccess) {
    const serialList =
      item.available_serials ||
      (item.serial_units || []).filter((s) => s.unit_status === "Available").map((s) => s.serial_number);
    const clubLabel = item.club_short_name || String(item.club_slug || "").toUpperCase();
    openModal({
      title: `Apply to Borrow Sensor / Actuator — ${item.asset_tag}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <strong>${esc(item.name)}</strong> (${esc(clubLabel)})<br/>
              <span style="font-size:0.82rem;">Available Stock: <strong>${esc(item.available_qty)} / ${esc(item.total_qty)} ${esc(item.unit)}</strong> · Location: ${esc(item.bin_location)}</span>
            </div>
            <span class="asset-tag-pill">${esc(item.asset_tag)}</span>
          </div>
          ${item.specs ? `<div style="margin-top:6px;font-size:0.8rem;color:var(--ink-muted);">${esc(item.specs)}</div>` : ""}
          ${
            item.requires_faculty_signoff
              ? `<div style="margin-top:6px;font-size:0.78rem;color:var(--amber);font-weight:700;">Controlled Propulsion / High-Risk Stock: Requires Head of Department (HOD) sign-off before release.</div>`
              : ""
          }
        </div>
        <div id="borrow-req-identity-slot" style="margin-bottom:14px;"></div>
        <form id="borrow-req-form" class="form-grid">
          <div class="form-field">
            <label>Quantity Needed (${esc(item.unit)}) *</label>
            <input class="input" type="number" name="quantity_requested" min="1" max="${esc(item.available_qty)}" value="1" required />
          </div>
          ${
            serialList.length
              ? `<div class="form-field">
                  <label>Preferred Serial Unit (Optional)</label>
                  <select class="select mono" name="preferred_serial">
                    <option value="">Any available unit (auto-assigned on issue)</option>
                    ${serialList.map((sn) => `<option value="${esc(sn)}">${esc(sn)}</option>`).join("")}
                  </select>
                </div>`
              : `<div class="form-field">
                  <label>Category</label>
                  <input class="input" value="${esc(item.category)}" disabled />
                </div>`
          }
          <div class="form-field">
            <label>Needed From Date *</label>
            <input class="input" type="date" name="needed_from" value="${defaultDueDate(1)}" required />
          </div>
          <div class="form-field">
            <label>Expected Return Date *</label>
            <input class="input" type="date" name="expected_return_date" value="${defaultDueDate(8)}" required />
          </div>
          <div class="form-field full">
            <label>Project, Competition, or Laboratory Purpose *</label>
            <textarea class="textarea" name="project_purpose" required placeholder="Describe the UAV, CanSat, sounding rocket, XR bench, or IDT experiment requiring this hardware..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-borrow-req">Cancel</button>
            <button type="submit" class="btn btn-primary">Submit Borrow Application</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#borrow-req-identity-slot"), user, {
          mode: "participant",
          stepLabel: "Applicant Profile (Mapped via Enrollment No. / USN)",
        });
        root.querySelector("#cancel-borrow-req").addEventListener("click", closeModal);
        root.querySelector("#borrow-req-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const manual = resolver.getManualParticipant();
          const payload = {
            item_id: item.id,
            quantity_requested: Number(fd.get("quantity_requested") || 1),
            preferred_serial: fd.get("preferred_serial") || "",
            needed_from: fd.get("needed_from"),
            expected_return_date: fd.get("expected_return_date"),
            project_purpose: fd.get("project_purpose"),
          };
          if (manual) {
            Object.assign(payload, manual);
          } else {
            payload.participant_identifier = resolver.getIdentifier();
          }
          try {
            const res = await global.AvartanAPI.createBorrowRequest(payload);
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
      title: `Register Serialized Sensor / Actuator — ${clubSlug.toUpperCase()}`,
      wide: true,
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
            <select class="select" name="category">
              <option value="Sensor">Sensor</option>
              <option value="Actuator">Actuator</option>
              <option value="Flight Controller">Flight Controller</option>
              <option value="Radio & Telemetry">Radio & Telemetry</option>
              <option value="Test Instrumentation">Test Instrumentation</option>
              <option value="Consumable">Consumable</option>
              <option value="Controlled Propellant">Controlled Propellant</option>
              <option value="XR Headset">XR Headset</option>
            </select>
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
            <label>Manufacturer / Brand</label>
            <input class="input" name="manufacturer" placeholder="e.g., Bosch / Holybro / EMAX" />
          </div>
          <div class="form-field">
            <label>Model / Part Number</label>
            <input class="input mono" name="model_number" placeholder="e.g., BMP388-I2C-V2" />
          </div>
          <div class="form-field">
            <label>Total Quantity *</label>
            <input class="input" type="number" name="total_qty" min="1" value="3" required />
          </div>
          <div class="form-field">
            <label>Unit</label>
            <input class="input" name="unit" value="units" placeholder="units / modules / sets" />
          </div>
          <div class="form-field full">
            <label>Lab Shelf / Bin Location *</label>
            <input class="input" name="bin_location" required placeholder="e.g., Bin B6 — Barometric Sensors" />
          </div>
          <div class="form-field full">
            <label>Individual Serial Numbers (comma or newline separated — leave blank to auto-generate SN-TAG-001..N)</label>
            <textarea class="textarea mono" name="serial_numbers" placeholder="SN-BMP388-26-001, SN-BMP388-26-002, SN-BMP388-26-003"></textarea>
          </div>
          <div class="form-field full">
            <label>Technical Specifications</label>
            <input class="input" name="specs" placeholder="Voltage, interface (I2C/SPI/CAN), accuracy, calibration notes" />
          </div>
          <div class="form-field full">
            <label>Hardware Photo (Optional Upload — JPG/PNG/WEBP)</label>
            <input class="input" type="file" id="item-photo-file" accept="image/*" />
          </div>
          <div class="form-field">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="allow_non_member_borrow" checked /> Allow borrowing by department students (logged via USN)
            </label>
          </div>
          <div class="form-field">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="requires_faculty_signoff" /> Require Faculty / HOD Sign-Off
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-add-item">Cancel</button>
            <button type="submit" class="btn btn-primary">Register Hardware &amp; Serial Numbers</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-add-item").addEventListener("click", closeModal);
        root.querySelector("#add-item-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          let imageUrl = "";
          const fileInput = root.querySelector("#item-photo-file");
          try {
            if (fileInput && fileInput.files && fileInput.files[0]) {
              const up = await uploadFileHelper(fileInput.files[0]);
              imageUrl = up.url;
            }
            const res = await global.AvartanAPI.createItem({
              club_slug: clubSlug,
              asset_tag: fd.get("asset_tag"),
              name: fd.get("name"),
              category: fd.get("category"),
              manufacturer: fd.get("manufacturer"),
              model_number: fd.get("model_number"),
              item_type: fd.get("item_type"),
              total_qty: Number(fd.get("total_qty")),
              unit: fd.get("unit"),
              bin_location: fd.get("bin_location"),
              serial_numbers: fd.get("serial_numbers"),
              specs: fd.get("specs"),
              image_url: imageUrl,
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
  // Reusable Zero-Retype Identity Resolver (Alumni Code / Enrollment No. / Email)
  // ---------------------------------------------------------------------------
  function mountIdentityResolver(slotEl, user, opts = {}) {
    const mode = opts.mode || "alumni"; // 'alumni' | 'participant'
    const onMapped = opts.onMapped || null;
    const allowManualParticipant = mode === "participant";
    const stepLabel = opts.stepLabel || (mode === "alumni" ? "Map Your Profile (Alumni Code, Enrollment No. / USN, or Email)" : "Map Your Profile (Enrollment No. / USN, Alumni Code, or Email)");
    const placeholder =
      opts.placeholder ||
      (mode === "alumni"
        ? "e.g., AVT-ALM-2021-002, 4SN17AE033, or email"
        : "e.g., 4SN24AE018, AVT-ALM-2021-002, or email");

    let mappedProfile = user
      ? {
          alumni_reg_no: user.alumni_reg_no || "",
          full_name: user.full_name,
          email: user.email,
          usn: user.usn || "",
          batch_year: user.batch_year,
          company_or_title: user.company_or_title || "",
          linkedin_url: user.linkedin_url || "",
          avatar_url: user.avatar_url || "",
          global_role: user.global_role || "",
        }
      : null;

    let showQuickReg = false;
    let showManual = false;

    const cardHtml = (p) => {
      const codePills = [
        p.alumni_reg_no ? `<span class="asset-tag-pill">${esc(p.alumni_reg_no)}</span>` : "",
        p.usn ? `<span class="asset-tag-pill">${esc(p.usn)}</span>` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const liBadge = p.linkedin_url
        ? `<a class="social-btn linkedin" style="padding:3px 9px;font-size:0.72rem;" href="${esc(p.linkedin_url)}" target="_blank" rel="noopener noreferrer">LinkedIn Connected</a>`
        : "";
      return `
        <div class="mapped-alumni-card">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;">
            ${avatarHtml(p.full_name, p.avatar_url)}
            <div style="min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="font-size:0.95rem;color:var(--ink);">${esc(p.full_name)}</strong>
                ${codePills}
              </div>
              <div style="font-size:0.79rem;color:var(--ink-muted);">
                ${esc(p.company_or_title || (p.global_role === "student" ? "SIT Aeronautical Engineering Student" : "SIT Aeronautical Engineering Network"))}${p.batch_year ? ` · Batch of ${esc(p.batch_year)}` : ""}
              </div>
              <div class="mono" style="font-size:0.72rem;color:var(--ink-subtle);">${esc(p.email)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${liBadge}
            ${!user ? `<button type="button" class="btn btn-secondary btn-xs" data-ir-switch="1">Switch ID</button>` : ""}
          </div>
        </div>
      `;
    };

    const renderSlot = () => {
      if (mappedProfile) {
        slotEl.innerHTML = cardHtml(mappedProfile);
        const sw = slotEl.querySelector("[data-ir-switch]");
        if (sw) {
          sw.addEventListener("click", () => {
            mappedProfile = null;
            showQuickReg = false;
            showManual = false;
            renderSlot();
            const inp = slotEl.querySelector("[data-ir-input]");
            if (inp) inp.focus();
          });
        }
        if (onMapped) onMapped(mappedProfile);
        return;
      }

      if (showQuickReg && mode === "alumni") {
        slotEl.innerHTML = `
          <div class="alumni-lookup-box" style="border-color:rgba(10,102,194,0.35);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
              <strong style="font-size:0.88rem;color:var(--ink);">One-Time Alumni Registration (Issues Permanent Alumni Code)</strong>
              <button type="button" class="btn btn-secondary btn-xs" data-ir-back="1">&larr; Use Alumni Code / USN</button>
            </div>
            <div class="form-grid" data-ir-reg-box="1">
              <div class="form-field">
                <label>Full Name *</label>
                <input class="input" data-ir-reg="full_name" placeholder="Your full name" />
              </div>
              <div class="form-field">
                <label>Email Address *</label>
                <input class="input" type="email" data-ir-reg="email" placeholder="alumnus@organization.com" />
              </div>
              <div class="form-field">
                <label>SIT Enrollment No. / USN (Optional)</label>
                <input class="input mono" data-ir-reg="usn" placeholder="e.g., 4SN17AE033" />
              </div>
              <div class="form-field">
                <label>SIT Graduation Batch *</label>
                <input class="input" type="number" data-ir-reg="batch_year" placeholder="2020" />
              </div>
              <div class="form-field">
                <label>Designation &amp; Organization *</label>
                <input class="input" data-ir-reg="company_or_title" placeholder="e.g., Senior Engineer, Aerospace Co." />
              </div>
              <div class="form-field">
                <label style="color:#0a66c2;font-weight:700;">LinkedIn Profile URL (Optional)</label>
                <input class="input" data-ir-reg="linkedin_url" placeholder="https://linkedin.com/in/your-profile" />
              </div>
              <div class="form-field full">
                <label>Create Password (min 6 chars) *</label>
                <input class="input" type="password" data-ir-reg="password" placeholder="Min 6 characters" />
              </div>
              <div class="form-field full" style="flex-direction:row;justify-content:flex-end;">
                <button type="button" class="btn btn-primary btn-sm" data-ir-reg-submit="1">Register Once &amp; Map Profile</button>
              </div>
            </div>
          </div>
        `;
        slotEl.querySelector("[data-ir-back]").addEventListener("click", () => {
          showQuickReg = false;
          renderSlot();
        });
        slotEl.querySelector("[data-ir-reg-submit]").addEventListener("click", async () => {
          const getVal = (k) => (slotEl.querySelector(`[data-ir-reg="${k}"]`)?.value || "").trim();
          const payload = {
            full_name: getVal("full_name"),
            email: getVal("email"),
            usn: getVal("usn"),
            batch_year: getVal("batch_year"),
            company_or_title: getVal("company_or_title"),
            linkedin_url: getVal("linkedin_url"),
            password: getVal("password"),
            non_monetary_pledge: true,
          };
          if (!payload.full_name || !payload.email || !payload.batch_year || !payload.company_or_title || payload.password.length < 6) {
            showToast("Please complete required registration fields (password minimum 6 characters).", "error");
            return;
          }
          try {
            const res = await global.AvartanAPI.registerAlumni(payload);
            mappedProfile = {
              alumni_reg_no: res.alumni_reg_no || res.user.alumni_reg_no || "",
              full_name: res.user.full_name,
              email: res.user.email,
              usn: res.user.usn || "",
              batch_year: res.user.batch_year,
              company_or_title: res.user.company_or_title || "",
              linkedin_url: res.user.linkedin_url || "",
              avatar_url: res.user.avatar_url || "",
              global_role: res.user.global_role || "alumni",
            };
            showQuickReg = false;
            showToast(res.message || `Registered. Your permanent Avartan Alumni Code is ${mappedProfile.alumni_reg_no}.`, "success");
            renderSlot();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
        return;
      }

      slotEl.innerHTML = `
        <div class="alumni-lookup-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <strong style="font-size:0.86rem;color:var(--ink);">${esc(stepLabel)}</strong>
            ${
              mode === "alumni"
                ? `<button type="button" class="btn btn-secondary btn-xs" data-ir-open-reg="1">First-Time Alumnus? Register Once with LinkedIn &rarr;</button>`
                : `<button type="button" class="btn btn-secondary btn-xs" data-ir-toggle-manual="1">${showManual ? "Hide Manual Entry" : "Not in Registry? Enter Manually"}</button>`
            }
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input class="input mono" data-ir-input="1" style="flex:1;min-width:210px;" placeholder="${esc(placeholder)}" />
            <button type="button" class="btn btn-primary btn-sm" data-ir-lookup="1">Map Profile</button>
          </div>
          <div data-ir-status="1" style="font-size:0.76rem;color:var(--ink-subtle);margin-top:6px;">
            ${
              mode === "alumni"
                ? `No need to retype personal details. Enter your Alumni Code (<code class="mono">AVT-ALM-2021-002</code>) or SIT Enrollment Number (<code class="mono">4SN17AE033</code>).`
                : `Enter your SIT Enrollment Number (<code class="mono">4SN24AE018</code>) or Alumni Code (<code class="mono">AVT-ALM-2021-002</code>) to auto-map your name and email.`
            }
          </div>
          ${
            allowManualParticipant && showManual
              ? `<div class="form-grid" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
                  <div class="form-field">
                    <label>Full Name *</label>
                    <input class="input" data-ir-manual="student_name" placeholder="Your full name" />
                  </div>
                  <div class="form-field">
                    <label>Enrollment Number (USN) *</label>
                    <input class="input mono" data-ir-manual="usn" placeholder="e.g., 4SN25AE006" />
                  </div>
                  <div class="form-field full">
                    <label>Email Address *</label>
                    <input class="input" type="email" data-ir-manual="email" placeholder="student@sitmng.ac.in" />
                  </div>
                </div>`
              : ""
          }
        </div>
      `;

      const inp = slotEl.querySelector("[data-ir-input]");
      const statusEl = slotEl.querySelector("[data-ir-status]");

      const runLookup = async () => {
        const q = (inp ? inp.value : "").trim();
        if (!q) {
          statusEl.innerHTML = `<span style="color:var(--crimson);">Enter your Enrollment Number (USN), Alumni Code, or Email.</span>`;
          return false;
        }
        statusEl.textContent = "Mapping registered profile…";
        try {
          const res = await global.AvartanAPI.lookupAlumni(q);
          mappedProfile = res.profile;
          showToast(`Profile mapped to ${mappedProfile.full_name}.`, "success");
          renderSlot();
          return true;
        } catch (err) {
          statusEl.innerHTML = `<span style="color:var(--crimson);">${esc(err.message)}</span>`;
          return false;
        }
      };

      slotEl.querySelector("[data-ir-lookup]").addEventListener("click", runLookup);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runLookup();
        }
      });

      const openReg = slotEl.querySelector("[data-ir-open-reg]");
      if (openReg) {
        openReg.addEventListener("click", () => {
          showQuickReg = true;
          renderSlot();
        });
      }
      const manBtn = slotEl.querySelector("[data-ir-toggle-manual]");
      if (manBtn) {
        manBtn.addEventListener("click", () => {
          showManual = !showManual;
          renderSlot();
        });
      }
    };

    renderSlot();

    return {
      getProfile: () => mappedProfile,
      getIdentifier: () => (mappedProfile ? mappedProfile.alumni_reg_no || mappedProfile.usn || mappedProfile.email : ""),
      getManualParticipant: () => {
        if (!allowManualParticipant || !showManual) return null;
        const name = (slotEl.querySelector('[data-ir-manual="student_name"]')?.value || "").trim();
        const usn = (slotEl.querySelector('[data-ir-manual="usn"]')?.value || "").trim();
        const email = (slotEl.querySelector('[data-ir-manual="email"]')?.value || "").trim();
        if (name && usn && email) return { student_name: name, usn, email };
        return null;
      },
      async ensureResolved() {
        if (mappedProfile) return true;
        if (allowManualParticipant && showManual && this.getManualParticipant()) return true;
        const inp = slotEl.querySelector("[data-ir-input]");
        const typed = (inp ? inp.value : "").trim();
        if (typed) {
          try {
            const res = await global.AvartanAPI.lookupAlumni(typed);
            mappedProfile = res.profile;
            renderSlot();
            return true;
          } catch (err) {
            showToast(err.message, "error");
            return false;
          }
        }
        showToast(
          mode === "alumni"
            ? "Please map your Alumni Code or Enrollment Number (USN), or register once above."
            : "Please map your Enrollment Number (USN) or Alumni Code above.",
          "error"
        );
        return false;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Alumni Non-Monetary Workshop / Tech Talk Proposal Modal
  // ---------------------------------------------------------------------------
  function openAlumniProposalModal(user, defaultClub, onSuccess) {
    openModal({
      title: "Propose a Technical Workshop, Lecture or Design Review",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>Academic &amp; Mentorship Charter:</strong> Avartan alumni engagement focuses on technical workshops, guest lectures, direct laboratory component support, and student mentorship without financial solicitation.
        </div>
        <div id="workshop-prop-identity-slot" style="margin-bottom:14px;"></div>
        <form id="alumni-proposal-form" class="form-grid">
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
              <span><strong>Academic Mentorship Confirmation:</strong> I confirm this contribution is a voluntary technical session or design review with no monetary transaction involved.</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-al-prop">Cancel</button>
            <button type="submit" class="btn btn-primary">Submit Proposal to HOD</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#workshop-prop-identity-slot"), user, { mode: "alumni" });
        root.querySelector("#cancel-al-prop").addEventListener("click", closeModal);
        root.querySelector("#alumni-proposal-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.submitAlumniProposal({
              alumni_identifier: resolver.getIdentifier(),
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
      title: `Volunteer Technical Mentorship — ${need.club_short_name}`,
      bodyHtml: `
        <div class="callout" style="margin-bottom:14px;">
          <strong>${esc(need.title)}</strong> (${esc(need.contribution_type)})<br/>
          <span style="color:var(--ink-muted)">${esc(need.description)}</span>
        </div>
        <div id="volunteer-identity-slot" style="margin-bottom:14px;"></div>
        <form id="volunteer-need-form" class="form-grid">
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
            <textarea class="textarea" name="note" placeholder="Share how you would like to structure the workshop or design review..."></textarea>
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
        const resolver = mountIdentityResolver(root.querySelector("#volunteer-identity-slot"), user, { mode: "alumni" });
        root.querySelector("#cancel-vol").addEventListener("click", closeModal);
        root.querySelector("#volunteer-need-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.volunteerForNeed(need.id, {
              alumni_identifier: resolver.getIdentifier(),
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
  // Workshop / Tech Talk Registration (Interest & Seat Confirmation) Modal
  // ---------------------------------------------------------------------------
  function openWorkshopRSVPModal(session, user, onSuccess) {
    openModal({
      title: `Register Interest / Seat — ${session.title}`,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>${esc(session.contribution_type)}</strong> by <strong>${esc(session.alumni_name)}</strong> (${esc(session.alumni_org)})<br/>
          Date: <strong>${esc(session.proposed_date)}</strong> · ${esc(session.duration_hours)} · ${esc(session.delivery_mode)}
        </div>
        <div id="rsvp-identity-slot" style="margin-bottom:14px;"></div>
        <form id="rsvp-form" class="form-grid">
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-rsvp">Cancel</button>
            <button type="submit" class="btn btn-primary">Confirm Workshop Registration</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#rsvp-identity-slot"), user, { mode: "participant" });
        root.querySelector("#cancel-rsvp").addEventListener("click", closeModal);
        root.querySelector("#rsvp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const manual = resolver.getManualParticipant();
          const payload = manual || { participant_identifier: resolver.getIdentifier() };
          try {
            const res = await global.AvartanAPI.registerWorkshop(session.id, payload);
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
  // Sleek Sign-In, One-Time Alumni Registration (with LinkedIn & Alumni Code)
  // ---------------------------------------------------------------------------
  function openAuthModal(demoAccounts, onAuthChange, opts = {}) {
    const startAlumni = opts && opts.initialTab === "alumni";
    const trialRows = (demoAccounts || [])
      .map(
        (acc) => `
        <button type="button" class="minimal-trial-row" data-demo-email="${esc(acc.email)}">
          <div>
            <strong>${esc(acc.full_name)}</strong>
            <small>${acc.usn ? `<span class="mono">${esc(acc.usn)}</span>` : ""}${acc.alumni_reg_no ? `${acc.usn ? " · " : ""}<span class="mono">${esc(acc.alumni_reg_no)}</span>` : ""}${!acc.usn && !acc.alumni_reg_no ? esc(acc.email) : ""} · ${esc(acc.company_or_title || acc.email)}</small>
          </div>
          ${roleBadge(acc.global_role)}
        </button>
      `
      )
      .join("");

    openModal({
      title: startAlumni ? "One-Time Alumni Registration" : "Sign In to Avartan",
      narrow: true,
      bodyHtml: `
        <div class="subtab-bar" id="auth-tabs" style="width:100%;display:grid;grid-template-columns:1fr 1fr;">
          <button type="button" class="subtab-btn ${!startAlumni ? "active" : ""}" data-auth-tab="login">Sign In</button>
          <button type="button" class="subtab-btn ${startAlumni ? "active" : ""}" data-auth-tab="alumni">Alumni Register Once</button>
        </div>

        <div id="auth-panel-login" class="${startAlumni ? "hidden" : ""}">
          <form id="login-form" class="form-grid">
            <div class="form-field full">
              <label>Enrollment Number (USN), Alumni Code, or Email</label>
              <input class="input mono" name="identifier" required autocomplete="username" placeholder="4SN23AE014, AVT-ALM-2021-002, or hod.aero@sitmng.ac.in" />
            </div>
            <div class="form-field full">
              <label>Password</label>
              <input class="input" type="password" name="password" required autocomplete="current-password" placeholder="••••••••" />
            </div>
            <div class="form-field full" style="margin-top:4px;">
              <button type="submit" class="btn btn-primary" style="width:100%;">Sign In</button>
            </div>
          </form>

          <details class="minimal-trial-details">
            <summary>
              <span>Preview Accounts (Enrollment No. / Alumni Code · pw: <code class="mono">avartan2026</code>)</span>
              <span class="mono">+</span>
            </summary>
            <div class="minimal-trial-list">${trialRows}</div>
          </details>
        </div>

        <div id="auth-panel-alumni" class="${!startAlumni ? "hidden" : ""}">
          <div class="callout callout-info" style="margin-bottom:12px;font-size:0.8rem;">
            Register once to receive your permanent <strong>Avartan Alumni Code</strong> (e.g., <code class="mono">AVT-ALM-2021-002</code>). Use your Alumni Code or SIT Enrollment Number across every module—components, internships, workshops, R&amp;D, and IDT—without re-entering personal details.
          </div>
          <form id="alumni-reg-form" class="form-grid">
            <div class="form-field full">
              <label>Full Name *</label>
              <input class="input" name="full_name" required placeholder="Your full name" />
            </div>
            <div class="form-field full">
              <label>Email Address *</label>
              <input class="input" type="email" name="email" required placeholder="alumnus@organization.com" />
            </div>
            <div class="form-field">
              <label>SIT Enrollment No. / USN (Optional)</label>
              <input class="input mono" name="usn" placeholder="e.g., 4SN17AE033" />
            </div>
            <div class="form-field">
              <label>Graduation Batch *</label>
              <input class="input" type="number" name="batch_year" required placeholder="2020" />
            </div>
            <div class="form-field">
              <label>Former Laboratory</label>
              <select class="select" name="former_club">
                <option value="">Department General</option>
                <option value="saosc">SAOSC</option>
                <option value="lakshya">Srinivas Lakshya</option>
                <option value="parallax">Aero Parallax</option>
              </select>
            </div>
            <div class="form-field">
              <label>Designation &amp; Organization *</label>
              <input class="input" name="company_or_title" required placeholder="e.g., Propulsion Engineer, HAL" />
            </div>
            <div class="form-field full">
              <div class="linkedin-connect-box">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                  <label style="margin:0;display:flex;align-items:center;gap:6px;color:#0a66c2;font-weight:700;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
                    Connect LinkedIn Profile (Optional)
                  </label>
                  <a href="https://www.linkedin.com/in/" target="_blank" rel="noopener noreferrer" style="font-size:0.72rem;font-weight:600;color:#0a66c2;">Open LinkedIn &rarr;</a>
                </div>
                <input class="input" name="linkedin_url" placeholder="https://linkedin.com/in/your-profile" />
                <div style="font-size:0.72rem;color:var(--ink-subtle);margin-top:4px;">Automatically linked on the Donor Recognition Wall, Orbital Honour Roll, and official citations.</div>
              </div>
            </div>
            <div class="form-field full">
              <label>Create Password *</label>
              <input class="input" type="password" name="password" required minlength="6" />
            </div>
            <div class="form-field full">
              <label class="checkbox-card">
                <input type="checkbox" name="non_monetary_pledge" checked required />
                <span>I confirm participation aligns with Avartan's institutional charter (direct laboratory component contributions, technical workshops, career opportunities, and academic R&amp;D — no financial transactions).</span>
              </label>
            </div>
            <div class="form-field full">
              <button type="submit" class="btn btn-primary" style="width:100%;">Register Once &amp; Issue Avartan Alumni Code</button>
            </div>
          </form>
        </div>
      `,
      onMount(root) {
        const tabs = root.querySelectorAll("[data-auth-tab]");
        const panels = {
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
            showToast(`Signed in as ${res.user.full_name}`, "success");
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
              usn: fd.get("usn"),
              batch_year: fd.get("batch_year"),
              company_or_title: fd.get("company_or_title"),
              linkedin_url: fd.get("linkedin_url"),
              former_club: fd.get("former_club"),
              password: fd.get("password"),
              non_monetary_pledge: fd.get("non_monetary_pledge") === "on",
            });
            showToast(res.message || `Registered. Your Avartan Alumni Code is ${res.alumni_reg_no}.`, "success");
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
  // Streamlined Signed-In Account Modal
  // ---------------------------------------------------------------------------
  function openAccountModal(user, { onViewPortfolio, onEditProfile, onSwitchAccount, onSignOut }) {
    const clubs = Object.entries(user.clubs || {});
    openModal({
      title: "My Account",
      narrow: true,
      bodyHtml: `
        <div class="account-sheet-head">
          ${avatarHtml(user.full_name, user.avatar_url, "lg")}
          <div style="min-width:0;">
            <strong style="display:block;font-size:1.05rem;line-height:1.25;">${esc(user.full_name)}</strong>
            <div style="font-size:0.82rem;color:var(--ink-muted);margin-top:2px;">${esc(user.company_or_title || user.department)}</div>
            <div class="mono" style="font-size:0.74rem;color:var(--ink-subtle);margin-top:3px;">${esc(user.email)}</div>
          </div>
        </div>

        <div class="account-meta-grid">
          <div class="account-meta-box">
            <span>Role</span>
            <strong style="text-transform:capitalize;">${esc((user.global_role || "member").replace("_", " "))}</strong>
          </div>
          <div class="account-meta-box">
            <span>${user.alumni_reg_no ? "Avartan Alumni Code" : user.usn ? "Enrollment No. (USN)" : "Batch"}</span>
            <strong class="mono">${esc(user.alumni_reg_no || user.usn || (user.batch_year ? `Batch ${user.batch_year}` : "SIT Aeronautical"))}</strong>
          </div>
        </div>
        ${
          user.alumni_reg_no
            ? `<div class="callout callout-info" style="margin:0 0 14px;font-size:0.78rem;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span>Use <code class="mono">${esc(user.alumni_reg_no)}</code>${user.usn ? ` or <code class="mono">${esc(user.usn)}</code>` : ""} across components, internships, workshops, R&amp;D, and IDT without re-entering details.</span>
                <button type="button" class="btn btn-secondary btn-xs" id="btn-copy-alumni-id">Copy Code</button>
              </div>`
            : ""
        }

        ${
          clubs.length
            ? `<div style="margin-bottom:16px;">
                <div class="mono" style="font-size:0.68rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-subtle);margin-bottom:6px;">Active Lab Roles</div>
                <div class="chip-row" style="margin-top:0;">
                  ${clubs.map(([slug, role]) => `<span class="chip mono">${esc(slug.toUpperCase())} · ${esc(String(role).replace("_", " "))}</span>`).join("")}
                </div>
              </div>`
            : ""
        }

        <div class="account-menu-list">
          ${
            user.usn || user.id
              ? `<button type="button" class="account-menu-item" id="acc-btn-portfolio">
                  <span>View My Verified Portfolio</span>
                  <span class="mono">&rarr;</span>
                </button>`
              : ""
          }
          <button type="button" class="account-menu-item" id="acc-btn-edit">
            <span>Edit Profile &amp; Social Links</span>
            <span class="mono">&rarr;</span>
          </button>
          <button type="button" class="account-menu-item" id="acc-btn-switch">
            <span>Switch Account</span>
            <span class="mono">&rarr;</span>
          </button>
          <button type="button" class="account-menu-item danger" id="acc-btn-logout">
            <span>Sign Out</span>
            <span class="mono">&times;</span>
          </button>
        </div>
      `,
      onMount(root) {
        const copyIdBtn = root.querySelector("#btn-copy-alumni-id");
        if (copyIdBtn && user.alumni_reg_no) {
          copyIdBtn.addEventListener("click", async () => {
            try {
              await navigator.clipboard.writeText(user.alumni_reg_no);
              showToast(`Copied ${user.alumni_reg_no} to clipboard.`, "success");
            } catch (_) {
              window.prompt("Copy your Avartan Alumni ID:", user.alumni_reg_no);
            }
          });
        }
        const portBtn = root.querySelector("#acc-btn-portfolio");
        if (portBtn && onViewPortfolio) {
          portBtn.addEventListener("click", () => {
            closeModal();
            onViewPortfolio();
          });
        }
        root.querySelector("#acc-btn-edit").addEventListener("click", () => {
          closeModal();
          if (onEditProfile) onEditProfile();
        });
        root.querySelector("#acc-btn-switch").addEventListener("click", () => {
          closeModal();
          if (onSwitchAccount) onSwitchAccount();
        });
        root.querySelector("#acc-btn-logout").addEventListener("click", () => {
          closeModal();
          if (onSignOut) onSignOut();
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
      title: `Post Laboratory Expertise Request — ${clubSlug.toUpperCase()}`,
      bodyHtml: `
        <div class="callout callout-info">
          Request technical workshops, lectures, or design reviews from Avartan alumni. For physical hardware or sensors, use the <strong>Component Contributions</strong> request form.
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

    const rdRows = (report.alumni_rd_collaborations || [])
      .map(
        (r) => `
      <tr>
        <td><strong>${esc(r.title)}</strong><br/><small>${esc(r.collab_type)}</small></td>
        <td>${esc(r.alumni_name)} ${r.alumni_batch ? `(${esc(r.alumni_batch)})` : ""}<br/><small>${esc(r.organization)}</small></td>
        <td>${statusBadge(r.status)}</td>
      </tr>`
      )
      .join("");

    const compRows = (report.alumni_component_contributions || [])
      .map(
        (c) => `
      <tr>
        <td><strong>${esc(c.component_name)}</strong><br/><small class="mono">${esc(c.request_code)} · ${esc(c.club_short_name)} (${esc(c.project_name)})</small></td>
        <td>${esc(c.alumni_name)} ${c.alumni_batch ? `(${esc(c.alumni_batch)})` : ""}<br/><small>${esc(c.alumni_org)}</small></td>
        <td>${esc(c.quantity_pledged)} ${esc(c.unit)}</td>
        <td class="mono">${esc(c.received_at || "—")}</td>
      </tr>`
      )
      .join("");

    openModal({
      title: "NAAC / NBA Annual Technical Clubs Activity Summary",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info">
          <strong>${esc(report.department)}</strong> — ${esc(report.institution)}<br/>
          Head of Department: <strong>${esc(report.hod)}</strong> · Generated: <span class="mono">${esc(report.generated_at)}</span><br/>
          <small>${esc(report.non_monetary_note)}</small>
        </div>
        <h4 style="margin:0 0 8px;">Club Subdomains Operational Summary</h4>
        <div class="table-wrap" style="margin-bottom:18px;">
          <table>
            <thead><tr><th>Club / Subdomain</th><th>Selected Members</th><th>Tracked SKUs</th><th>Logbook Entries</th><th>Milestones</th><th>Alumni Sessions</th></tr></thead>
            <tbody>${clubRows}</tbody>
          </table>
        </div>
        <h4 style="margin:0 0 8px;">Verified Alumni In-Kind Component Contributions (${(report.alumni_component_contributions || []).length})</h4>
        <div class="table-wrap" style="margin-bottom:18px;">
          <table>
            <thead><tr><th>Component &amp; Project</th><th>Alumnus &amp; Organization</th><th>Qty</th><th>Received</th></tr></thead>
            <tbody>${compRows || `<tr><td colspan="4" class="muted">No verified component deliveries recorded yet.</td></tr>`}</tbody>
          </table>
        </div>
        <h4 style="margin:0 0 8px;">Verified Alumni Workshops &amp; Technical Lectures</h4>
        <div class="table-wrap" style="margin-bottom:18px;">
          <table>
            <thead><tr><th>Session</th><th>Alumnus &amp; Organization</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>${sessionRows}</tbody>
          </table>
        </div>
        <h4 style="margin:0 0 8px;">Industry–Alumni R&amp;D Collaborations (${(report.alumni_rd_collaborations || []).length}) &amp; Career Openings Shared (${esc(report.alumni_jobs_count || 0)})</h4>
        <div class="table-wrap" style="margin-bottom:14px;">
          <table>
            <thead><tr><th>Collaboration Proposal</th><th>Alumnus &amp; Organization</th><th>Status</th></tr></thead>
            <tbody>${rdRows || `<tr><td colspan="3" class="muted">No active R&amp;D collaborations recorded yet.</td></tr>`}</tbody>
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

  // ---------------------------------------------------------------------------
  // Shared Helpers: Avatars, Social Icons (LinkedIn / Instagram / GitHub), Upload
  // ---------------------------------------------------------------------------
  function initials(name) {
    return String(name || "AV")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("");
  }

  function avatarHtml(name, avatarUrl, sizeClass = "") {
    if (avatarUrl) {
      return `<div class="avatar-circle ${sizeClass}"><img src="${esc(avatarUrl)}" alt="${esc(name)}" /></div>`;
    }
    return `<div class="avatar-circle ${sizeClass}" aria-hidden="true">${esc(initials(name))}</div>`;
  }

  function socialLinksHtml(obj) {
    const out = [];
    if (obj.linkedin_url) {
      out.push(
        `<a class="social-btn linkedin" href="${esc(obj.linkedin_url)}" target="_blank" rel="noopener noreferrer">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
          LinkedIn
        </a>`
      );
    }
    if (obj.instagram_url) {
      out.push(
        `<a class="social-btn instagram" href="${esc(obj.instagram_url)}" target="_blank" rel="noopener noreferrer">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>
          Instagram
        </a>`
      );
    }
    if (obj.github_url) {
      out.push(
        `<a class="social-btn github" href="${esc(obj.github_url)}" target="_blank" rel="noopener noreferrer">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.73.5.5 5.74.5 12.02c0 5.1 3.29 9.42 7.86 10.95.58.11.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.42.36.79 1.07.79 2.15v3.19c0 .31.21.68.8.56a11.52 11.52 0 0 0 7.85-10.95C23.5 5.74 18.27.5 12 .5z"/></svg>
          GitHub
        </a>`
      );
    }
    return out.length ? `<div class="social-row">${out.join("")}</div>` : "";
  }

  function uploadFileHelper(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const res = await global.AvartanAPI.uploadMedia({
            filename: file.name,
            content_base64: reader.result,
          });
          resolve(res);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error("Could not read selected file."));
      reader.readAsDataURL(file);
    });
  }

  // ---------------------------------------------------------------------------
  // Recruiter Verification Dossier Modal (Shareable Link + Printable PDF)
  // ---------------------------------------------------------------------------
  function openPrintableDossier(d) {
    const win = window.open("", "_blank", "width=900,height=800");
    if (!win) {
      showToast("Popup blocked — allow popups to print verified dossier.", "error");
      return;
    }
    const itemsHtml = (d.contributions || [])
      .map(
        (c) => `
      <div style="border-left:3px solid #0369a1;padding:8px 14px;margin-bottom:10px;background:#f8fafc;">
        <div style="font-size:11px;color:#475569;"><strong>${esc(c.club_short_name)}</strong> · ${esc(c.category)} · ${esc(c.date_label)} · <strong>${esc(c.impact_metric)}</strong></div>
        <div style="font-weight:700;font-size:14px;margin:2px 0;">${esc(c.title)}</div>
        <div style="font-size:12px;color:#1e293b;">Role: ${esc(c.role_played)} — ${esc(c.description)}</div>
        <div style="font-size:11px;color:#047857;margin-top:3px;">✓ ${esc(c.verified_by)}</div>
      </div>`
      )
      .join("");
    win.document.write(`<!DOCTYPE html>
      <html><head><title>Verified Contributor Dossier — ${esc(d.full_name)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:#0a162c; max-width:780px; margin:28px auto; padding:0 18px; }
        .top { background:#06132b; color:#fff; padding:22px 24px; border-radius:12px; margin-bottom:20px; }
        @media print { .no-print { display:none; } }
      </style></head><body>
        <div class="top">
          <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#7dd3fc;">AVARTAN · ${esc(d.department)} · ${esc(d.institution)}</div>
          <h1 style="margin:6px 0 4px;">${esc(d.full_name)}</h1>
          <div style="font-size:13px;color:#e2e8f0;">${esc(d.recruiter_headline || d.company_or_title)}</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:6px;">USN: ${esc(d.usn || "N/A")} · Batch: ${esc(d.batch_year || "Faculty/Alumni")} · Verified on ${esc(d.verified_at)}</div>
        </div>
        <p style="font-size:13px;"><strong>Technical Skills:</strong> ${esc((d.skills_list || []).join(", ") || "Aeronautical Engineering")}</p>
        <p style="font-size:13px;"><strong>Club Associations:</strong> ${(d.memberships || []).map((m) => `${esc(m.club_short_name)} (${esc(m.club_role)})`).join(" · ")}</p>
        <h3>Department-Verified Engineering Contributions</h3>
        ${itemsHtml || "<p>Active verified member of Avartan technical clubs.</p>"}
        ${
          (d.idt_projects || []).length
            ? `<h3>Innovation &amp; Design Thinking (SITMNG SIDE Framework)</h3>
               ${d.idt_projects
                 .map(
                   (p) => `
                 <div style="border-left:3px solid #0f766e;padding:8px 14px;margin-bottom:10px;background:#f0fdfa;">
                   <div style="font-size:11px;color:#0f766e;"><strong>${esc(p.discovery_code)}</strong> · ${esc(p.side_stage)} · ${esc(p.stakeholders_interviewed)} Stakeholders Interviewed</div>
                   <div style="font-weight:700;font-size:14px;margin:2px 0;">${esc(p.title)}</div>
                   <div style="font-size:12px;color:#1e293b;">Field Site: ${esc(p.field_site)} — ${esc(p.problem_statement)}</div>
                 </div>`
                 )
                 .join("")}`
            : ""
        }
        <div style="margin-top:26px;padding-top:12px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:12px;color:#475569;">
          <div>Verified via Avartan Institutional Registry<br/><strong>${esc(d.verification_authority)}</strong></div>
          <button class="no-print" onclick="window.print()" style="padding:8px 16px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
        </div>
      </body></html>`);
    win.document.close();
  }

  function openRecruiterDossierModal(dossier) {
    const shareKey = dossier.usn || dossier.id;
    const shareUrl = `${window.location.origin}/#profile/${encodeURIComponent(shareKey)}`;

    const clubPills = (dossier.memberships || [])
      .map(
        (m) => {
          const accent = accessibleClubAccent(m);
          return `<span class="badge badge-blue" style="border-color:${esc(accent)}55;color:${esc(accent)};background:${esc(accent)}16;">${esc(m.club_short_name)} · ${esc(m.club_role.replace("_", " "))}</span>`;
        }
      )
      .join("");

    const timelineHtml = (dossier.contributions || []).length
      ? dossier.contributions
          .map(
            (c) => {
              const cAccent = accessibleClubAccent(c);
              return `
          <div class="timeline-item" style="border-left-color:${esc(cAccent)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="badge badge-slate" style="color:${esc(cAccent)}">${esc(c.club_short_name)}</span>
                <span class="chip">${esc(c.category)}</span>
                <span class="mono" style="font-size:0.74rem;color:var(--ink-subtle);">${esc(c.date_label)}</span>
              </div>
              <span class="badge badge-green">${esc(c.impact_metric)}</span>
            </div>
            <strong style="display:block;font-size:0.98rem;margin:3px 0;">${esc(c.title)}</strong>
            <div style="font-size:0.82rem;color:var(--accent-dark);font-weight:600;margin-bottom:4px;">Role: ${esc(c.role_played)}</div>
            <p style="margin:0 0 6px;font-size:0.84rem;color:var(--ink-muted);">${esc(c.description)}</p>
              <div style="font-size:0.74rem;color:var(--emerald);font-weight:700;">✓ Verified by ${esc(c.verified_by)}</div>
          </div>`;
            }
          )
          .join("")
      : `<div class="empty-state">No individual project contributions logged yet.</div>`;

    openModal({
      title: `Verified Recruiter Portfolio — ${dossier.full_name}`,
      wide: true,
      bodyHtml: `
        <div class="dossier-banner">
          <div style="display:flex;align-items:center;gap:16px;">
            ${avatarHtml(dossier.full_name, dossier.avatar_url, "lg")}
            <div>
              <div class="mono" style="font-size:0.7rem;color:#7dd3fc;letter-spacing:0.08em;text-transform:uppercase;">Department-Verified Engineering Portfolio · SIT Mangaluru</div>
              <h3 style="margin:3px 0;color:#fff;font-size:1.3rem;">${esc(dossier.full_name)}</h3>
              <div style="font-size:0.86rem;color:#e2e8f0;">${esc(dossier.recruiter_headline || dossier.company_or_title)}</div>
              <div class="mono" style="font-size:0.76rem;color:#94a3b8;margin-top:4px;">
                ${dossier.usn ? `USN: ${esc(dossier.usn)} · ` : ""}${dossier.batch_year ? `Batch of ${esc(dossier.batch_year)} · ` : ""}${esc(dossier.department)}
              </div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end;">
            <button type="button" class="btn btn-hero btn-sm" id="btn-copy-recruiter-link">Copy Recruiter Link</button>
            <button type="button" class="btn btn-hero-ghost btn-xs" id="btn-print-dossier">Print / Save PDF Dossier</button>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">${clubPills}</div>
          ${socialLinksHtml(dossier)}
        </div>

        ${dossier.bio ? `<p style="margin:0 0 12px;font-size:0.88rem;color:var(--ink-muted);">${esc(dossier.bio)}</p>` : ""}

        ${
          (dossier.skills_list || []).length
            ? `<div style="margin-bottom:16px;">
                <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;color:var(--ink-subtle);margin-bottom:6px;">Verified Hands-On Technical Skills</div>
                <div class="chip-row" style="margin-top:0;">${dossier.skills_list.map((s) => `<span class="chip">${esc(s)}</span>`).join("")}</div>
              </div>`
            : ""
        }

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h4 style="margin:0;">Verified Contributions &amp; Project Impact (${(dossier.contributions || []).length})</h4>
          <span class="badge badge-green">Shareable on Resume &amp; LinkedIn</span>
        </div>
        ${timelineHtml}

        ${
          (dossier.idt_projects || []).length
            ? `<div style="margin-top:18px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                  <h4 style="margin:0;">Innovation &amp; Design Thinking — SITMNG SIDE Record (${dossier.idt_projects.length})</h4>
                  <a href="https://sitmng.ac.in/idt/" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs">SITMNG IDT Portal &nearr;</a>
                </div>
                ${dossier.idt_projects
                  .map(
                    (p) => `
                  <div class="timeline-item" style="border-left-color:#0f766e;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                        <span class="asset-tag-pill">${esc(p.discovery_code)}</span>
                        <span class="badge badge-blue">${esc(p.side_stage)}</span>
                        <span class="chip">${esc(p.stakeholders_interviewed)} Stakeholders Interviewed</span>
                      </div>
                      <span class="badge badge-slate">${esc(p.semester_label)}</span>
                    </div>
                    <strong style="display:block;font-size:0.96rem;margin:3px 0;">${esc(p.title)}</strong>
                    <div style="font-size:0.78rem;color:var(--ink-subtle);margin-bottom:4px;">Field Site: ${esc(p.field_site)}</div>
                    <p style="margin:0 0 6px;font-size:0.83rem;color:var(--ink-muted);">${esc(p.problem_statement)}</p>
                    ${
                      (p.sdg_list || []).length
                        ? `<div class="chip-row" style="margin-top:4px;">${p.sdg_list.map((s) => `<span class="sdg-pill">${esc(s)}</span>`).join("")}</div>`
                        : ""
                    }
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        <div class="callout callout-info" style="margin:14px 0 0;font-size:0.8rem;">
          <strong>Direct Recruiter Verification URL:</strong> <span class="mono">${esc(shareUrl)}</span><br/>
          Verification Authority: <strong>${esc(dossier.verification_authority)}</strong>
        </div>
      `,
      onMount(root) {
        root.querySelector("#btn-copy-recruiter-link").addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(shareUrl);
            showToast("Portfolio verification link copied to clipboard.", "success");
          } catch (_) {
            window.prompt("Copy this Recruiter Verification Link for your Resume or LinkedIn:", shareUrl);
          }
        });
        root.querySelector("#btn-print-dossier").addEventListener("click", () => openPrintableDossier(dossier));
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Log Verified Contribution Modal (For Club Leads / Faculty / HOD)
  // ---------------------------------------------------------------------------
  function openAddContributionModal(clubSlug, members, onSuccess) {
    openModal({
      title: `Log Verified Recruiter Contribution — ${clubSlug.toUpperCase()}`,
      bodyHtml: `
        <form id="add-contrib-form" class="form-grid">
          <div class="form-field">
            <label>Associated Member *</label>
            <select class="select" name="member_usn" required>
              ${(members || [])
                .filter((m) => m.usn)
                .map((m) => `<option value="${esc(m.usn)}">${esc(m.full_name)} (${esc(m.usn)})</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Contribution Category *</label>
            <select class="select" name="category" required>
              <option value="Project Lead">Project Lead</option>
              <option value="Competition Award">Competition Award</option>
              <option value="Workshop Conducted">Workshop Conducted</option>
              <option value="Hardware Stewardship">Hardware Stewardship</option>
              <option value="Research & Testing">Research & Testing</option>
              <option value="Alumni Mentorship">Alumni Mentorship</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Contribution / Achievement Title *</label>
            <input class="input" name="title" required placeholder="e.g., Designed Autonomous Payload Drop Mechanism for SAE Aero" />
          </div>
          <div class="form-field">
            <label>Role Played *</label>
            <input class="input" name="role_played" required placeholder="e.g., Lead Avionics Engineer" />
          </div>
          <div class="form-field">
            <label>Measurable Impact Metric *</label>
            <input class="input" name="impact_metric" required placeholder="e.g., 1st Place · 22 Teams or 30 Students Trained" />
          </div>
          <div class="form-field full">
            <label>Month &amp; Year *</label>
            <input class="input" name="date_label" required value="Dec 2026" placeholder="e.g., Dec 2026" />
          </div>
          <div class="form-field full">
            <label>Technical Summary (Displayed to Recruiters) *</label>
            <textarea class="textarea" name="description" required placeholder="Concrete engineering details, tools used, and verified results..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-contrib">Cancel</button>
            <button type="submit" class="btn btn-primary">Verify &amp; Add to Portfolio</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-contrib").addEventListener("click", closeModal);
        root.querySelector("#add-contrib-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.addContribution({
              club_slug: clubSlug,
              member_usn: fd.get("member_usn"),
              category: fd.get("category"),
              title: fd.get("title"),
              role_played: fd.get("role_played"),
              impact_metric: fd.get("impact_metric"),
              date_label: fd.get("date_label"),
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

  // ---------------------------------------------------------------------------
  // Edit Own Recruiter Profile (Photo, LinkedIn, Instagram, Skills)
  // ---------------------------------------------------------------------------
  function openEditProfileModal(user, onSuccess) {
    openModal({
      title: "Edit My Recruiter Profile, Photo & Social Links",
      bodyHtml: `
        <form id="edit-profile-form" class="form-grid">
          <div class="form-field full">
            <label>Recruiter Headline</label>
            <input class="input" name="recruiter_headline" value="${esc(user.recruiter_headline || user.company_or_title || "")}" placeholder="e.g., Autonomous UAV Systems Lead · ArduPilot & Sensor Fusion" />
          </div>
          <div class="form-field full">
            <label>Technical Skills (comma-separated)</label>
            <input class="input" name="skills" value="${esc(user.skills || "")}" placeholder="ArduPilot, PX4, SolidWorks, OpenRocket, Unity XR" />
          </div>
          <div class="form-field">
            <label>LinkedIn Profile URL</label>
            <input class="input" name="linkedin_url" value="${esc(user.linkedin_url || "")}" placeholder="https://linkedin.com/in/your-handle" />
          </div>
          <div class="form-field">
            <label>Instagram Profile URL</label>
            <input class="input" name="instagram_url" value="${esc(user.instagram_url || "")}" placeholder="https://instagram.com/your_handle" />
          </div>
          <div class="form-field full">
            <label>GitHub / Portfolio URL</label>
            <input class="input" name="github_url" value="${esc(user.github_url || "")}" placeholder="https://github.com/your-handle" />
          </div>
          <div class="form-field full">
            <label>Upload Profile Photo (Optional — JPG/PNG/WEBP)</label>
            <input class="input" type="file" id="profile-avatar-file" accept="image/*" />
          </div>
          <div class="form-field full">
            <label>Short Engineering Bio</label>
            <textarea class="textarea" name="bio">${esc(user.bio || "")}</textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-prof">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Recruiter Profile</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-prof").addEventListener("click", closeModal);
        root.querySelector("#edit-profile-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          let avatarUrl = user.avatar_url || "";
          const fileInput = root.querySelector("#profile-avatar-file");
          try {
            if (fileInput && fileInput.files && fileInput.files[0]) {
              const up = await uploadFileHelper(fileInput.files[0]);
              avatarUrl = up.url;
            }
            const res = await global.AvartanAPI.updateProfile({
              recruiter_headline: fd.get("recruiter_headline"),
              skills: fd.get("skills"),
              linkedin_url: fd.get("linkedin_url"),
              instagram_url: fd.get("instagram_url"),
              github_url: fd.get("github_url"),
              avatar_url: avatarUrl,
              bio: fd.get("bio"),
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
  // Flyer / Brochure Viewer Modal + Upload New Flyer / Event Modal
  // ---------------------------------------------------------------------------
  function openFlyerBrochureModal(ev) {
    const highlights = (ev.highlights_list || []).length
      ? `<ul style="margin:8px 0 14px;padding-left:20px;font-size:0.88rem;color:var(--ink-muted);">
          ${ev.highlights_list.map((h) => `<li style="margin-bottom:5px;">${esc(h)}</li>`).join("")}
        </ul>`
      : "";

    openModal({
      title: `${ev.event_type} — ${ev.title}`,
      wide: true,
      bodyHtml: `
        <div class="grid-2" style="align-items:start;">
          <div style="border-radius:14px;overflow:hidden;border:1px solid var(--border);background:#071329;">
            <img src="${esc(ev.flyer_image_url || "/static/images/hero-avartan.jpg")}" alt="${esc(ev.title)}" style="width:100%;display:block;max-height:460px;object-fit:cover;" />
          </div>
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${esc(ev.event_type)}</span>
              <span class="badge badge-slate">${esc(ev.club_short_name || ev.club_slug.toUpperCase())}</span>
              ${ev.achievement_badge ? `<span class="badge badge-green">${esc(ev.achievement_badge)}</span>` : ""}
            </div>
            <h3 style="margin:0 0 4px;font-size:1.22rem;">${esc(ev.title)}</h3>
            ${ev.subtitle ? `<div style="font-size:0.86rem;color:var(--accent-dark);font-weight:600;margin-bottom:10px;">${esc(ev.subtitle)}</div>` : ""}
            <div class="chip-row" style="margin:0 0 12px;">
              <span class="chip">Date: ${esc(ev.event_date)}</span>
              <span class="chip">Venue: ${esc(ev.venue)}</span>
              ${ev.participants_count ? `<span class="chip">${esc(ev.participants_count)} Participants</span>` : ""}
            </div>
            <p style="margin:0 0 10px;font-size:0.88rem;color:var(--ink-muted);">${esc(ev.summary)}</p>
            ${highlights ? `<strong style="font-size:0.82rem;text-transform:uppercase;color:var(--ink-subtle);">Brochure Highlights</strong>${highlights}` : ""}
            <div class="toolbar-group" style="margin-top:14px;">
              ${
                ev.brochure_file_url
                  ? `<a class="btn btn-primary btn-sm" href="${esc(ev.brochure_file_url)}" target="_blank" rel="noopener">Download Attached Brochure</a>`
                  : ""
              }
              <button type="button" class="btn btn-secondary btn-sm" onclick="window.print()">Print Poster / Brochure</button>
            </div>
          </div>
        </div>
      `,
    });
  }

  function openAddEventMediaModal(clubSlug, onSuccess) {
    openModal({
      title: `Add Workshop, Competition, Flyer or Brochure — ${clubSlug.toUpperCase()}`,
      wide: true,
      bodyHtml: `
        <form id="add-event-media-form" class="form-grid">
          <div class="form-field">
            <label>Type *</label>
            <select class="select" name="event_type" required>
              <option value="Workshop">Workshop</option>
              <option value="Competition">Competition</option>
              <option value="Flyer">Event Flyer</option>
              <option value="Brochure">Official Brochure</option>
            </select>
          </div>
          <div class="form-field">
            <label>Event Date *</label>
            <input class="input" type="date" name="event_date" value="${defaultDueDate(0)}" required />
          </div>
          <div class="form-field full">
            <label>Title *</label>
            <input class="input" name="title" required placeholder="e.g., Inter-College Autonomous Quadcopter Sprint 2026" />
          </div>
          <div class="form-field">
            <label>Subtitle / Tagline</label>
            <input class="input" name="subtitle" placeholder="e.g., Official Competition Poster &amp; Rulebook" />
          </div>
          <div class="form-field">
            <label>Venue *</label>
            <input class="input" name="venue" required placeholder="e.g., SIT Flight Ground, Valachil / NITK" />
          </div>
          <div class="form-field">
            <label>Award / Outcome Badge</label>
            <input class="input" name="achievement_badge" placeholder="e.g., 1st Place · 20 Colleges or 40 Students Trained" />
          </div>
          <div class="form-field">
            <label>Participants / Team Count</label>
            <input class="input" type="number" name="participants_count" value="25" min="0" />
          </div>
          <div class="form-field full">
            <label>Description / Recap *</label>
            <textarea class="textarea" name="summary" required placeholder="Summarize the workshop, competition results, or brochure scope..."></textarea>
          </div>
          <div class="form-field full">
            <label>Brochure Bullet Highlights (one per line)</label>
            <textarea class="textarea" name="highlights" placeholder="Hands-on Pixhawk wiring & PID calibration&#10;Live flight ground testing&#10;Participation certificates"></textarea>
          </div>
          <div class="form-field">
            <label>Upload Flyer / Poster Image (JPG/PNG/WEBP)</label>
            <input class="input" type="file" id="flyer-img-file" accept="image/*" />
          </div>
          <div class="form-field">
            <label>Attach Brochure PDF (Optional)</label>
            <input class="input" type="file" id="brochure-pdf-file" accept=".pdf,image/*" />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-ev">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish Flyer / Event</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-ev").addEventListener("click", closeModal);
        root.querySelector("#add-event-media-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          let flyerUrl = "";
          let pdfUrl = "";
          const imgIn = root.querySelector("#flyer-img-file");
          const pdfIn = root.querySelector("#brochure-pdf-file");
          try {
            if (imgIn && imgIn.files && imgIn.files[0]) {
              flyerUrl = (await uploadFileHelper(imgIn.files[0])).url;
            }
            if (pdfIn && pdfIn.files && pdfIn.files[0]) {
              pdfUrl = (await uploadFileHelper(pdfIn.files[0])).url;
            }
            const res = await global.AvartanAPI.createEventMedia({
              club_slug: clubSlug,
              event_type: fd.get("event_type"),
              title: fd.get("title"),
              subtitle: fd.get("subtitle"),
              event_date: fd.get("event_date"),
              venue: fd.get("venue"),
              achievement_badge: fd.get("achievement_badge"),
              participants_count: Number(fd.get("participants_count") || 0),
              summary: fd.get("summary"),
              highlights: fd.get("highlights"),
              flyer_image_url: flyerUrl,
              brochure_file_url: pdfUrl,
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
  // Photo Gallery Lightbox & Upload Photo Modal
  // ---------------------------------------------------------------------------
  function openPhotoLightboxModal(photo) {
    openModal({
      title: photo.title,
      wide: true,
      bodyHtml: `
        <div style="border-radius:14px;overflow:hidden;background:#071329;margin-bottom:14px;">
          <img src="${esc(photo.image_url)}" alt="${esc(photo.title)}" style="width:100%;max-height:520px;object-fit:contain;display:block;margin:0 auto;" />
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
          <div style="display:flex;gap:6px;">
            <span class="badge badge-blue">${esc(photo.photo_category)}</span>
            ${photo.club_short_name ? `<span class="badge badge-slate">${esc(photo.club_short_name)}</span>` : ""}
          </div>
          <span class="mono" style="font-size:0.78rem;color:var(--ink-subtle);">${esc(photo.taken_date || "")}</span>
        </div>
        <p style="margin:0;font-size:0.9rem;color:var(--ink-muted);">${esc(photo.caption)}</p>
      `,
    });
  }

  function openUploadPhotoModal(clubSlug, onSuccess) {
    openModal({
      title: `Upload Club, Equipment or Team Photo — ${clubSlug.toUpperCase()}`,
      bodyHtml: `
        <form id="upload-photo-form" class="form-grid">
          <div class="form-field">
            <label>Photo Category *</label>
            <select class="select" name="photo_category" required>
              <option value="Club & Lab">Club &amp; Lab</option>
              <option value="Sensors & Equipment">Sensors &amp; Equipment</option>
              <option value="Workshops & Competitions">Workshops &amp; Competitions</option>
              <option value="Team & People">Team &amp; People</option>
            </select>
          </div>
          <div class="form-field">
            <label>Date Taken</label>
            <input class="input" type="date" name="taken_date" value="${defaultDueDate(0)}" />
          </div>
          <div class="form-field full">
            <label>Photo Title *</label>
            <input class="input" name="title" required placeholder="e.g., Pixhawk 6C &amp; LiDAR Bench Assembly" />
          </div>
          <div class="form-field full">
            <label>Caption (Visible to Recruiters &amp; Alumni) *</label>
            <textarea class="textarea" name="caption" required placeholder="Describe what is pictured—hardware, workshop, or team members..."></textarea>
          </div>
          <div class="form-field full">
            <label>Select Image File (JPG / PNG / WEBP) *</label>
            <input class="input" type="file" id="gallery-file-input" accept="image/*" required />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-photo">Cancel</button>
            <button type="submit" class="btn btn-primary">Upload to Visual Showcase</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-photo").addEventListener("click", closeModal);
        root.querySelector("#upload-photo-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const fileIn = root.querySelector("#gallery-file-input");
          if (!fileIn || !fileIn.files || !fileIn.files[0]) {
            showToast("Please choose an image file.", "error");
            return;
          }
          try {
            const uploaded = await uploadFileHelper(fileIn.files[0]);
            const res = await global.AvartanAPI.addGalleryPhoto({
              club_slug: clubSlug,
              photo_category: fd.get("photo_category"),
              title: fd.get("title"),
              caption: fd.get("caption"),
              taken_date: fd.get("taken_date"),
              image_url: uploaded.url,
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
  // Exclusive Main-Domain Alumni Portal Modals:
  // Post Job, Apply with Verified Portfolio, R&D Desk, Official Citation, HOD Award
  // ---------------------------------------------------------------------------
  function readResumeFileAsPayload(fileInput) {
    return new Promise((resolve, reject) => {
      const file = fileInput && fileInput.files && fileInput.files[0];
      if (!file) {
        resolve({});
        return;
      }
      if (file.size > 4_500_000) {
        reject(new Error("Resume file exceeds 4.5 MB. Please upload a smaller PDF or paste a Resume link."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const b64 = result.includes(",") ? result.split(",")[1] : result;
        resolve({
          resume_filename: file.name,
          resume_content_base64: b64,
        });
      };
      reader.onerror = () => reject(new Error("Could not read selected resume file."));
      reader.readAsDataURL(file);
    });
  }

  function openPostJobModal(user, onSuccess) {
    openModal({
      title: "Post Internship, Career Role or Referral with Prerequisites",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>Direct Alumni Opportunity:</strong> Enter your Alumni Code or SIT USN once to post an internship, full-time opening, or referral. Define clear <strong>Prerequisites</strong> and choose required student attachments (Resume PDF, LinkedIn, SITMNG IDT Project, or active club membership). Your contribution is permanently recognized on the <strong>Avartan Orbital Honour Wall</strong>.
        </div>
        <div id="post-job-identity-slot" style="margin-bottom:14px;"></div>
        <form id="post-job-form" class="form-grid">
          <div class="form-field">
            <label>Hiring Company / Organization *</label>
            <input class="input" name="company" id="post-job-company" required value="${esc(user ? user.company_or_title : "")}" placeholder="e.g., AeroDynamics India / HAL / Lakshya Space" />
          </div>
          <div class="form-field">
            <label>Opportunity Type *</label>
            <select class="select" name="role_type" required>
              <option value="Internship">Internship</option>
              <option value="Full-Time">Full-Time</option>
              <option value="Direct Alumni Referral">Direct Alumni Referral</option>
              <option value="Project Fellowship">Project Fellowship</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Role / Internship Title *</label>
            <input class="input" name="title" required placeholder="e.g., Summer UAV Flight Controls Intern / Junior Propulsion Engineer" />
          </div>
          <div class="form-field">
            <label>Location &amp; Mode *</label>
            <input class="input" name="location_mode" required placeholder="e.g., Bengaluru (Hybrid) / Remote" />
          </div>
          <div class="form-field">
            <label>Target Club / Laboratory Background</label>
            <select class="select" name="target_club">
              <option value="all">All Aeronautical Engineering Students</option>
              <option value="saosc">SAOSC (Drones &amp; RC Planes)</option>
              <option value="lakshya">Srinivas Lakshya (Rockets &amp; CubeSats)</option>
              <option value="parallax">Aero Parallax (AR/VR &amp; Digital Twins)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Duration / Schedule</label>
            <input class="input" name="duration" placeholder="e.g., 8 Weeks (Summer) / 6-Month Project / Full-Time" />
          </div>
          <div class="form-field">
            <label>Eligible Semesters / Batch</label>
            <input class="input" name="min_semester" placeholder="e.g., 5th–7th Semester B.E. Aero / 2026–2027 Graduates" />
          </div>
          <div class="form-field">
            <label>Experience Level</label>
            <input class="input" name="experience_level" value="5th–8th Sem Students / Freshers" placeholder="e.g., Pre-Final & Final Year / 0–2 Yrs" />
          </div>
          <div class="form-field">
            <label>Application Deadline *</label>
            <input class="input" type="date" name="deadline" value="${defaultDueDate(21)}" required />
          </div>
          <div class="form-field full">
            <label>Key Technical Skills Required (comma-separated) *</label>
            <input class="input" name="skills_required" required placeholder="ArduPilot, SolidWorks, ANSYS, Python, MATLAB, Unity XR" />
          </div>

          <div class="form-field full">
            <div class="prereq-builder-box">
              <div class="mono" style="font-size:0.7rem;color:#0369a1;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;margin-bottom:6px;">
                Prerequisites &amp; Applicant Screening Criteria (Visible to All Club Members Before Applying)
              </div>
              <div class="form-field full" style="margin-bottom:10px;">
                <label>Mandatory Prerequisites &amp; Eligibility Criteria (one per line) *</label>
                <textarea class="textarea" name="prerequisites" required placeholder="1) Active hands-on project or hardware lab experience (SAOSC / Lakshya / Parallax / IDT)&#10;2) Working knowledge of SolidWorks, ANSYS, ArduPilot, or Python&#10;3) Minimum 6.5 CGPA and availability for full internship duration"></textarea>
              </div>
              <div style="font-size:0.78rem;font-weight:700;color:var(--ink);margin-bottom:6px;">Required Student Attachments &amp; Eligibility Gates:</div>
              <div class="grid-2" style="gap:8px;">
                <label class="checkbox-card" style="padding:8px 10px;">
                  <input type="checkbox" name="require_resume" checked />
                  <span><strong>Require Resume PDF / CV Link</strong><br/><small style="color:var(--ink-muted);">Student must upload Resume PDF or provide CV link.</small></span>
                </label>
                <label class="checkbox-card" style="padding:8px 10px;">
                  <input type="checkbox" name="require_linkedin" checked />
                  <span><strong>Require LinkedIn Profile URL</strong><br/><small style="color:var(--ink-muted);">Auto-mapped from student's Avartan profile or entered directly.</small></span>
                </label>
                <label class="checkbox-card" style="padding:8px 10px;">
                  <input type="checkbox" name="require_idt" />
                  <span><strong>Require SITMNG IDT / SIDE Project</strong><br/><small style="color:var(--ink-muted);">Student must link at least one IDT project or Discovery Code.</small></span>
                </label>
                <label class="checkbox-card" style="padding:8px 10px;">
                  <input type="checkbox" name="club_membership_required" />
                  <span><strong>Restrict to Active Club Members</strong><br/><small style="color:var(--ink-muted);">Verify active membership in the selected SIT Aero club.</small></span>
                </label>
              </div>
            </div>
          </div>

          <div class="form-field full">
            <label>Application Link or Referral Email (defaults to your registered email if blank)</label>
            <input class="input" name="application_target" id="post-job-app-target" value="${esc(user ? user.email : "")}" placeholder="https://careers... or referral@company.com" />
          </div>
          <div class="form-field full">
            <label>Role Description &amp; Advice for SIT Applicants *</label>
            <textarea class="textarea" name="description" required placeholder="Share what the team builds, internship deliverables, and what club or IDT projects stand out..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-job">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish Opening with Prerequisites</button>
          </div>
        </form>
      `,
      onMount(root) {
        const companyIn = root.querySelector("#post-job-company");
        const targetIn = root.querySelector("#post-job-app-target");
        const resolver = mountIdentityResolver(root.querySelector("#post-job-identity-slot"), user, {
          mode: "alumni",
          onMapped(profile) {
            if (companyIn && !companyIn.value.trim() && profile.company_or_title) {
              companyIn.value = profile.company_or_title;
            }
            if (targetIn && !targetIn.value.trim() && profile.email) {
              targetIn.value = profile.email;
            }
          },
        });
        root.querySelector("#cancel-job").addEventListener("click", closeModal);
        root.querySelector("#post-job-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const payload = {
              alumni_identifier: resolver.getIdentifier(),
              company: fd.get("company"),
              role_type: fd.get("role_type"),
              title: fd.get("title"),
              location_mode: fd.get("location_mode"),
              target_club: fd.get("target_club"),
              duration: fd.get("duration"),
              min_semester: fd.get("min_semester"),
              experience_level: fd.get("experience_level"),
              deadline: fd.get("deadline"),
              skills_required: fd.get("skills_required"),
              prerequisites: fd.get("prerequisites"),
              require_resume: fd.get("require_resume") === "on",
              require_linkedin: fd.get("require_linkedin") === "on",
              require_idt: fd.get("require_idt") === "on",
              club_membership_required: fd.get("club_membership_required") === "on",
              application_target: fd.get("application_target"),
              description: fd.get("description"),
            };
            const res = await global.AvartanAPI.createAlumniJob(payload);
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

  function openApplyJobModal(job, user, onSuccess) {
    const prereqItems = Array.isArray(job.prerequisites_list) && job.prerequisites_list.length
      ? job.prerequisites_list
      : (job.prerequisites || "").split("\n").map((s) => s.trim()).filter(Boolean);
    const reqBadges = [
      job.require_resume ? `<span class="badge badge-amber">Resume PDF / Link Required</span>` : `<span class="badge badge-slate">Resume Optional</span>`,
      job.require_linkedin ? `<span class="badge badge-blue">LinkedIn Required</span>` : `<span class="badge badge-slate">LinkedIn Optional</span>`,
      job.require_idt ? `<span class="badge badge-green">IDT Project Required</span>` : `<span class="badge badge-slate">IDT Project Recommended</span>`,
      job.club_membership_required ? `<span class="badge badge-red">Active ${esc(job.target_club_label)} Members Only</span>` : "",
    ]
      .filter(Boolean)
      .join(" ");

    openModal({
      title: `Apply with Resume, LinkedIn, IDT & Verified Portfolio — ${job.title}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:0.96rem;">${esc(job.company)}</strong> · ${esc(job.role_type)} · ${esc(job.location_mode)}<br/>
              <span style="font-size:0.82rem;">Shared by SIT Alumnus <strong>${esc(job.alumni_name)}</strong>${job.duration ? ` · ${esc(job.duration)}` : ""}${job.min_semester ? ` · ${esc(job.min_semester)}` : ""}</span>
            </div>
            <span class="badge badge-slate">${esc(job.target_club_label)}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">${reqBadges}</div>
          ${
            prereqItems.length
              ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(2,132,199,0.22);font-size:0.81rem;">
                   <strong style="display:block;color:var(--ink);margin-bottom:4px;">Prerequisites Specified by ${esc(job.alumni_name)}:</strong>
                   <ul style="margin:0;padding-left:18px;color:var(--ink-muted);line-height:1.55;">
                     ${prereqItems.map((p) => `<li>${esc(p)}</li>`).join("")}
                   </ul>
                 </div>`
              : ""
          }
        </div>

        <div id="apply-job-identity-slot" style="margin-bottom:10px;"></div>
        <div id="apply-member-status-slot" style="margin-bottom:12px;"></div>

        <form id="apply-job-form" class="form-grid">
          <div class="form-field full">
            <div class="alumni-lookup-box" style="background:#f8fafc;border-color:rgba(2,132,199,0.28);">
              <div class="mono" style="font-size:0.69rem;color:#0369a1;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;margin-bottom:8px;">
                Resume / CV Attachment ${job.require_resume ? "(Required — Upload PDF OR Paste Resume Link) *" : "(Recommended)"}
              </div>
              <div class="grid-2" style="gap:10px;">
                <div class="form-field">
                  <label>Upload Resume (PDF, DOC, DOCX · max 4.5 MB)</label>
                  <input class="input" type="file" id="apply-resume-file" accept=".pdf,.doc,.docx,image/png,image/jpeg" />
                </div>
                <div class="form-field">
                  <label>OR Resume / CV Cloud Link (Google Drive / Portfolio)</label>
                  <input class="input" name="resume_url" id="apply-resume-url" placeholder="https://drive.google.com/file/..." />
                </div>
              </div>
            </div>
          </div>

          <div class="form-field">
            <label>LinkedIn Profile URL ${job.require_linkedin ? "*" : "(Recommended)"}</label>
            <input class="input" name="linkedin_url" id="apply-linkedin-input" ${job.require_linkedin ? "required" : ""} value="${esc(user && user.linkedin_url ? user.linkedin_url : "")}" placeholder="https://linkedin.com/in/your-profile" />
          </div>
          <div class="form-field">
            <label>GitHub / Engineering Portfolio URL (Optional)</label>
            <input class="input" name="portfolio_url" id="apply-portfolio-input" value="${esc(user && user.github_url ? user.github_url : "")}" placeholder="https://github.com/your-handle" />
          </div>

          <div class="form-field full">
            <div class="alumni-lookup-box" style="background:#f0fdfa;border-color:rgba(13,148,136,0.32);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="mono" style="font-size:0.69rem;color:#0f766e;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">
                  Connect Your SITMNG IDT / SIDE Projects ${job.require_idt ? "(Required — Select or Paste Link) *" : "(Optional — Boosts Shortlisting)"}
                </span>
                <a href="https://sitmng.ac.in/idt/" target="_blank" rel="noopener noreferrer" style="font-size:0.75rem;font-weight:600;color:#0f766e;">SITMNG IDT Portal &nearr;</a>
              </div>
              <div id="apply-idt-list" style="margin-bottom:8px;font-size:0.8rem;color:var(--ink-muted);">
                Map your SIT Enrollment Number (USN) above to automatically load your Avartan IDT / SIDE projects.
              </div>
              <div class="form-field">
                <label>External SITMNG IDT Link or Discovery Code (Optional${job.require_idt ? " if Avartan IDT selected above" : ""})</label>
                <input class="input mono" name="idt_external_url" id="apply-idt-ext" placeholder="e.g., https://sitmng.ac.in/idt/... or SIDE-2026-SIT-AE-005" />
              </div>
            </div>
          </div>

          <div class="form-field full">
            <label>Statement of Interest &amp; Relevant Club / Laboratory Experience *</label>
            <textarea class="textarea" name="note" required placeholder="Highlight how you meet the alumnus's prerequisites, your SAOSC / Srinivas Lakshya / Aero Parallax builds, sensor bench experience, or IDT prototype outcomes..."></textarea>
          </div>

          ${
            prereqItems.length
              ? `<div class="form-field full">
                  <label class="checkbox-card" style="background:#fffbeb;border-color:#f59e0b;">
                    <input type="checkbox" name="prerequisites_confirmed" id="chk-prereq-confirm" required />
                    <span><strong>Prerequisites Confirmation:</strong> I confirm that I meet the prerequisites specified by ${esc(job.alumni_name)} above and authorize sharing my Department-Verified Avartan Portfolio, Resume, LinkedIn, and connected IDT records.</span>
                  </label>
                </div>`
              : ""
          }

          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-japp">Cancel</button>
            <button type="submit" class="btn btn-primary" id="btn-submit-job-app">Submit Application &amp; Portfolio</button>
          </div>
        </form>
      `,
      onMount(root) {
        const liInput = root.querySelector("#apply-linkedin-input");
        const portInput = root.querySelector("#apply-portfolio-input");
        const idtListEl = root.querySelector("#apply-idt-list");
        const memSlotEl = root.querySelector("#apply-member-status-slot");

        const renderStudentEnrichment = (prof) => {
          if (!prof) return;
          if (liInput && !liInput.value.trim() && prof.linkedin_url) liInput.value = prof.linkedin_url;
          if (portInput && !portInput.value.trim() && prof.github_url) portInput.value = prof.github_url;

          const mems = Array.isArray(prof.memberships) ? prof.memberships : [];
          if (memSlotEl) {
            if (mems.length) {
              memSlotEl.innerHTML = `
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.78rem;">
                  <span style="color:var(--ink-muted);font-weight:600;">Verified Club Memberships:</span>
                  ${mems.map((m) => `<span class="badge badge-green">${esc(m.club_short_name)} · ${esc(String(m.club_role || "member").replace("_", " "))}</span>`).join("")}
                </div>`;
            } else if (job.club_membership_required) {
              memSlotEl.innerHTML = `<div class="callout callout-warn" style="margin:0;font-size:0.8rem;padding:8px 10px;">Note: This opening is restricted to active <strong>${esc(job.target_club_label)}</strong> members. No active club membership is currently linked to this USN.</div>`;
            } else {
              memSlotEl.innerHTML = "";
            }
          }

          const idts = (Array.isArray(prof.idt_projects) ? prof.idt_projects : []).filter(
            (p) => !p.approval_status || p.approval_status === "published"
          );
          if (idtListEl) {
            if (idts.length) {
              idtListEl.innerHTML = `
                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${idts
                    .map(
                      (p) => `
                    <label class="checkbox-card" style="padding:7px 10px;background:#ffffff;border-color:rgba(13,148,136,0.28);">
                      <input type="checkbox" name="idt_project_id" value="${p.id}" checked />
                      <span>
                        <span class="asset-tag-pill" style="margin-right:4px;">${esc(p.discovery_code)}</span>
                        <strong>${esc(p.title)}</strong>
                        <span style="display:block;font-size:0.74rem;color:var(--ink-muted);">${esc(p.side_stage)} · Aligned Lab: ${esc(String(p.linked_club || "AE").toUpperCase())}</span>
                      </span>
                    </label>`
                    )
                    .join("")}
                </div>`;
            } else {
              idtListEl.innerHTML = `<span>No Avartan IDT Showcase projects found under this USN yet. You can paste your <a href="https://sitmng.ac.in/idt/" target="_blank" rel="noopener noreferrer" style="color:#0f766e;font-weight:600;">sitmng.ac.in/idt/</a> link or Discovery Code below.</span>`;
            }
          }
        };

        const hydrateFromUsn = async (prof) => {
          if (!prof) return;
          if (Array.isArray(prof.idt_projects) && Array.isArray(prof.memberships)) {
            renderStudentEnrichment(prof);
            return;
          }
          const q = prof.usn || prof.email || "";
          if (!q) return;
          try {
            const res = await global.AvartanAPI.lookupAlumni(q);
            if (res && res.profile) renderStudentEnrichment(res.profile);
          } catch (_) {
            renderStudentEnrichment(prof);
          }
        };

        const resolver = mountIdentityResolver(root.querySelector("#apply-job-identity-slot"), user, {
          mode: "participant",
          stepLabel: "Step 1 — Map Student Profile (SIT Enrollment No. / USN)",
          onMapped: hydrateFromUsn,
        });

        root.querySelector("#cancel-japp").addEventListener("click", closeModal);
        root.querySelector("#apply-job-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const resumeFileInput = root.querySelector("#apply-resume-file");
          const resumeUrl = String(fd.get("resume_url") || "").trim();
          const hasResumeFile = Boolean(resumeFileInput && resumeFileInput.files && resumeFileInput.files.length > 0);
          if (job.require_resume && !hasResumeFile && !resumeUrl) {
            showToast("Please upload your Resume PDF or paste a Resume link before submitting.", "error");
            return;
          }
          const selectedIdtIds = Array.from(root.querySelectorAll('input[name="idt_project_id"]:checked')).map((el) => Number(el.value));
          const idtExt = String(fd.get("idt_external_url") || "").trim();
          if (job.require_idt && selectedIdtIds.length === 0 && !idtExt) {
            showToast("Please select an IDT project or paste your SITMNG IDT link / Discovery Code.", "error");
            return;
          }

          try {
            const resumePayload = await readResumeFileAsPayload(resumeFileInput);
            const manual = resolver.getManualParticipant();
            const base = manual ? { ...manual } : { participant_identifier: resolver.getIdentifier() };
            const payload = {
              ...base,
              note: fd.get("note"),
              resume_url: resumeUrl,
              linkedin_url: fd.get("linkedin_url"),
              portfolio_url: fd.get("portfolio_url"),
              idt_project_ids: selectedIdtIds,
              idt_external_url: idtExt,
              prerequisites_confirmed: prereqItems.length ? fd.get("prerequisites_confirmed") === "on" : true,
              ...resumePayload,
            };
            const res = await global.AvartanAPI.applyAlumniJob(job.id, payload);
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

  function openRdCollabModal(user, onSuccess) {
    openModal({
      title: "Propose R&D & Academic Collaboration — SIT Mangaluru",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>Departmental R&amp;D Channel:</strong> Proposals submitted here are routed directly to the <strong>Head of Department (HOD)</strong>, Department of Aeronautical Engineering, SIT Mangaluru, for collaborative R&amp;D, joint prototypes, capstones, or MoU discussions.
        </div>
        <div id="rd-identity-slot" style="margin-bottom:14px;"></div>
        <form id="rd-collab-form" class="form-grid">
          <div class="form-field">
            <label>Company / Research Organization *</label>
            <input class="input" name="organization" id="rd-org-input" required value="${esc(user ? user.company_or_title : "")}" placeholder="e.g., Lakshya Space / NAL / Industry Lab" />
          </div>
          <div class="form-field">
            <label>Collaboration Track *</label>
            <select class="select" name="collab_type" required>
              <option value="Joint R&D Prototype">Joint R&amp;D Prototype</option>
              <option value="Industry Capstone / Problem Statement">Industry Capstone / Problem Statement</option>
              <option value="Lab & Testing Partnership">Lab &amp; Testing Partnership</option>
              <option value="MoU / Curriculum Advisory">MoU / Curriculum Advisory</option>
              <option value="Joint Research Paper / Patent">Joint Research Paper / Patent</option>
            </select>
          </div>
          <div class="form-field">
            <label>Target SIT Lab</label>
            <select class="select" name="target_lab">
              <option value="all">Department-Wide (SIT Aero)</option>
              <option value="saosc">SAOSC (Drones &amp; RC Planes)</option>
              <option value="lakshya">Srinivas Lakshya (Rockets &amp; CubeSats)</option>
              <option value="parallax">Aero Parallax (AR/VR Studio)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Preferred Discussion Slot with the Head of Department (HOD)</label>
            <input class="input" name="preferred_slot" placeholder="e.g., Saturdays 11 AM IST (Campus or Video Call)" />
          </div>
          <div class="form-field full">
            <label>Collaboration Title *</label>
            <input class="input" name="title" required placeholder="e.g., Joint Autonomous VTOL Wind-Shear Control Research with SAOSC" />
          </div>
          <div class="form-field full">
            <label>Technical Scope &amp; Proposed Role of SIT Students / Labs *</label>
            <textarea class="textarea" name="technical_scope" required placeholder="Describe the technical challenge, hardware/software scope, and how your team would collaborate with the department and SIT students..."></textarea>
          </div>
          <div class="form-field full">
            <label>Expected Academic / Research Outcome *</label>
            <input class="input" name="expected_outcome" required placeholder="e.g., Joint IEEE/AeSI paper, validated prototype, or 2 mentored final-year projects" />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-rd">Cancel</button>
            <button type="submit" class="btn btn-primary">Send Proposal to Head of Department</button>
          </div>
        </form>
      `,
      onMount(root) {
        const orgIn = root.querySelector("#rd-org-input");
        const resolver = mountIdentityResolver(root.querySelector("#rd-identity-slot"), user, {
          mode: "alumni",
          onMapped(profile) {
            if (orgIn && !orgIn.value.trim() && profile.company_or_title) {
              orgIn.value = profile.company_or_title;
            }
          },
        });
        root.querySelector("#cancel-rd").addEventListener("click", closeModal);
        root.querySelector("#rd-collab-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const payload = Object.fromEntries(fd.entries());
            payload.alumni_identifier = resolver.getIdentifier();
            const res = await global.AvartanAPI.submitRdCollab(payload);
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

  function openPrintableCitation(h) {
    const win = window.open("", "_blank", "width=980,height=720");
    if (!win) {
      showToast("Popup blocked — allow popups to print Official Citation.", "error");
      return;
    }
    win.document.write(`<!DOCTYPE html>
      <html><head><title>Avartan Citation of Honour — ${esc(h.name)}</title>
      <style>
        body { font-family: Georgia, "Times New Roman", serif; background:#f8fafc; margin:24px; color:#0a162c; }
        .cert { max-width:860px; margin:0 auto; background:#fffdf8; border:6px double #b45309; padding:42px 48px; text-align:center; position:relative; }
        .inner { border:1px solid rgba(180,83,9,0.35); padding:28px; }
        .eyebrow { font-family: -apple-system, sans-serif; font-size:11px; font-weight:800; letter-spacing:0.16em; text-transform:uppercase; color:#0369a1; }
        .tier { display:inline-block; margin:16px 0; padding:7px 20px; border-radius:999px; background:#07132c; color:#fde68a; font-family: -apple-system, sans-serif; font-weight:800; font-size:13px; letter-spacing:0.1em; text-transform:uppercase; }
        h1 { font-size:34px; margin:10px 0 4px; color:#07132c; }
        .sig { margin-top:34px; display:flex; justify-content:space-between; align-items:flex-end; font-family:-apple-system, sans-serif; font-size:12px; border-top:1px solid #cbd5e1; padding-top:14px; text-align:left; }
        @media print { .no-print { display:none; } body { margin:0; background:#fff; } }
      </style></head><body>
        <div class="cert"><div class="inner">
          <div class="eyebrow">AVARTAN (आवर्तन) · DEPARTMENT OF AERONAUTICAL ENGINEERING · SRINIVAS INSTITUTE OF TECHNOLOGY, MANGALURU</div>
          <div style="font-size:15px;letter-spacing:0.08em;text-transform:uppercase;margin-top:12px;color:#b45309;">Citation of Alumni Distinction</div>
          <div class="tier">${esc(h.tier)}</div>
          <div style="font-size:14px;color:#475569;font-style:italic;">Proudly Conferred Upon</div>
          <h1>${esc(h.name)}</h1>
          <div style="font-family:-apple-system,sans-serif;font-size:13px;color:#334155;margin-bottom:18px;">
            ${h.batch_year ? `SIT Aeronautical Batch of ${esc(h.batch_year)} · ` : ""}${esc(h.organization)}
          </div>
          <p style="font-size:16px;line-height:1.7;max-width:650px;margin:0 auto 18px;color:#1e293b;">${esc(h.citation_note)}</p>
          <div style="font-family:-apple-system,sans-serif;font-size:12px;color:#0f766e;font-weight:700;">
            Verified Contribution: ${h.components_count || 0} Laboratory Component(s) · ${h.workshops_count || 0} Workshop(s) · ${h.jobs_count || 0} Career Opening(s) · ${h.rd_count || 0} R&amp;D Collaboration(s) · ${h.challenges_count || 0} Design Challenge(s) · ${h.playbooks_count || 0} Playbook(s) · ${h.qa_answers_count || 0} Q&amp;A · ${h.mentorships_answered_count || 0} Mentorship(s)
          </div>
          ${
            (h.component_items || []).length
              ? `<div style="font-family:-apple-system,sans-serif;font-size:11.5px;color:#334155;margin-top:8px;"><strong>Components Contributed:</strong> ${esc(h.component_items.join(" · "))}</div>`
              : ""
          }
          <div class="sig">
            <div><strong>${esc(h.awarded_by)}</strong><br/>Department of Aeronautical Engineering, SIT Mangaluru</div>
            <div style="text-align:right;">Date: <strong>${esc(h.awarded_at)}</strong><br/><button class="no-print" onclick="window.print()" style="margin-top:6px;padding:7px 14px;font-weight:700;cursor:pointer;">Print / Save Citation PDF</button></div>
          </div>
        </div></div>
      </body></html>`);
    win.document.close();
  }

  function openOfficialCitationModal(h) {
    const shareText = `Honoured to receive the "${h.tier}" Citation from Avartan — Department of Aeronautical Engineering, Srinivas Institute of Technology, Mangaluru (signed by Dr. Praveen Shenoy) for alumni mentorship, laboratory component support, student career referrals, and academic R&D collaboration.`;
    const linkedinShareUrl = `https://www.linkedin.com/feed/?shareActive=true&mini=true&text=${encodeURIComponent(shareText)}`;

    openModal({
      title: `Avartan Citation of Honour — ${h.name}`,
      wide: true,
      bodyHtml: `
        <div class="citation-frame">
          <div class="mono" style="font-size:0.7rem;letter-spacing:0.12em;text-transform:uppercase;color:#0369a1;font-weight:700;">
            AVARTAN · DEPARTMENT OF AERONAUTICAL ENGINEERING · SRINIVAS INSTITUTE OF TECHNOLOGY, MANGALURU
          </div>
          <div style="margin:12px 0;">
            <span class="tier-seal ${esc(h.tier_key)}">★ ${esc(h.tier)}</span>
          </div>
          <div style="font-size:0.84rem;color:var(--ink-subtle);font-style:italic;">Conferred Upon</div>
          <h2 style="margin:4px 0 2px;font-size:1.75rem;color:var(--ink);">${esc(h.name)}</h2>
          <div style="font-size:0.86rem;color:var(--ink-muted);margin-bottom:14px;">
            ${h.batch_year ? `SIT Batch of ${esc(h.batch_year)} · ` : ""}${esc(h.organization)}
          </div>
          <p style="margin:0 auto 14px;max-width:620px;font-size:0.94rem;color:var(--ink);line-height:1.68;">
            ${esc(h.citation_note)}
          </p>
          ${
            (h.component_items || []).length
              ? `<div style="margin:0 auto 14px;max-width:600px;padding:9px 14px;border-radius:10px;background:rgba(14,165,233,0.08);border:1px solid rgba(14,165,233,0.25);font-size:0.8rem;color:var(--ink);">
                  <strong style="color:var(--accent-dark);">Direct Laboratory Components Contributed:</strong> ${esc(h.component_items.join(" · "))}
                </div>`
              : ""
          }
          <div class="chip-row" style="justify-content:center;margin-bottom:18px;">
            <span class="badge badge-green">${h.components_count || 0} Laboratory Component(s)</span>
            <span class="badge badge-blue">${h.workshops_count || 0} Workshop(s) / Lecture(s)</span>
            <span class="badge badge-slate">${h.jobs_count || 0} Career Opening(s)</span>
            <span class="badge badge-amber">${h.rd_count || 0} R&amp;D Collaboration(s)</span>
            <span class="badge badge-blue">${h.challenges_count || 0} Design Challenge(s)</span>
            <span class="badge badge-green">${h.playbooks_count || 0} Playbook(s)</span>
            <span class="badge badge-slate">${h.qa_answers_count || 0} Q&amp;A Answer(s)</span>
            <span class="badge badge-amber">${h.mentorships_answered_count || 0} Mentorship(s)</span>
          </div>
          <div style="border-top:1px solid var(--border);padding-top:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;text-align:left;font-size:0.8rem;">
            <div>
              <strong>${esc(h.awarded_by)}</strong><br/>
              <span style="color:var(--ink-subtle);">Issued: ${esc(h.awarded_at)} · Departmental Academic &amp; Industry Recognition</span>
            </div>
            <div class="toolbar-group">
              <a class="social-btn linkedin" href="${linkedinShareUrl}" target="_blank" rel="noopener noreferrer">Share Honour on LinkedIn</a>
              <button type="button" class="btn btn-primary btn-sm" id="btn-print-citation-pdf">Print / Save Citation PDF</button>
            </div>
          </div>
        </div>
      `,
      onMount(root) {
        root.querySelector("#btn-print-citation-pdf").addEventListener("click", () => openPrintableCitation(h));
      },
    });
  }

  function openConferHonorModal(honorees, onSuccess) {
    openModal({
      title: "Confer Official Avartan Honour & HOD Citation",
      bodyHtml: `
        <form id="confer-honor-form" class="form-grid">
          <div class="form-field full">
            <label>Select or Enter Alumnus *</label>
            <select class="select" id="honor-pick-select">
              <option value="">Choose an active alumnus (or type below)…</option>
              ${(honorees || []).map((h) => `<option value="${esc(h.email)}" data-name="${esc(h.name)}">${esc(h.name)} (${esc(h.organization)})</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Alumnus Full Name *</label>
            <input class="input" name="alumni_name" id="honor-name-in" required placeholder="e.g., Sanjana Pai" />
          </div>
          <div class="form-field">
            <label>Alumnus Email *</label>
            <input class="input" type="email" name="alumni_email" id="honor-email-in" required placeholder="alumnus@company.com" />
          </div>
          <div class="form-field full">
            <label>Distinction / Honour Title *</label>
            <select class="select" name="distinction_title" required>
              <option value="Kármán Laureate">Kármán Laureate (Highest Departmental Distinction)</option>
              <option value="Orbital Patron">Orbital Patron</option>
              <option value="Distinguished R&D Partner">Distinguished R&amp;D Partner</option>
              <option value="Stratosphere Fellow">Stratosphere Fellow</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Personal HOD Citation Message *</label>
            <textarea class="textarea" name="citation_note" required placeholder="Conferred in gratitude for opening engineering careers, guiding student labs, and strengthening R&D ties with SIT Mangaluru..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-honor">Cancel</button>
            <button type="submit" class="btn btn-primary">Confer Official Citation</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-honor").addEventListener("click", closeModal);
        const sel = root.querySelector("#honor-pick-select");
        sel.addEventListener("change", () => {
          const opt = sel.options[sel.selectedIndex];
          if (opt && opt.value) {
            root.querySelector("#honor-email-in").value = opt.value;
            root.querySelector("#honor-name-in").value = opt.getAttribute("data-name") || "";
          }
        });
        root.querySelector("#confer-honor-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.conferHonor(Object.fromEntries(fd.entries()));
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
  // Alumni Direct Component Contribution Modals (Request & Pledge Shipment)
  // ---------------------------------------------------------------------------
  function formatShippingAddressText(addr, refCode = "") {
    if (!addr) return "";
    const lines = [
      addr.recipient,
      addr.department,
      addr.institution,
      addr.street,
      addr.city_pin,
    ];
    if (refCode) lines.push(`Reference: ${refCode}`);
    return lines.join("\n");
  }

  function openComponentRequestModal(user, defaultClub, allowedClubs, onSuccess) {
    const clubsMeta = [
      { slug: "saosc", label: "SAOSC — Drones & RC Aircraft" },
      { slug: "lakshya", label: "Srinivas Lakshya Innovation Centre — Rockets & CubeSats" },
      { slug: "parallax", label: "Aero Parallax — AR/VR Studio" },
    ];
    const permitted = (allowedClubs && allowedClubs.length) ? clubsMeta.filter((c) => allowedClubs.includes(c.slug)) : clubsMeta;
    const selectedClub = defaultClub && permitted.some((c) => c.slug === defaultClub) ? defaultClub : permitted[0].slug;

    openModal({
      title: "Submit Laboratory Component Request for Alumni Support",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info">
          <strong>Direct In-Kind Component Support:</strong> Provide complete technical specifications (model number, voltage, interface, and project purpose) so alumni can source and ship the exact component directly to the Department of Aeronautical Engineering. No monetary requests are permitted.
        </div>
        <form id="component-request-form" class="form-grid">
          <div class="form-field">
            <label>Requesting Club / Laboratory *</label>
            <select class="select" name="club_slug" required>
              ${permitted.map((c) => `<option value="${esc(c.slug)}" ${c.slug === selectedClub ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Component Category *</label>
            <select class="select" name="category" required>
              <option value="Sensor">Sensor</option>
              <option value="Actuator">Actuator</option>
              <option value="Avionics & Flight Controller">Avionics &amp; Flight Controller</option>
              <option value="Telemetry & RF">Telemetry &amp; RF</option>
              <option value="Propulsion & Test Instrumentation">Propulsion &amp; Test Instrumentation</option>
              <option value="XR & Computing Hardware">XR &amp; Computing Hardware</option>
              <option value="Structural & Airframe">Structural &amp; Airframe</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Student Project / Mission Name *</label>
            <input class="input" name="project_name" required placeholder="e.g., Garuda-X5 Autonomous Mapping UAV / Lakshya-SR3 Avionics Bay" />
          </div>
          <div class="form-field">
            <label>Component Name *</label>
            <input class="input" name="component_name" required placeholder="e.g., u-blox ZED-F9P RTK GNSS Module" />
          </div>
          <div class="form-field">
            <label>Manufacturer &amp; Exact Model / Part Number</label>
            <input class="input mono" name="manufacturer_model" placeholder="e.g., SparkFun / u-blox ZED-F9P-04B" />
          </div>
          <div class="form-field">
            <label>Quantity Required *</label>
            <input class="input" type="number" name="quantity_needed" min="1" max="200" value="1" required />
          </div>
          <div class="form-field">
            <label>Unit</label>
            <input class="input" name="unit" value="units" placeholder="units / kits / pairs / sensors" />
          </div>
          <div class="form-field">
            <label>Priority Level</label>
            <select class="select" name="priority">
              <option value="Essential">Essential</option>
              <option value="High Priority">High Priority</option>
              <option value="Standard" selected>Standard</option>
            </select>
          </div>
          <div class="form-field">
            <label>Target Needed-By Date</label>
            <input class="input" type="date" name="needed_by" value="${defaultDueDate(30)}" />
          </div>
          <div class="form-field full">
            <label>Complete Technical Specifications (Voltage, Interface, Range, Compatibility) *</label>
            <textarea class="textarea" name="specifications" required placeholder="Specify operating voltage, communication bus (I2C/SPI/UART/CAN/USB-C), measurement accuracy, connector type, and compatibility with existing lab hardware..."></textarea>
          </div>
          <div class="form-field full">
            <label>Technical Datasheet or Reference Specification URL (Optional — for exact part verification)</label>
            <input class="input" name="reference_url" placeholder="https://www.manufacturer.com/datasheet-or-product-spec" />
          </div>
          <div class="form-field full">
            <label class="checkbox-card" style="background:rgba(14,165,233,0.06);border-color:rgba(14,165,233,0.3);">
              <input type="checkbox" name="allow_joint_pledge" id="chk-allow-joint-pledge" />
              <span><strong>Highlight for Joint Alumni Collaboration (Single-Source Shipment):</strong> Recommend this laboratory instrument for a group of collaborating alumni where one Lead Alumnus coordinates procurement and ships from a single source to the Head of Department.</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-comp-req">Cancel</button>
            <button type="submit" class="btn btn-primary">Submit Component Request</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-comp-req").addEventListener("click", closeModal);
        root.querySelector("#component-request-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const isJoint = fd.get("allow_joint_pledge") === "on";
            const res = await global.AvartanAPI.createComponentRequest({
              club_slug: fd.get("club_slug"),
              project_name: fd.get("project_name"),
              component_name: fd.get("component_name"),
              category: fd.get("category"),
              manufacturer_model: fd.get("manufacturer_model"),
              specifications: fd.get("specifications"),
              reference_url: fd.get("reference_url"),
              quantity_needed: Number(fd.get("quantity_needed") || 1),
              unit: fd.get("unit") || "units",
              priority: fd.get("priority") || "Standard",
              needed_by: fd.get("needed_by") || "",
              allow_joint_pledge: isJoint,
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

  function readBillFileAsPayload(fileInput) {
    return new Promise((resolve, reject) => {
      if (!fileInput || !fileInput.files || !fileInput.files[0]) {
        reject(new Error("Please attach the component purchase bill / vendor invoice (PDF, JPG, or PNG)."));
        return;
      }
      const file = fileInput.files[0];
      if (file.size > 4_500_000) {
        reject(new Error("Attached component bill exceeds the 4.5 MB file size limit."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve({ bill_filename: file.name, bill_content_base64: reader.result });
      reader.onerror = () => reject(new Error("Could not read the selected component bill file."));
      reader.readAsDataURL(file);
    });
  }

  function mountCoContributorsPicker(slotEl, getLeadEmail) {
    let list = [];
    const renderList = () => {
      slotEl.innerHTML = `
        <div class="alumni-lookup-box" style="background:rgba(14,165,233,0.05);border-color:rgba(14,165,233,0.28);">
          <div style="font-size:0.84rem;font-weight:700;color:var(--ink);margin-bottom:4px;">
            Co-Contributing Alumni (Single-Source Joint Shipment)
          </div>
          <p style="margin:0 0 10px;font-size:0.78rem;color:var(--ink-muted);line-height:1.45;">
            Add the <strong>Avartan Alumni Code</strong> (e.g., <code class="mono">AVT-ALM-2021-002</code>) or <strong>SIT Enrollment Number (USN)</strong> of each alumnus collaborating with you. The physical shipment stays consolidated from your single source for clean tracking, while every listed alumnus receives official recognition &amp; a Badge of Honour.
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <input class="input mono" data-co-input="1" style="flex:1;min-width:210px;" placeholder="Enter Co-Contributor Alumni Code or SIT USN (e.g. AVT-ALM-2021-002)" />
            <button type="button" class="btn btn-primary btn-sm" data-co-add="1">+ Add Co-Contributor</button>
          </div>
          <div data-co-status="1" style="font-size:0.76rem;color:var(--ink-subtle);margin-bottom:${list.length ? "10px" : "0"};"></div>
          ${
            list.length
              ? `<div style="display:flex;flex-direction:column;gap:8px;">
                  ${list
                    .map(
                      (co, idx) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border-radius:8px;background:#ffffff;border:1px solid var(--border);">
                      <div style="font-size:0.82rem;">
                        <strong>${esc(co.full_name)}</strong>
                        ${co.alumni_reg_no ? `<span class="asset-tag-pill" style="margin-left:5px;">${esc(co.alumni_reg_no)}</span>` : ""}
                        <div style="font-size:0.74rem;color:var(--ink-muted);">${esc(co.company_or_title || "SIT Alumnus")}${co.batch_year ? ` · Batch ${esc(co.batch_year)}` : ""}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:10px;">
                        <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.74rem;color:var(--ink-muted);cursor:pointer;">
                          <input type="checkbox" data-co-anon="${idx}" ${co.is_anonymous ? "checked" : ""} /> Anonymous publicly
                        </label>
                        <button type="button" class="btn btn-secondary btn-xs" data-co-remove="${idx}">Remove</button>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>
      `;

      const inp = slotEl.querySelector("[data-co-input]");
      const statusEl = slotEl.querySelector("[data-co-status]");
      const addCo = async () => {
        const q = (inp ? inp.value : "").trim();
        if (!q) {
          statusEl.innerHTML = `<span style="color:var(--crimson);">Enter a Co-Contributor's Avartan Alumni Code, SIT USN, or Email.</span>`;
          return;
        }
        statusEl.textContent = "Verifying registered alumni code…";
        try {
          const res = await global.AvartanAPI.lookupAlumni(q);
          const p = res.profile;
          const leadEm = (typeof getLeadEmail === "function" ? getLeadEmail() : "") || "";
          if (leadEm && p.email.toLowerCase() === leadEm.toLowerCase()) {
            statusEl.innerHTML = `<span style="color:var(--amber);">You are already mapped as the Lead Alumnus (single-source shipper).</span>`;
            return;
          }
          if (list.some((x) => x.email.toLowerCase() === p.email.toLowerCase())) {
            statusEl.innerHTML = `<span style="color:var(--amber);">${esc(p.full_name)} is already listed as a co-contributor.</span>`;
            return;
          }
          list.push({
            identifier: p.alumni_reg_no || p.usn || p.email,
            alumni_reg_no: p.alumni_reg_no || "",
            full_name: p.full_name,
            email: p.email,
            batch_year: p.batch_year,
            company_or_title: p.company_or_title || "",
            is_anonymous: false,
          });
          showToast(`Added ${p.full_name} as collaborating co-contributor.`, "success");
          renderList();
        } catch (err) {
          statusEl.innerHTML = `<span style="color:var(--crimson);">${esc(err.message)}</span>`;
        }
      };

      slotEl.querySelector("[data-co-add]").addEventListener("click", addCo);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addCo();
        }
      });
      slotEl.querySelectorAll("[data-co-remove]").forEach((btn) => {
        btn.addEventListener("click", () => {
          list.splice(Number(btn.getAttribute("data-co-remove")), 1);
          renderList();
        });
      });
      slotEl.querySelectorAll("[data-co-anon]").forEach((chk) => {
        chk.addEventListener("change", () => {
          const idx = Number(chk.getAttribute("data-co-anon"));
          if (list[idx]) list[idx].is_anonymous = chk.checked;
        });
      });
    };

    renderList();
    return {
      getCoContributors: () => list.map((c) => ({ identifier: c.identifier, is_anonymous: Boolean(c.is_anonymous) })),
      count: () => list.length,
    };
  }

  function honourBadgeCrestSVG(badgeTitle = "Equipment Benefactor", size = 38) {
    const t = String(badgeTitle || "").toLowerCase();
    const primary = t.includes("collab") || t.includes("consortium") ? "#0ea5e9" : t.includes("pioneer") ? "#10b981" : "#f59e0b";
    const secondary = t.includes("collab") || t.includes("consortium") ? "#bae6fd" : t.includes("pioneer") ? "#a7f3d0" : "#fde68a";
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="crest-${size}-${primary.slice(1)}" x1="0" y1="0" x2="48" y2="48">
            <stop offset="0%" stop-color="#0a1f44"/>
            <stop offset="100%" stop-color="#143a73"/>
          </linearGradient>
        </defs>
        <path d="M24 3L41 10.5V23.5C41 33.8 33.7 41.9 24 45C14.3 41.9 7 33.8 7 23.5V10.5L24 3Z" fill="url(#crest-${size}-${primary.slice(1)})" stroke="${primary}" stroke-width="2"/>
        <path d="M24 7.5L36.5 13V23C36.5 30.8 31.1 37 24 39.6C16.9 37 11.5 30.8 11.5 23V13L24 7.5Z" stroke="${secondary}" stroke-width="0.9" stroke-opacity="0.55"/>
        <ellipse cx="24" cy="23" rx="10" ry="4.2" transform="rotate(-24 24 23)" stroke="${secondary}" stroke-width="1.2"/>
        <path d="M24 14.5L26.2 20.2L32.2 20.5L27.4 24.1L29.1 29.8L24 26.5L18.9 29.8L20.6 24.1L15.8 20.5L21.8 20.2L24 14.5Z" fill="${primary}"/>
      </svg>`;
  }

  function openComponentPledgeModal(req, shippingAddress, user, onSuccess) {
    const startJoint = Boolean(req.allow_joint_pledge);
    const remaining = Math.max(1, Number(req.remaining_qty || (req.quantity_needed - req.quantity_pledged) || 1));
    const addrText = formatShippingAddressText(shippingAddress, `${req.club_short_name} · ${req.request_code}`);

    openModal({
      title: startJoint
        ? `Joint Alumni Collaboration Shipment — ${req.request_code}`
        : `Contribute Component Directly — ${req.request_code}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:0.96rem;">${esc(req.component_name)}</strong> (${esc(req.club_short_name)})<br/>
              <span style="font-size:0.82rem;">Project: <strong>${esc(req.project_name)}</strong> · Remaining Needed: <strong>${remaining} ${esc(req.unit)}</strong></span>
            </div>
            <span class="asset-tag-pill">${esc(req.request_code)}</span>
          </div>
          <div style="margin-top:8px;font-size:0.82rem;color:var(--ink-muted);border-top:1px solid rgba(2,132,199,0.2);padding-top:8px;">
            <strong>Specifications:</strong> ${esc(req.specifications)}
            ${req.manufacturer_model ? `<br/><strong>Model / Part Reference:</strong> <span class="mono">${esc(req.manufacturer_model)}</span>` : ""}
          </div>
        </div>

        <div class="shipping-inline-box" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <div class="mono" style="font-size:0.68rem;color:#fde68a;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;margin-bottom:4px;">Mandatory Shipping Address — Head of Department Only</div>
              <div style="font-size:0.85rem;color:#f8fafc;line-height:1.55;">
                <strong>${esc(shippingAddress.recipient)}</strong><br/>
                ${esc(shippingAddress.department)}, ${esc(shippingAddress.institution)}<br/>
                ${esc(shippingAddress.street)}, ${esc(shippingAddress.city_pin)}
              </div>
              <div class="mono" style="font-size:0.73rem;color:#7dd3fc;margin-top:6px;">
                All shipments must be addressed exclusively to the Head of Department (HOD) per the label above — no other recipient. Attach the vendor purchase bill below; your unique Shipment Number (AVT-SHP-YYYY-XXXX) &amp; printable receipt are issued immediately.
              </div>
            </div>
            <button type="button" class="btn btn-hero-ghost btn-xs" id="btn-copy-modal-addr">Copy HoD Address</button>
          </div>
        </div>

        <!-- Step 1: Lead Alumnus Identity Mapping (Single-Source Shipper) -->
        <div id="pledge-lead-identity-slot" style="margin-bottom:14px;"></div>

        <form id="component-pledge-form" class="form-grid">
          <div class="form-field full">
            <label class="checkbox-card" style="background:rgba(14,165,233,0.06);border-color:rgba(14,165,233,0.32);">
              <input type="checkbox" name="is_joint_collab" id="chk-pledge-joint-collab" ${startJoint ? "checked" : ""} />
              <span><strong>Joint Alumni Collaboration (Single-Source Shipment):</strong> Contributing together with fellow alumni? You take the lead for one unified shipment, and add the <strong>Avartan Alumni Codes / SIT USNs</strong> of your co-contributing alumni below so everyone receives recognition without splitting parcels.</span>
            </label>
          </div>

          <div class="form-field full ${startJoint ? "" : "hidden"}" id="pledge-co-slot"></div>

          <div class="form-field">
            <label>Quantity Contributing (${esc(req.unit)}) *</label>
            <input class="input" type="number" name="quantity_pledged" min="1" max="${remaining}" value="${remaining}" required />
          </div>
          <div class="form-field">
            <label>Delivery / Dispatch Method (To HOD) *</label>
            <select class="select" name="dispatch_method" required>
              <option value="Vendor Direct Delivery">Vendor Direct Delivery (Addressed to Dr. Praveen Shenoy, HOD)</option>
              <option value="Direct Courier Shipment">Direct Courier Shipment (Addressed to Dr. Praveen Shenoy, HOD)</option>
              <option value="In-Person Campus Delivery">In-Person Delivery to HOD Office, SIT Valachil</option>
              <option value="Joint Alumni Collaboration (Single-Source Shipment)" ${startJoint ? "selected" : ""}>Joint Alumni Collaboration (Single-Source Shipment to HOD)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Expected Delivery Date</label>
            <input class="input" type="date" name="expected_delivery_date" value="${defaultDueDate(7)}" />
          </div>
          <div class="form-field">
            <label>Courier AWB / Vendor Order Reference (Optional)</label>
            <input class="input mono" name="courier_tracking" placeholder="e.g., BlueDart AWB #... or Vendor Order Ref" />
          </div>
          <div class="form-field full">
            <div class="alumni-lookup-box" style="background:#fffbeb;border-color:#f59e0b;">
              <label style="display:block;font-weight:700;color:var(--ink);margin-bottom:6px;">
                Attach Component Purchase Bill / Vendor Invoice (Compulsory — PDF, JPG, or PNG, max 4.5 MB) *
              </label>
              <input class="input" type="file" id="pledge-bill-file" accept=".pdf,image/png,image/jpeg,image/webp" required />
              <div style="font-size:0.75rem;color:var(--ink-muted);margin-top:5px;">
                No monetary figures are entered on Avartan. Equipment cost details are documented exclusively through this attached purchase bill for institutional audit &amp; lab asset records.
              </div>
            </div>
          </div>
          <div class="form-field full">
            <label>Note for Head of Department &amp; Laboratory Team</label>
            <textarea class="textarea" name="notes" placeholder="Optional accessories, calibration certificates, or shipment notes..."></textarea>
          </div>
          <div class="form-field full">
            <label class="checkbox-card" style="background:var(--surface-alt);border-color:var(--border-strong);">
              <input type="checkbox" name="is_anonymous" id="chk-pledge-anonymous" />
              <span><strong>Prefer Anonymous Public Recognition:</strong> Display as <em>Anonymous SIT Alumnus (Batch Year)</em> on public leaderboards, donor walls, and laboratory inventory tags. Your verified Alumni ID remains visible only on your private receipt and to the Head of Department (HOD).</span>
            </label>
          </div>
          <div class="form-field full">
            <label class="checkbox-card">
              <input type="checkbox" name="in_kind_confirmed" checked required />
              <span><strong>Direct In-Kind Hardware Confirmation:</strong> I confirm this is a direct physical hardware shipment addressed exclusively to Dr. Praveen Shenoy, Head of Department, SIT Mangaluru, with no monetary transaction handled through Avartan.</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-comp-plg">Cancel</button>
            <button type="submit" class="btn btn-primary" id="btn-submit-comp-pledge">Confirm Shipment &amp; Issue Instant Receipt</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#pledge-lead-identity-slot"), user, {
          mode: "alumni",
          stepLabel: "Step 1 — Map Lead Alumnus Profile (Single-Source Shipper · Alumni Code / SIT USN)",
        });
        const coSlot = root.querySelector("#pledge-co-slot");
        const coPicker = mountCoContributorsPicker(coSlot, () => {
          const p = resolver.getProfile();
          return p ? p.email : "";
        });
        const jointChk = root.querySelector("#chk-pledge-joint-collab");
        if (jointChk) {
          jointChk.addEventListener("change", () => {
            coSlot.classList.toggle("hidden", !jointChk.checked);
          });
        }

        root.querySelector("#cancel-comp-plg").addEventListener("click", closeModal);
        const copyBtn = root.querySelector("#btn-copy-modal-addr");
        if (copyBtn) {
          copyBtn.addEventListener("click", async () => {
            try {
              await navigator.clipboard.writeText(addrText);
              showToast("Head of Department shipping address copied to clipboard.", "success");
            } catch (_) {
              window.prompt("Copy the Head of Department shipping address:", addrText);
            }
          });
        }

        root.querySelector("#component-pledge-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const billInput = root.querySelector("#pledge-bill-file");
          try {
            const billPayload = await readBillFileAsPayload(billInput);
            const coList = jointChk && jointChk.checked ? coPicker.getCoContributors() : [];
            const payload = {
              alumni_identifier: resolver.getIdentifier(),
              quantity_pledged: Number(fd.get("quantity_pledged") || 1),
              dispatch_method: fd.get("dispatch_method"),
              courier_tracking: fd.get("courier_tracking"),
              expected_delivery_date: fd.get("expected_delivery_date"),
              notes: fd.get("notes"),
              is_anonymous: fd.get("is_anonymous") === "on",
              in_kind_confirmed: fd.get("in_kind_confirmed") === "on",
              co_contributors: coList,
              ...billPayload,
            };
            const res = await global.AvartanAPI.pledgeComponent(req.id, payload);
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) await onSuccess();
            if (res.receipt) openPledgeReceiptModal(res.receipt);
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Voluntary Alumni Hardware Shipment Modal (Solo or Single-Source Joint Collaboration)
  // ---------------------------------------------------------------------------
  function openVoluntaryShipmentModal(shippingAddress, user, onSuccess, opts = {}) {
    const startJoint = Boolean(opts && opts.startJoint);
    const addr = shippingAddress || {};
    const addrText = formatShippingAddressText(addr);
    openModal({
      title: startJoint
        ? "Joint Alumni Collaboration — Single-Source Hardware Shipment to HOD"
        : "Contribute Any Hardware of Your Choice (Ship Exclusively to HOD)",
      wide: true,
      bodyHtml: `
        <div class="shipping-inline-box" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="mono" style="font-size:0.7rem;color:#fde68a;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">Mandatory Shipping Address — Head of Department Only</span>
            <button type="button" class="btn btn-hero-ghost btn-xs" id="btn-copy-vol-addr">Copy HoD Address</button>
          </div>
          <div style="font-size:0.85rem;color:#ffffff;line-height:1.55;">
            <strong style="color:#ffffff;">${esc(addr.recipient || "Dr. Praveen Shenoy, Professor & Head of Department")}</strong><br/>
            ${esc(addr.department || "Department of Aeronautical Engineering")}, ${esc(addr.institution || "Srinivas Institute of Technology")}<br/>
            ${esc(addr.street || "Valachil, Merlapadavu")}, ${esc(addr.city_pin || "Mangaluru — 574143, Karnataka, India")}
          </div>
          <div class="mono" style="font-size:0.73rem;color:#7dd3fc;margin-top:8px;">
            All parcels must be addressed exclusively to the Head of Department (HOD) per the shipping label above — never to students or club rooms. Attach the component purchase bill below; your unique Shipment Number (AVT-SHP-YYYY-XXXX) &amp; printable receipt are issued immediately.
          </div>
        </div>

        <div id="vol-ship-identity-slot" style="margin-bottom:14px;"></div>

        <form id="voluntary-shipment-form" class="form-grid">
          <div class="form-field full">
            <label class="checkbox-card" style="background:rgba(14,165,233,0.07);border-color:rgba(14,165,233,0.35);">
              <input type="checkbox" name="is_joint_collab" id="chk-vol-joint" ${startJoint ? "checked" : ""} />
              <span><strong>Joint Alumni Collaboration (Single-Source Shipment):</strong> Contributing together with fellow alumni? You act as the Lead Alumnus shipping from one single source to the HOD, and list the <strong>Avartan Alumni Codes / SIT USNs</strong> of your co-contributing alumni below so everyone is recognized together.</span>
            </label>
          </div>

          <div class="form-field full ${startJoint ? "" : "hidden"}" id="vol-co-slot"></div>

          <div class="form-field full">
            <label>Component, Sensor, Actuator, or Instrument Name *</label>
            <input class="input" name="component_name" required placeholder="e.g., Pixhawk 6C Flight Controller, Rigol 100 MHz Oscilloscope, or Brushless Motor Kit" />
          </div>
          <div class="form-field">
            <label>Hardware Category *</label>
            <select class="select" name="category" required>
              <option value="Sensor">Sensor</option>
              <option value="Actuator">Actuator</option>
              <option value="Avionics & Flight Controller">Avionics &amp; Flight Controller</option>
              <option value="Telemetry & RF">Telemetry &amp; RF</option>
              <option value="Propulsion & Test Instrumentation">Propulsion &amp; Test Instrumentation</option>
              <option value="XR & Computing Hardware">XR &amp; Computing Hardware</option>
              <option value="Structural & Airframe">Structural &amp; Airframe</option>
            </select>
          </div>
          <div class="form-field">
            <label>Authorized Receiver (Exclusive — HOD Only)</label>
            <input class="input" type="text" value="Dr. Praveen Shenoy — Head of Department (Only)" readonly style="background:var(--surface-alt);font-weight:600;color:var(--ink);cursor:not-allowed;" />
            <div style="font-size:0.73rem;color:var(--ink-muted);margin-top:4px;">
              Received exclusively by the HOD (no other recipient). Internal lab allocation is performed by the Head of Department upon arrival.
            </div>
          </div>
          <div class="form-field">
            <label>Hardware Condition *</label>
            <select class="select" name="item_condition" required>
              <option value="Brand New">Brand New</option>
              <option value="Industry Surplus — Tested Working">Industry Surplus — Tested Working</option>
            </select>
          </div>
          <div class="form-field">
            <label>Make &amp; Model Number</label>
            <input class="input mono" name="manufacturer_model" placeholder="e.g., Holybro Pixhawk 6C / Saleae Logic Pro 16" />
          </div>
          <div class="form-field">
            <label>Quantity *</label>
            <input class="input" type="number" name="quantity_pledged" min="1" max="200" value="1" required />
          </div>
          <div class="form-field">
            <label>Unit</label>
            <input class="input" name="unit" value="units" placeholder="units / kits / pairs / instruments" />
          </div>
          <div class="form-field full">
            <label>Technical Specifications &amp; Included Accessories *</label>
            <textarea class="textarea" name="specifications" required placeholder="Mention voltage, interfaces, calibration state, cables, probes, or suggested student application..."></textarea>
          </div>
          <div class="form-field">
            <label>Delivery / Dispatch Method (Single Source to HOD) *</label>
            <select class="select" name="dispatch_method" required>
              <option value="Direct Courier Shipment">Direct Courier Shipment to Dr. Praveen Shenoy (HOD)</option>
              <option value="Vendor Direct Delivery">Vendor Direct Delivery to Dr. Praveen Shenoy (HOD)</option>
              <option value="In-Person Campus Delivery">In-Person Delivery to HOD Office, SIT Valachil</option>
              <option value="Joint Alumni Collaboration (Single-Source Shipment)" ${startJoint ? "selected" : ""}>Joint Alumni Collaboration (Single-Source Shipment to HOD)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Expected Delivery Date</label>
            <input class="input" type="date" name="expected_delivery_date" value="${defaultDueDate(7)}" />
          </div>
          <div class="form-field">
            <label>Courier AWB / Vendor Order Reference (Optional)</label>
            <input class="input mono" name="courier_tracking" placeholder="e.g., BlueDart AWB #... (can add later too)" />
          </div>
          <div class="form-field">
            <label>Datasheet / Product Reference URL (Optional)</label>
            <input class="input" name="reference_url" placeholder="https://..." />
          </div>
          <div class="form-field full">
            <div class="alumni-lookup-box" style="background:#fffbeb;border-color:#f59e0b;">
              <label style="display:block;font-weight:700;color:var(--ink);margin-bottom:6px;">
                Attach Component Purchase Bill / Vendor Invoice (Compulsory — PDF, JPG, or PNG, max 4.5 MB) *
              </label>
              <input class="input" type="file" id="vol-bill-file" accept=".pdf,image/png,image/jpeg,image/webp" required />
              <div style="font-size:0.75rem;color:var(--ink-muted);margin-top:5px;">
                No monetary values are entered anywhere on Avartan. Equipment pricing is disclosed solely through this attached vendor bill for official department documentation.
              </div>
            </div>
          </div>
          <div class="form-field full">
            <label>Note for Head of Department &amp; Laboratory Team (Optional)</label>
            <textarea class="textarea" name="notes" placeholder="Optional handling guidance, recommended student projects, or bench setup advice..."></textarea>
          </div>
          <div class="form-field full">
            <label class="checkbox-card" style="background:var(--surface-alt);border-color:var(--border-strong);">
              <input type="checkbox" name="is_anonymous" />
              <span><strong>Prefer Anonymous Public Recognition:</strong> Display as <em>Anonymous SIT Alumnus (Batch Year)</em> on public donor walls, leaderboards, and laboratory inventory tags. Your verified Alumni ID remains visible only on your private receipt and to the Head of Department (HOD).</span>
            </label>
          </div>
          <div class="form-field full">
            <label class="checkbox-card">
              <input type="checkbox" name="in_kind_confirmed" checked required />
              <span><strong>Direct In-Kind Hardware Confirmation:</strong> I confirm this is a voluntary physical hardware shipment addressed exclusively to Dr. Praveen Shenoy, Head of Department, SIT Mangaluru, with no monetary transaction handled through Avartan.</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-vol-ship">Cancel</button>
            <button type="submit" class="btn btn-primary" id="btn-submit-vol-ship">Confirm Shipment &amp; Issue Instant Receipt</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#vol-ship-identity-slot"), user, {
          mode: "alumni",
          stepLabel: "Step 1 — Map Lead Alumnus Profile (Single-Source Shipper · Alumni Code / SIT USN)",
        });
        const coSlot = root.querySelector("#vol-co-slot");
        const coPicker = mountCoContributorsPicker(coSlot, () => {
          const p = resolver.getProfile();
          return p ? p.email : "";
        });
        const jointChk = root.querySelector("#chk-vol-joint");
        if (jointChk) {
          jointChk.addEventListener("change", () => {
            coSlot.classList.toggle("hidden", !jointChk.checked);
          });
        }
        root.querySelector("#cancel-vol-ship").addEventListener("click", closeModal);
        const copyBtn = root.querySelector("#btn-copy-vol-addr");
        if (copyBtn) {
          copyBtn.addEventListener("click", async () => {
            try {
              await navigator.clipboard.writeText(addrText);
              showToast("Head of Department shipping address copied to clipboard.", "success");
            } catch (_) {
              window.prompt("Copy the Head of Department shipping address:", addrText);
            }
          });
        }
        root.querySelector("#voluntary-shipment-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const billInput = root.querySelector("#vol-bill-file");
          try {
            const billPayload = await readBillFileAsPayload(billInput);
            const coList = jointChk && jointChk.checked ? coPicker.getCoContributors() : [];
            const res = await global.AvartanAPI.createVoluntaryShipment({
              alumni_identifier: resolver.getIdentifier(),
              component_name: fd.get("component_name"),
              category: fd.get("category"),
              item_condition: fd.get("item_condition"),
              manufacturer_model: fd.get("manufacturer_model"),
              quantity_pledged: Number(fd.get("quantity_pledged") || 1),
              unit: fd.get("unit"),
              specifications: fd.get("specifications"),
              dispatch_method: fd.get("dispatch_method"),
              expected_delivery_date: fd.get("expected_delivery_date"),
              courier_tracking: fd.get("courier_tracking"),
              reference_url: fd.get("reference_url"),
              notes: fd.get("notes"),
              is_anonymous: fd.get("is_anonymous") === "on",
              in_kind_confirmed: fd.get("in_kind_confirmed") === "on",
              co_contributors: coList,
              ...billPayload,
            });
            showToast(res.message, "success");
            closeModal();
            if (onSuccess) await onSuccess();
            if (res.receipt) openPledgeReceiptModal(res.receipt);
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Official Instant Pledge & Shipment Receipt Modal (Issued Immediately on Pledge)
  // ---------------------------------------------------------------------------
  function openPrintablePledgeReceipt(r) {
    const win = window.open("", "_blank", "width=860,height=780");
    if (!win) {
      showToast("Popup blocked — allow popups to print or save receipt PDF.", "error");
      return;
    }
    const addr = r.shipping_address || {};
    const coList = r.co_contributors || [];
    const coHtml = coList.length
      ? coList
          .map(
            (co) =>
              `${esc(co.name)}${co.alumni_reg_no ? ` (${esc(co.alumni_reg_no)})` : ""}${co.batch_year && !String(co.name).includes(String(co.batch_year)) ? ` · Batch ${esc(co.batch_year)}` : ""}`
          )
          .join("<br/>")
      : "";
    win.document.write(`<!DOCTYPE html>
      <html><head><title>Avartan Shipment Pledge Receipt — ${esc(r.pledge_receipt_no)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color:#0a162c; max-width:740px; margin:24px auto; padding:0 18px; }
        .head { background:#06132b; color:#fff; padding:22px 24px; border-radius:12px; display:flex; justify-content:space-between; align-items:flex-start; gap:14px; }
        .code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:20px; font-weight:800; color:#fde68a; letter-spacing:0.04em; }
        .box { border:1px solid #cbd5e1; border-radius:10px; padding:14px 16px; margin-top:14px; }
        .label-box { border:2px dashed #0f172a; border-radius:10px; padding:16px 18px; margin-top:16px; background:#f8fafc; }
        table { width:100%; border-collapse:collapse; font-size:13px; }
        td { padding:6px 4px; border-bottom:1px solid #e2e8f0; vertical-align:top; }
        td.k { width:34%; font-weight:700; color:#475569; }
        @media print { .no-print { display:none; } }
      </style></head><body>
        <div class="head">
          <div>
            <div style="font-size:11px;letter-spacing:0.09em;text-transform:uppercase;color:#7dd3fc;">AVARTAN · SRINIVAS INSTITUTE OF TECHNOLOGY, MANGALURU</div>
            <h1 style="margin:6px 0 4px;font-size:21px;">Official In-Kind Shipment Pledge Receipt</h1>
            <div style="font-size:12px;color:#cbd5e1;">Department of Aeronautical Engineering · Issued: ${esc(r.issued_at)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:10px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.08em;">Unique Shipment No.</div>
            <div class="code">${esc(r.pledge_receipt_no)}</div>
            <div style="font-size:11px;color:#7dd3fc;margin-top:3px;">Ref: ${esc(r.request_code)}</div>
          </div>
        </div>

        <div class="box">
          <table>
            <tr><td class="k">${coList.length ? "Lead Alumnus (Single-Source Shipper)" : "Contributing Alumnus"}</td><td><strong>${esc(r.donor_name)}</strong>${r.alumni_reg_no ? ` (${esc(r.alumni_reg_no)})` : ""}${r.donor_batch ? ` · SIT Batch ${esc(r.donor_batch)}` : ""}</td></tr>
            <tr><td class="k">Organization</td><td>${esc(r.donor_org)}</td></tr>
            ${coHtml ? `<tr><td class="k">Co-Contributing Alumni (${coList.length})</td><td>${coHtml}</td></tr>` : ""}
            <tr><td class="k">Component / Equipment</td><td><strong>${esc(r.component_name)}</strong>${r.manufacturer_model ? ` · ${esc(r.manufacturer_model)}` : ""}</td></tr>
            <tr><td class="k">Category</td><td>${esc(r.category)}</td></tr>
            <tr><td class="k">Authorized Receiver</td><td><strong>${esc(r.authorized_receiver || "Dr. Praveen Shenoy, Professor & Head of Department (HOD Only)")}</strong></td></tr>
            <tr><td class="k">Internal Lab Allocation</td><td>${esc(r.target_lab_label)}</td></tr>
            <tr><td class="k">Quantity &amp; Condition</td><td><strong>×${esc(r.quantity_pledged)} ${esc(r.unit)}</strong> (${esc(r.item_condition)})</td></tr>
            <tr><td class="k">Attached Purchase Bill</td><td><strong>${esc(r.bill_filename || "Attached Vendor Bill")}</strong> (Pricing disclosed exclusively in bill)</td></tr>
            <tr><td class="k">Dispatch Method</td><td>${esc(r.dispatch_method)}${r.courier_tracking ? ` · Ref: ${esc(r.courier_tracking)}` : ""}${r.expected_delivery_date ? ` · ETA: ${esc(r.expected_delivery_date)}` : ""}</td></tr>
          </table>
          ${r.privacy_note ? `<div style="margin-top:8px;font-size:11px;color:#0369a1;">Privacy Note: ${esc(r.privacy_note)}</div>` : ""}
        </div>

        <div class="label-box">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:#b45309;margin-bottom:6px;">
            Mandatory Shipping Label — Address Exclusively to Head of Department (No Other Recipient)
          </div>
          <div style="font-size:14px;line-height:1.6;">
            <strong>TO: ${esc(addr.recipient || "Dr. Praveen Shenoy, Professor & Head of Department")}</strong><br/>
            ${esc(addr.department || "Department of Aeronautical Engineering")}<br/>
            ${esc(addr.institution || "Srinivas Institute of Technology")}<br/>
            ${esc(addr.street || "Valachil, Merlapadavu")}, ${esc(addr.city_pin || "Mangaluru — 574143, Karnataka, India")}<br/>
            Email: ${esc(addr.contact_email || "hod.aero@sitmng.ac.in")}
          </div>
          <div style="margin-top:10px;padding-top:8px;border-top:1px solid #cbd5e1;font-family:monospace;font-size:13px;font-weight:700;">
            PARCEL REFERENCE: ${esc(r.pledge_receipt_no)} &nbsp;|&nbsp; ITEM CODE: ${esc(r.request_code)}
          </div>
        </div>

        <p style="font-size:11px;color:#475569;margin-top:14px;">${esc(r.non_monetary_note)}</p>
        <div class="no-print" style="text-align:right;margin-top:14px;">
          <button onclick="window.print()" style="padding:9px 18px;font-weight:700;cursor:pointer;">Print / Save PDF Receipt</button>
        </div>
      </body></html>`);
    win.document.close();
  }

  function openPledgeReceiptModal(r) {
    if (!r) return;
    const addr = r.shipping_address || {};
    const coList = r.co_contributors || [];
    const labelText = [
      `TO: ${addr.recipient || "Dr. Praveen Shenoy, Professor & Head of Department"}`,
      addr.department || "Department of Aeronautical Engineering",
      addr.institution || "Srinivas Institute of Technology",
      `${addr.street || "Valachil, Merlapadavu"}, ${addr.city_pin || "Mangaluru — 574143, Karnataka, India"}`,
      `Contact: ${addr.contact_email || "hod.aero@sitmng.ac.in"}`,
      `UNIQUE SHIPMENT NO.: ${r.pledge_receipt_no} | ITEM REF: ${r.request_code}`,
    ].join("\n");

    openModal({
      title: `Official Shipment Pledge Receipt — ${r.pledge_receipt_no}`,
      wide: true,
      bodyHtml: `
        <div class="receipt-code-hero">
          <div>
            <div class="mono" style="font-size:0.68rem;color:#6ee7b7;letter-spacing:0.1em;text-transform:uppercase;font-weight:700;">
              ${coList.length ? `Single-Source Joint Alumni Shipment (${1 + coList.length} Alumni) · Instant Receipt` : "Pledge Confirmed · Official Instant Alumni Receipt"}
            </div>
            <div class="receipt-code-val mono">${esc(r.pledge_receipt_no)}</div>
            <div style="font-size:0.8rem;color:rgba(226,232,240,0.85);margin-top:2px;">
              Item Ref: <span class="mono">${esc(r.request_code)}</span> · Issued: <span class="mono">${esc(r.issued_at)}</span>
            </div>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-hero-ghost btn-xs" id="btn-copy-receipt-no">Copy Unique No.</button>
            <button type="button" class="btn btn-hero btn-xs" id="btn-print-pledge-receipt">Print / Save PDF Receipt</button>
          </div>
        </div>

        <div class="callout callout-info" style="margin-bottom:14px;">
          <div class="grid-2" style="gap:10px;font-size:0.83rem;">
            <div>
              <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-subtle);font-weight:700;">${coList.length ? "Lead Alumnus (Single-Source Shipper)" : "Alumnus Contributor"}</div>
              <strong>${esc(r.donor_name)}</strong>${r.alumni_reg_no ? ` <span class="mono">(${esc(r.alumni_reg_no)})</span>` : ""}<br/>
              <span style="color:var(--ink-muted);">${esc(r.donor_org)}${r.donor_batch ? ` · Batch ${esc(r.donor_batch)}` : ""}</span>
            </div>
            <div>
              <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-subtle);font-weight:700;">Hardware Commitment</div>
              <strong>${esc(r.component_name)}</strong><br/>
              <span style="color:var(--ink-muted);">×${esc(r.quantity_pledged)} ${esc(r.unit)} (${esc(r.item_condition || "Brand New")}) · Receiver: <strong>Dr. Praveen Shenoy (HOD Only)</strong></span>
            </div>
            <div>
              <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-subtle);font-weight:700;">Dispatch &amp; Tracking</div>
              ${esc(r.dispatch_method)}${r.courier_tracking ? `<br/><span class="mono" style="font-size:0.76rem;">Ref: ${esc(r.courier_tracking)}</span>` : ""}
            </div>
            <div>
              <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-subtle);font-weight:700;">Attached Component Bill</div>
              ${
                r.bill_file_url
                  ? `<a class="btn btn-secondary btn-xs" href="${esc(r.bill_file_url)}" target="_blank" rel="noopener noreferrer" style="margin-top:3px;">View Attached Bill (${esc(r.bill_filename || "Invoice")}) &nearr;</a>`
                  : `<span style="color:var(--ink-muted);">Purchase bill on file</span>`
              }
            </div>
          </div>
          ${
            coList.length
              ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(2,132,199,0.2);font-size:0.8rem;">
                  <strong style="display:block;margin-bottom:4px;color:var(--ink);">Collaborating Co-Contributors (${coList.length}):</strong>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${coList
                      .map(
                        (co) =>
                          `<span class="chip"><strong>${esc(co.name)}</strong>${co.alumni_reg_no ? ` · <span class="mono">${esc(co.alumni_reg_no)}</span>` : ""}${co.batch_year && !String(co.name).includes(String(co.batch_year)) ? ` (Batch ${esc(co.batch_year)})` : ""}</span>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
          ${r.privacy_note ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(2,132,199,0.2);font-size:0.77rem;color:#0369a1;">${esc(r.privacy_note)}</div>` : ""}
        </div>

        <div class="shipping-inline-box" style="margin-bottom:14px;border:1px solid rgba(253,230,138,0.45);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="mono" style="font-size:0.7rem;color:#fde68a;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;">
              Mandatory Shipping Address — Head of Department Only (No Other Recipient)
            </span>
            <button type="button" class="btn btn-hero-ghost btn-xs" id="btn-copy-hod-label">Copy HoD Shipping Label</button>
          </div>
          <div style="font-size:0.86rem;line-height:1.58;color:#ffffff;">
            <strong>${esc(addr.recipient || "Dr. Praveen Shenoy, Professor & Head of Department")}</strong><br/>
            ${esc(addr.department || "Department of Aeronautical Engineering")}, ${esc(addr.institution || "Srinivas Institute of Technology")}<br/>
            ${esc(addr.street || "Valachil, Merlapadavu")}, ${esc(addr.city_pin || "Mangaluru — 574143, Karnataka, India")}
          </div>
          <div class="mono" style="font-size:0.75rem;color:#6ee7b7;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.14);">
            WRITE ON PARCEL LABEL: ${esc(r.pledge_receipt_no)} · ${esc(r.request_code)} · ATTN: DR. PRAVEEN SHENOY (HOD)
          </div>
        </div>

        <p style="margin:0 0 14px;font-size:0.78rem;color:var(--ink-muted);">${esc(r.non_monetary_note)}</p>

        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-secondary" id="btn-close-pledge-receipt">Done</button>
        </div>
      `,
      onMount(root) {
        root.querySelector("#btn-close-pledge-receipt").addEventListener("click", closeModal);
        root.querySelector("#btn-print-pledge-receipt").addEventListener("click", () => openPrintablePledgeReceipt(r));
        root.querySelector("#btn-copy-receipt-no").addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(r.pledge_receipt_no);
            showToast(`Unique Shipment Number ${r.pledge_receipt_no} copied.`, "success");
          } catch (_) {
            window.prompt("Copy Unique Shipment Number:", r.pledge_receipt_no);
          }
        });
        root.querySelector("#btn-copy-hod-label").addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(labelText);
            showToast("Head of Department shipping label copied to clipboard.", "success");
          } catch (_) {
            window.prompt("Copy Head of Department shipping label:", labelText);
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Live Shipment Lifecycle Update Modal (Donor or HOD)
  // ---------------------------------------------------------------------------
  function openUpdateShipmentStageModal(contrib, reqContext, onSuccess) {
    const reqCode = (reqContext && reqContext.request_code) || contrib.request_code || "";
    const compName = (reqContext && reqContext.component_name) || contrib.component_name || "Equipment";
    const curStage = contrib.shipment_stage || "pledged";
    openModal({
      title: `Update Live Shipment Status — ${reqCode}`,
      bodyHtml: `
        <div class="callout callout-info" style="font-size:0.84rem;margin-bottom:14px;">
          <strong>${esc(compName)}</strong><br/>
          <span style="color:var(--ink-muted);">Donor: ${esc(contrib.alumni_name)} · Current Stage: <strong>${esc(curStage.replace("_", " ").toUpperCase())}</strong></span>
        </div>
        <form id="shipment-stage-form" class="form-grid">
          <div class="form-field full">
            <label>Live Shipment Stage *</label>
            <select class="select" name="shipment_stage" required>
              <option value="pledged" ${curStage === "pledged" ? "selected" : ""}>1. Pledge Confirmed (Purchase Bill Attached)</option>
              <option value="procured" ${curStage === "procured" ? "selected" : ""}>2. Ordered / Vendor Dispatched</option>
              <option value="in_transit" ${curStage === "in_transit" ? "selected" : ""}>3. In Transit to SIT Valachil, Mangaluru</option>
              <option value="arrived_sit" ${curStage === "arrived_sit" ? "selected" : ""}>4. Arrived at SIT Department Desk (Awaiting HOD Induction)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Courier AWB / Vendor Invoice Ref</label>
            <input class="input mono" name="courier_tracking" value="${esc(contrib.courier_tracking || "")}" placeholder="e.g., BlueDart AWB #..." />
          </div>
          <div class="form-field">
            <label>Expected Delivery Date</label>
            <input class="input" type="date" name="expected_delivery_date" value="${esc(contrib.expected_delivery_date || defaultDueDate(5))}" />
          </div>
          <div class="form-field full">
            <label>Live Tracking / Status Note</label>
            <textarea class="textarea" name="shipment_note" placeholder="e.g., Dispatched from Bengaluru vendor warehouse; expected at Valachil campus by Thursday.">${esc(contrib.shipment_note || "")}</textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-ship-stage">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Shipment Stage</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-ship-stage").addEventListener("click", closeModal);
        root.querySelector("#shipment-stage-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.updateShipmentStage(contrib.id, {
              shipment_stage: fd.get("shipment_stage"),
              courier_tracking: fd.get("courier_tracking"),
              expected_delivery_date: fd.get("expected_delivery_date"),
              shipment_note: fd.get("shipment_note"),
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
  // HOD Receipt Authentication, Direct Inventory Induction & Badge of Honour Modal
  // ---------------------------------------------------------------------------
  function openConfirmComponentReceiptModal(contrib, reqContext, onSuccess) {
    const slug = (reqContext && reqContext.club_slug) || contrib.club_slug || "saosc";
    const clubLabel = (reqContext && reqContext.club_short_name) || contrib.club_short_name || slug.toUpperCase();
    const clubLoc = (reqContext && reqContext.club_location) || contrib.club_location || "SIT Aeronautical Laboratory";
    const compName = (reqContext && reqContext.component_name) || contrib.component_name || "Contributed Component";
    const reqCode = (reqContext && reqContext.request_code) || contrib.request_code || "";
    const unit = (reqContext && reqContext.unit) || contrib.unit || "units";
    const coList = Array.isArray(contrib.co_contributors) ? contrib.co_contributors : [];
    const isJoint = Boolean(contrib.is_joint_collab || coList.length > 0 || contrib.pledge_type === "joint_share");
    const isVoluntary = Boolean((reqContext && reqContext.is_alumni_initiated) || contrib.is_alumni_initiated);
    const isHodAssign = Boolean((reqContext && reqContext.hod_assign_lab) || contrib.hod_assign_lab);
    const totalCollabAlumni = 1 + coList.length;

    openModal({
      title: `HOD Receipt Authentication & Badge of Honour — ${reqCode}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <strong>${esc(compName)}</strong> (${isJoint ? `Single-Source Joint Alumni Collaboration · ${totalCollabAlumni} Alumni · ×${contrib.quantity_pledged} ${esc(unit)}` : `×${contrib.quantity_pledged} ${esc(unit)}`})<br/>
              <span style="font-size:0.82rem;">Authorized Receiver: <strong>Dr. Praveen Shenoy (HOD Only)</strong> · Internal Allocation: <strong>${esc(isHodAssign ? "Select Laboratory Below" : clubLabel)}</strong> · ${isJoint ? "Lead Alumnus (Single-Source Shipper)" : "Donor"}: <strong>${esc(contrib.alumni_name)}</strong>${contrib.alumni_reg_no ? ` (<span class="mono">${esc(contrib.alumni_reg_no)}</span>)` : ""}${contrib.is_anonymous ? ` · <em>Publicly Anonymous</em>` : ""}</span>
            </div>
            <span class="asset-tag-pill">${esc(contrib.pledge_receipt_no || reqCode)}</span>
          </div>
          ${
            coList.length
              ? `<div style="margin-top:6px;font-size:0.8rem;color:var(--ink);">
                   <strong>Collaborating Co-Contributors (${coList.length}):</strong>
                   ${coList
                     .map(
                       (co) =>
                         `${esc(co.name)}${co.alumni_reg_no ? ` (<span class="mono">${esc(co.alumni_reg_no)}</span>)` : ""}${co.is_anonymous ? " [Anonymous publicly]" : ""}`
                     )
                     .join(" · ")}
                 </div>`
              : ""
          }
          <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>
              Organization: ${esc(contrib.alumni_org)} · Dispatch: ${esc(contrib.dispatch_method)}${contrib.courier_tracking ? ` · Ref: <span class="mono">${esc(contrib.courier_tracking)}</span>` : ""}
              ${isVoluntary ? ` · <strong style="color:var(--accent-dark);">Voluntary Alumni Shipment</strong>` : ""}
            </span>
            ${
              contrib.bill_file_url
                ? `<a class="btn btn-secondary btn-xs" href="${esc(contrib.bill_file_url)}" target="_blank" rel="noopener noreferrer">View Attached Bill${contrib.bill_filename ? ` (${esc(contrib.bill_filename)})` : ""}</a>`
                : ""
            }
          </div>
        </div>

        <form id="hod-receipt-auth-form" class="form-grid">
          <div class="form-field full">
            <div class="shipping-inline-box">
              <div class="mono" style="font-size:0.68rem;color:#fde68a;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;margin-bottom:4px;">
                Head of Department Authentication Required — Dr. Praveen Shenoy
              </div>
              <p style="margin:0 0 10px;font-size:0.8rem;color:rgba(226,232,240,0.88);line-height:1.5;">
                Enter your HOD password to authenticate receipt against the attached component bill, induct the equipment directly into the assigned laboratory's <strong>Serialized Inventory</strong>, and issue an official <strong>Badge of Honour</strong> with your personalized note on the Alumni Leaderboard${coList.length ? " (crediting the Lead Alumnus and all Co-Contributors)" : ""}.
              </p>
              <input class="input" type="password" name="hod_password" required autocomplete="current-password" placeholder="Enter HOD Authentication Password" style="background:#ffffff;color:#0f172a;" />
            </div>
          </div>

          <div class="form-field full">
            <label>Internal Laboratory Allocation by HOD (After Physical Receipt) *</label>
            <select class="select" name="target_club_slug" id="hod-rec-club-select" required>
              <option value="saosc" ${slug === "saosc" ? "selected" : ""}>SAOSC — Open-Source Drones &amp; RC Planes (Lab 104)</option>
              <option value="lakshya" ${slug === "lakshya" ? "selected" : ""}>Srinivas Lakshya Innovation Centre — Rockets &amp; CubeSats (Lab 202)</option>
              <option value="parallax" ${slug === "parallax" ? "selected" : ""}>Aero Parallax — AR / VR &amp; Digital Twins (Lab 305)</option>
            </select>
          </div>

          <div class="form-field">
            <label>Official Badge of Honour to Award *</label>
            <select class="select" name="badge_title" required>
              <option value="Joint Collaboration Patron" ${isJoint ? "selected" : ""}>Joint Collaboration Patron</option>
              <option value="Equipment Benefactor" ${!isJoint ? "selected" : ""}>Equipment Benefactor</option>
              <option value="Laboratory Pioneer">Laboratory Pioneer</option>
              <option value="Distinguished Hardware Patron">Distinguished Hardware Patron</option>
            </select>
          </div>
          <div class="form-field">
            <label>Inventory Asset Tag / QR ID (Auto-generated if blank)</label>
            <input class="input mono" name="asset_tag" placeholder="Auto-assign e.g. ${esc(slug === "saosc" ? "SAOSC" : slug === "lakshya" ? "LAK" : "PAR")}-ALM-001" />
          </div>
          <div class="form-field">
            <label>Laboratory Shelf / Bin Location *</label>
            <input class="input" name="bin_location" required value="${esc(clubLoc)} — Alumni Contributed Stock" />
          </div>
          <div class="form-field">
            <label>Serial Numbers (Optional, comma-separated)</label>
            <input class="input mono" name="serial_numbers" placeholder="Auto-generated if blank" />
          </div>
          <div class="form-field full">
            <label>Personalized HOD Note (Displayed on Leaderboard &amp; Badge of Honour) *</label>
            <textarea class="textarea" name="hod_personal_note" required placeholder="Write a personal note of gratitude describing how this equipment elevates SIT Aeronautical students' lab work...">${esc(
              `${contrib.is_anonymous ? "Dear Alumnus," : `${contrib.alumni_name}${coList.length ? " and collaborating alumni," : ","}`} thank you for equipping ${clubLabel} with ${compName}. Your contribution directly strengthens hands-on aeronautical engineering education at Srinivas Institute of Technology.`
            )}</textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-hod-rec">Cancel</button>
            <button type="submit" class="btn btn-success">Authenticate Receipt, Induct &amp; Issue Badge</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-hod-rec").addEventListener("click", closeModal);
        const clubSel = root.querySelector("#hod-rec-club-select");
        const tagInp = root.querySelector('input[name="asset_tag"]');
        const binInp = root.querySelector('input[name="bin_location"]');
        if (clubSel) {
          const metaMap = {
            saosc: { prefix: "SAOSC", loc: "Aero Innovation Hangar — Lab 104 — Alumni Contributed Stock" },
            lakshya: { prefix: "LAK", loc: "Propulsion & Aero Innovation Wing — Lab 202 — Alumni Contributed Stock" },
            parallax: { prefix: "PAR", loc: "Aero Digital & XR Studio — Lab 305 — Alumni Contributed Stock" },
          };
          clubSel.addEventListener("change", () => {
            const m = metaMap[clubSel.value];
            if (m && tagInp) tagInp.placeholder = `Auto-assign e.g. ${m.prefix}-ALM-001`;
            if (m && binInp) binInp.value = m.loc;
          });
        }
        root.querySelector("#hod-receipt-auth-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.confirmComponentReceipt(contrib.id, {
              hod_password: fd.get("hod_password"),
              target_club_slug: fd.get("target_club_slug"),
              badge_title: fd.get("badge_title"),
              hod_personal_note: fd.get("hod_personal_note"),
              asset_tag: fd.get("asset_tag"),
              bin_location: fd.get("bin_location"),
              serial_numbers: fd.get("serial_numbers"),
              induct_entire_consortium: false,
              recognition_message: fd.get("hod_personal_note"),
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
  // Official Badge of Honour & Personalized HOD Note Modal (Printable)
  // ---------------------------------------------------------------------------
  function openBadgeOfHonourModal(badgeRec, donor) {
    const recipient = (donor && donor.name) || badgeRec.alumni_name || "SIT Alumnus";
    const batch = (donor && donor.batch_year) || badgeRec.alumni_batch;
    const org = (donor && donor.organization) || badgeRec.alumni_org || "Verified SIT Aeronautical Alumni Network";
    const isAnon = Boolean((donor && donor.is_anonymous) || badgeRec.is_anonymous);
    const title = badgeRec.badge_title || "Equipment Benefactor";
    const code = badgeRec.badge_code || badgeRec.hod_receipt_code || "AVT-HON-2026";
    const note = badgeRec.hod_personal_note || badgeRec.recognition_message || "";

    openModal({
      title: `Official Badge of Honour — ${title}`,
      bodyHtml: `
        <div class="badge-certificate-frame">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;">
            <span class="mono" style="font-size:0.7rem;letter-spacing:0.1em;color:#7dd3fc;text-transform:uppercase;">Avartan · SIT Aeronautical Engineering</span>
            <span class="mono" style="font-size:0.74rem;color:#fde68a;font-weight:700;">${esc(code)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;">
            ${honourBadgeCrestSVG(title, 64)}
            <div>
              <div style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.1em;color:#bae6fd;font-weight:700;">Official Badge of Honour</div>
              <h3 style="margin:2px 0;font-size:1.38rem;color:#ffffff;">${esc(title)}</h3>
              <div style="font-size:0.84rem;color:#e2e8f0;">
                Awarded to <strong>${esc(recipient)}</strong>${batch && !recipient.includes(String(batch)) ? ` (Batch of ${esc(batch)})` : ""}${isAnon ? " · Privacy Protected" : ""}
              </div>
              <div style="font-size:0.76rem;color:#94a3b8;margin-top:2px;">${esc(org)}</div>
            </div>
          </div>

          <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(125,211,252,0.22);border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:0.82rem;color:#e2e8f0;">
            <div><strong>Recognized Laboratory Contribution:</strong> ${esc(badgeRec.component_name || "Laboratory Hardware")} (${esc(badgeRec.club_short_name || "SIT Aero")})</div>
            <div class="mono" style="font-size:0.73rem;color:#7dd3fc;margin-top:4px;">
              ${badgeRec.inducted_asset_tag ? `Inducted Inventory Asset: ${esc(badgeRec.inducted_asset_tag)}` : ""}${badgeRec.hod_receipt_code ? ` · ${esc(badgeRec.hod_receipt_code)}` : ""}${badgeRec.received_at ? ` · Verified ${esc(badgeRec.received_at)}` : ""}
            </div>
          </div>

          ${
            note
              ? `<blockquote style="margin:0 0 16px;padding:12px 16px;border-left:3px solid #fde68a;background:rgba(253,230,138,0.08);border-radius:0 10px 10px 0;font-size:0.87rem;line-height:1.62;color:#f8fafc;font-style:italic;">
                  “${esc(note)}”
                </blockquote>`
              : ""
          }

          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;border-top:1px solid rgba(255,255,255,0.14);padding-top:12px;">
            <div>
              <div style="font-size:0.86rem;font-weight:700;color:#ffffff;">Dr. Praveen Shenoy</div>
              <div style="font-size:0.74rem;color:#94a3b8;">Professor &amp; Head of Department · Department of Aeronautical Engineering<br/>Srinivas Institute of Technology, Mangaluru</div>
            </div>
            <button type="button" class="btn btn-hero btn-xs" onclick="window.print()">Print / Save PDF</button>
          </div>
        </div>
      `,
      onMount() {},
    });
  }

  // ---------------------------------------------------------------------------
  // SITMNG SIDE / IDT Project Submission Modal (Students & HOD)
  // ---------------------------------------------------------------------------
  function openIdtSubmitModal(user, onSuccess) {
    const isHod = user && (user.global_role === "hod" || user.global_role === "faculty");
    openModal({
      title: "Submit Aeronautical IDT / SIDE Project to Avartan Showcase",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="font-size:0.84rem;">
          <strong>Srinivas Innovation Hub (SIDE Framework) &rarr; Avartan Public Visibility:</strong>
          Publish your real-world problem discovery, stakeholder interviews, UN SDG mapping, and working prototype from <a href="https://sitmng.ac.in/idt/" target="_blank" rel="noopener noreferrer" style="color:var(--accent-dark);font-weight:700;">sitmng.ac.in/idt/</a> so alumni mentors and recruiters can review your work.
          ${isHod ? " As Head of Department, your entry publishes immediately." : " Student submissions are verified by the Head of Department (HOD) prior to public listing."}
        </div>
        <form id="idt-submit-form" class="form-grid">
          <div class="form-field full">
            <label>Project / Problem Discovery Title *</label>
            <input class="input" name="title" required placeholder="e.g., Monsoon Arecanut Orchard Thermal Stress Scouting Protocol" />
          </div>
          <div class="form-field">
            <label>SITMNG Discovery Receipt Code (Optional)</label>
            <input class="input mono" name="discovery_code" placeholder="Auto-generated (e.g., SIDE-2026-SIT-AE-007)" />
          </div>
          <div class="form-field">
            <label>SIDE Enrollment ID (Optional)</label>
            <input class="input mono" name="side_enrollment_id" placeholder="e.g., SIDESIT26AE014" />
          </div>
          <div class="form-field">
            <label>Lead Student Name *</label>
            <input class="input" name="student_name" required value="${esc(user ? user.full_name : "")}" />
          </div>
          <div class="form-field">
            <label>SIT USN</label>
            <input class="input mono" name="student_usn" value="${esc(user && user.usn ? user.usn : "")}" placeholder="e.g., 4SN25AE006" />
          </div>
          <div class="form-field">
            <label>Semester &amp; Section *</label>
            <input class="input" name="semester_label" required value="Sem 1 · AE Sec A" />
          </div>
          <div class="form-field">
            <label>SIDE Pathway Stage *</label>
            <select class="select" name="side_stage">
              <option value="Step 1 · Problem Discovery">Step 1 · Problem Discovery (Sem 1)</option>
              <option value="Step 2 · Working Prototype">Step 2 · Working Prototype (Sem 2)</option>
              <option value="Step 3 · IP & Research">Step 3 · IP &amp; Research (Patent / Journal)</option>
              <option value="Step 4 · Venture Track">Step 4 · Venture Track (SIT Yukti / Incubation)</option>
            </select>
          </div>
          <div class="form-field">
            <label>Aligned Avartan Laboratory</label>
            <select class="select" name="linked_club">
              <option value="saosc">SAOSC (Drones &amp; RC)</option>
              <option value="lakshya">Srinivas Lakshya (CubeSats &amp; Rocketry)</option>
              <option value="parallax">Aero Parallax (AR / VR &amp; Digital Twins)</option>
              <option value="department">Department of Aeronautical Engineering</option>
            </select>
          </div>
          <div class="form-field">
            <label>Stakeholders Interviewed *</label>
            <input class="input" type="number" name="stakeholders_interviewed" value="6" min="1" max="50" required />
          </div>
          <div class="form-field">
            <label>Field Observation Site *</label>
            <input class="input" name="field_site" required placeholder="e.g., Valachil &amp; Bantwal, Mangaluru" />
          </div>
          <div class="form-field">
            <label>Team Members</label>
            <input class="input" name="team_members" placeholder="Comma-separated student names" />
          </div>
          <div class="form-field full">
            <label>Mapped UN SDGs (comma-separated)</label>
            <input class="input" name="sdg_tags" value="SDG 9 · Industry & Innovation, SDG 11 · Sustainable Cities" />
          </div>
          <div class="form-field full">
            <label>Observed Real-World Problem Statement (Discover Before You Design) *</label>
            <textarea class="textarea" name="problem_statement" required placeholder="Describe the real field problem observed through stakeholder conversations and site visits..."></textarea>
          </div>
          <div class="form-field full">
            <label>Prototype Progress / Validation Summary</label>
            <textarea class="textarea" name="prototype_summary" placeholder="Summarize your Sem 2 prototype, lab testing, Yukti filing, or planned next step..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-idt-sub">Cancel</button>
            <button type="submit" class="btn btn-primary">${isHod ? "Publish to IDT Showcase" : "Submit for HOD Verification"}</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-idt-sub").addEventListener("click", closeModal);
        root.querySelector("#idt-submit-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.createIdtProject({
              title: fd.get("title"),
              discovery_code: fd.get("discovery_code"),
              side_enrollment_id: fd.get("side_enrollment_id"),
              student_name: fd.get("student_name"),
              student_usn: fd.get("student_usn"),
              semester_label: fd.get("semester_label"),
              side_stage: fd.get("side_stage"),
              linked_club: fd.get("linked_club"),
              stakeholders_interviewed: Number(fd.get("stakeholders_interviewed") || 5),
              field_site: fd.get("field_site"),
              team_members: fd.get("team_members"),
              sdg_tags: fd.get("sdg_tags"),
              problem_statement: fd.get("problem_statement"),
              prototype_summary: fd.get("prototype_summary"),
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
  // Seamless Alumni Mentorship & Validation Feedback Modal on Student IDT Work
  // ---------------------------------------------------------------------------
  function openIdtFeedbackModal(project, user, onSuccess) {
    openModal({
      title: `Alumni Mentorship Feedback — ${project.discovery_code}`,
      bodyHtml: `
        <div class="callout callout-info" style="font-size:0.84rem;margin-bottom:14px;">
          <strong>${esc(project.title)}</strong><br/>
          <span style="color:var(--ink-muted);">Team: ${esc(project.student_name)}${project.student_usn ? ` (${esc(project.student_usn)})` : ""} · ${esc(project.side_stage)} · ${esc(project.field_site)}</span>
        </div>

        <div id="idt-fb-identity-slot" style="margin-bottom:14px;"></div>

        <form id="idt-fb-form" class="form-grid">
          <div class="form-field full">
            <label>Mentorship Focus *</label>
            <select class="select" name="feedback_type">
              <option value="Design Validation">Design Validation</option>
              <option value="Prototype Mentorship">Prototype Mentorship</option>
              <option value="Field Testing Advice">Field Testing Advice</option>
              <option value="IP & Research Guidance">IP &amp; Research Guidance</option>
              <option value="Industry Connection">Industry Connection</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Technical Guidance / Industry Feedback for the Student Team *</label>
            <textarea class="textarea" name="comment" required placeholder="Share domain validation, design trade-offs, test suggestions, or offer a quick review call..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-idt-fb">Cancel</button>
            <button type="submit" class="btn btn-primary" id="btn-submit-idt-fb">Post Alumni Mentorship Note</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#idt-fb-identity-slot"), user, { mode: "alumni" });
        root.querySelector("#cancel-idt-fb").addEventListener("click", closeModal);
        root.querySelector("#idt-fb-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.submitIdtFeedback(project.id, {
              alumni_identifier: resolver.getIdentifier(),
              feedback_type: fd.get("feedback_type"),
              comment: fd.get("comment"),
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
  // Dedicated Alumni Portal (alumni.avartan.in) Modals:
  // Story Dossier, 1-to-1 Mentorship Request/Reply, Update Alumni Story, & Q&A
  // ---------------------------------------------------------------------------
  function openAlumniStoryDossierModal(alumnus, user, onRequestMentorship, onEditProfile) {
    if (!alumnus) return;
    const isSelfOrHod = Boolean(
      user &&
        (user.global_role === "hod" ||
          user.global_role === "faculty" ||
          (user.email || "").toLowerCase() === (alumnus.email || "").toLowerCase())
    );
    const clubs = Array.isArray(alumnus.former_clubs_list) ? alumnus.former_clubs_list : [];
    const topics = Array.isArray(alumnus.mentorship_topics_list) ? alumnus.mentorship_topics_list : [];
    const badges = Array.isArray(alumnus.badges_of_honour) ? alumnus.badges_of_honour : [];

    openModal({
      title: `Alumni Story & Mentorship Profile — ${alumnus.full_name}`,
      wide: true,
      bodyHtml: `
        <div class="alumni-dossier-hero">
          <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
            ${avatarHtml(alumnus.full_name, alumnus.avatar_url)}
            <div style="flex:1;min-width:220px;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="tier-seal ${esc(alumnus.tier_key || "mentor")}">&#9733; ${esc(alumnus.tier || "SIT Aeronautical Alumnus")}</span>
                ${alumnus.batch_year ? `<span class="mono" style="font-size:0.72rem;color:#fde68a;font-weight:700;">SIT Batch of ${esc(alumnus.batch_year)}</span>` : ""}
                ${alumnus.alumni_reg_no ? `<span class="mono" style="font-size:0.7rem;color:#7dd3fc;">${esc(alumnus.alumni_reg_no)}</span>` : ""}
              </div>
              <h3 style="margin:2px 0;font-size:1.34rem;color:#ffffff;">${esc(alumnus.full_name)}</h3>
              <div style="font-size:0.86rem;color:#e2e8f0;font-weight:600;">${esc(alumnus.company_or_title || "SIT Aeronautical Engineering Alumnus")}</div>
              <div style="font-size:0.78rem;color:#bae6fd;margin-top:3px;">
                ${alumnus.alumni_domain ? esc(alumnus.alumni_domain) : "Aeronautical Engineering"}${alumnus.alumni_city ? ` · ${esc(alumnus.alumni_city)}` : ""}${alumnus.higher_studies ? ` · ${esc(alumnus.higher_studies)}` : ""}
              </div>
            </div>
          </div>
          ${
            clubs.length
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.12);">
                   <span style="font-size:0.72rem;color:#94a3b8;font-weight:600;">Former SIT Club Roots:</span>
                   ${clubs.map((c) => `<span class="badge badge-blue" style="background:rgba(56,189,248,0.18);color:#e0f2fe;border-color:rgba(125,211,252,0.35);">${esc(c.label)}</span>`).join("")}
                   ${alumnus.open_to_mentorship ? `<span class="badge badge-green" style="background:rgba(16,185,129,0.2);color:#a7f3d0;">Open for 1-to-1 Student Mentorship</span>` : ""}
                 </div>`
              : ""
          }
        </div>

        ${
          alumnus.alumni_advice
            ? `<div class="hod-personal-note-card" style="margin-bottom:14px;font-size:0.9rem;">
                 <div class="mono" style="font-size:0.66rem;text-transform:uppercase;letter-spacing:0.08em;color:#92400e;font-weight:700;margin-bottom:4px;">Advice to SIT Aeronautical Students</div>
                 “${esc(alumnus.alumni_advice)}”
               </div>`
            : ""
        }

        <div class="card" style="padding:16px;margin-bottom:14px;">
          <div class="mono" style="font-size:0.68rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--accent-dark);font-weight:700;margin-bottom:6px;">
            Journey from SIT Valachil to Industry &amp; Research
          </div>
          <p style="margin:0;font-size:0.86rem;line-height:1.68;color:var(--ink-muted);">
            ${esc(alumnus.alumni_journey || alumnus.bio || "SIT Aeronautical Engineering graduate actively mentoring current student clubs and engineering projects.")}
          </p>
        </div>

        ${
          topics.length
            ? `<div style="margin-bottom:14px;">
                 <div style="font-size:0.76rem;font-weight:700;color:var(--ink);margin-bottom:6px;">How ${esc(alumnus.full_name)} Can Help SIT Students:</div>
                 <div class="chip-row">${topics.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>
               </div>`
            : ""
        }

        <div class="grid-4" style="gap:8px;margin-bottom:14px;">
          <div class="kpi-card" style="padding:10px 12px;"><div class="kpi-label">Components</div><div class="kpi-value" style="font-size:1.15rem;">${alumnus.components_count || 0}</div></div>
          <div class="kpi-card" style="padding:10px 12px;"><div class="kpi-label">Workshops</div><div class="kpi-value" style="font-size:1.15rem;">${alumnus.workshops_count || 0}</div></div>
          <div class="kpi-card" style="padding:10px 12px;"><div class="kpi-label">Jobs / R&amp;D</div><div class="kpi-value" style="font-size:1.15rem;">${(alumnus.jobs_count || 0) + (alumnus.rd_count || 0)}</div></div>
          <div class="kpi-card" style="padding:10px 12px;"><div class="kpi-label">Q&amp;A / Mentored</div><div class="kpi-value" style="font-size:1.15rem;">${(alumnus.qa_answers_count || 0) + (alumnus.mentorships_answered_count || 0)}</div></div>
        </div>

        ${
          badges.length
            ? `<div style="margin-bottom:14px;">
                 <div style="font-size:0.76rem;font-weight:700;color:var(--ink);margin-bottom:6px;">Official Avartan Badges of Honour (${badges.length})</div>
                 <div style="display:flex;gap:8px;flex-wrap:wrap;">
                   ${badges.map((b) => `<span class="badge badge-amber">&#9733; ${esc(b.badge_title)} · ${esc(b.badge_code)}</span>`).join("")}
                 </div>
               </div>`
            : ""
        }

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--border);">
          <div class="toolbar-group">
            ${alumnus.linkedin_url ? `<a class="btn btn-secondary btn-sm" href="${esc(alumnus.linkedin_url)}" target="_blank" rel="noopener noreferrer">LinkedIn Profile &nearr;</a>` : ""}
            ${alumnus.github_url ? `<a class="btn btn-secondary btn-sm" href="${esc(alumnus.github_url)}" target="_blank" rel="noopener noreferrer">GitHub &nearr;</a>` : ""}
            ${isSelfOrHod ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-edit-alumni-story-modal">Edit Story</button>` : ""}
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-close-alumni-story">Close</button>
            ${
              alumnus.open_to_mentorship
                ? `<button type="button" class="btn btn-primary btn-sm" id="btn-req-mentorship-from-story">Request 1-to-1 Guidance (USN)</button>`
                : ""
            }
          </div>
        </div>
      `,
      onMount(root) {
        root.querySelector("#btn-close-alumni-story").addEventListener("click", closeModal);
        const reqBtn = root.querySelector("#btn-req-mentorship-from-story");
        if (reqBtn && onRequestMentorship) {
          reqBtn.addEventListener("click", () => {
            closeModal();
            onRequestMentorship(alumnus);
          });
        }
        const editBtn = root.querySelector("#btn-edit-alumni-story-modal");
        if (editBtn && onEditProfile) {
          editBtn.addEventListener("click", () => {
            closeModal();
            onEditProfile(alumnus);
          });
        }
      },
    });
  }

  function openMentorshipRequestModal(alumnus, user, onSuccess) {
    if (!alumnus) return;
    openModal({
      title: `Request 1-to-1 Student Guidance — ${alumnus.full_name}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;">
          <strong>Mentor: ${esc(alumnus.full_name)}</strong> (${alumnus.batch_year ? `SIT Batch ${esc(alumnus.batch_year)}` : "SIT Alumnus"} · ${esc(alumnus.company_or_title || "")})<br/>
          ${alumnus.mentorship_topics ? `<span style="font-size:0.8rem;color:var(--ink-muted);">Mentorship Areas: ${esc(alumnus.mentorship_topics)}</span><br/>` : ""}
          <span style="font-size:0.79rem;color:var(--ink-muted);">Your request is routed directly to <strong>${esc(alumnus.full_name)}</strong> with academic oversight by the <strong>Head of Department (HOD)</strong>.</span>
        </div>
        <div id="ment-req-identity-slot" style="margin-bottom:14px;"></div>
        <form id="ment-req-form" class="form-grid">
          <div class="form-field">
            <label>Guidance Topic Category *</label>
            <select class="select" name="topic_category" required>
              <option value="Career Guidance">Career Guidance &amp; Core Aero Placements</option>
              <option value="Project / Lab Review">Club Project / Laboratory Review</option>
              <option value="GATE & Higher Studies">GATE Aerospace &amp; Higher Studies (IISc / IIT / MS Abroad)</option>
              <option value="Resume & Mock Interview">Resume Review &amp; Technical Mock Interview</option>
              <option value="IDT / Startup Advice">SITMNG IDT Prototype / Aerospace Startup Advice</option>
            </select>
          </div>
          <div class="form-field">
            <label>Preferred Mode *</label>
            <select class="select" name="preferred_mode" required>
              <option value="Async Message / Email">Written Guidance Reply on Avartan</option>
              <option value="15-Min Online Call">15-Minute Online Mentorship Call</option>
              <option value="Campus Visit / Lab Review">Campus Visit / Lab Review at SIT</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Your Specific Question, Project Context, or Career Goal *</label>
            <textarea class="textarea" name="question_summary" required placeholder="Be specific—mention your semester, club work (SAOSC / Lakshya / Parallax / IDT), and what advice would help you most..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-ment-req">Cancel</button>
            <button type="submit" class="btn btn-primary" id="btn-submit-ment-req">Send 1-to-1 Mentorship Request</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#ment-req-identity-slot"), user, {
          mode: "participant",
          stepLabel: "Step 1 — Map Student Profile (SIT Enrollment No. / USN)",
        });
        root.querySelector("#cancel-ment-req").addEventListener("click", closeModal);
        root.querySelector("#ment-req-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const manual = resolver.getManualParticipant();
          const base = manual ? { ...manual } : { participant_identifier: resolver.getIdentifier() };
          try {
            const res = await global.AvartanAPI.createMentorshipRequest({
              ...base,
              alumni_user_id: alumnus.id,
              topic_category: fd.get("topic_category"),
              preferred_mode: fd.get("preferred_mode"),
              question_summary: fd.get("question_summary"),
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

  function openRespondMentorshipModal(reqItem, onSuccess) {
    openModal({
      title: `Respond to Student Mentorship Request — ${reqItem.student_name}`,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.84rem;">
          <strong>${esc(reqItem.student_name)}</strong> (<span class="mono">${esc(reqItem.student_usn)}</span>)${reqItem.student_club ? ` · ${esc(reqItem.student_club)}` : ""}<br/>
          <span style="color:var(--ink-muted);">Topic: <strong>${esc(reqItem.topic_category)}</strong> · Mode: ${esc(reqItem.preferred_mode)}</span>
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(2,132,199,0.2);color:var(--ink);">${esc(reqItem.question_summary)}</div>
        </div>
        <form id="ment-resp-form" class="form-grid">
          <div class="form-field full">
            <label>Response Status *</label>
            <select class="select" name="status" required>
              <option value="answered">Answered — Send Written Guidance Now</option>
              <option value="accepted">Accepted — Schedule Follow-up Call / Review</option>
              <option value="declined">Unable to Take Right Now</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Your Mentorship Guidance / Reply *</label>
            <textarea class="textarea" name="alumni_reply" required placeholder="Share actionable technical guidance, resource pointers, or a proposed 15-minute call slot...">${esc(reqItem.alumni_reply || "")}</textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-ment-resp">Cancel</button>
            <button type="submit" class="btn btn-primary">Send Reply to Student</button>
          </div>
        </form>
      `,
      onMount(root) {
        root.querySelector("#cancel-ment-resp").addEventListener("click", closeModal);
        root.querySelector("#ment-resp-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.respondMentorshipRequest(reqItem.id, {
              status: fd.get("status"),
              alumni_reply: fd.get("alumni_reply"),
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

  function openEditAlumniProfileModal(alumnus, user, onSuccess) {
    const a = alumnus || {};
    const formerSet = new Set(Array.isArray(a.former_club_slugs) ? a.former_club_slugs : []);
    openModal({
      title: "Publish / Enrich Your Inspiring Alumni Story on alumni.avartan.in",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.83rem;">
          Share your career journey from SIT Valachil to industry or research, leave a message of advice for current students, and list the domains where you can mentor SIT juniors.
        </div>
        <div id="edit-alm-identity-slot" style="margin-bottom:14px;"></div>
        <form id="edit-alm-profile-form" class="form-grid">
          <div class="form-field">
            <label>Current Role &amp; Organization *</label>
            <input class="input" name="company_or_title" required value="${esc(a.company_or_title || "")}" placeholder="e.g., Propulsion Engineer, Skyroot Aerospace" />
          </div>
          <div class="form-field">
            <label>Primary Aerospace / Engineering Domain *</label>
            <select class="select" name="alumni_domain" required>
              ${[
                "Propulsion & Space Systems",
                "UAV GNC & Flight Controls",
                "Aerodynamics & Defence R&D",
                "Aerospace XR & Digital Twins",
                "Avionics & Higher Studies",
                "Core Aviation & Manufacturing",
              ]
                .map((dom) => `<option value="${esc(dom)}" ${a.alumni_domain === dom ? "selected" : ""}>${esc(dom)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Current City / Country</label>
            <input class="input" name="alumni_city" value="${esc(a.alumni_city || "")}" placeholder="e.g., Bengaluru, India / Munich, Germany" />
          </div>
          <div class="form-field">
            <label>Higher Studies / Academic Qualification</label>
            <input class="input" name="higher_studies" value="${esc(a.higher_studies || "")}" placeholder="e.g., M.Tech Aerospace, IISc Bengaluru" />
          </div>
          <div class="form-field">
            <label>LinkedIn Profile URL</label>
            <input class="input" name="linkedin_url" value="${esc(a.linkedin_url || "")}" placeholder="https://linkedin.com/in/..." />
          </div>
          <div class="form-field">
            <label>GitHub / Research Profile URL (Optional)</label>
            <input class="input" name="github_url" value="${esc(a.github_url || "")}" placeholder="https://github.com/..." />
          </div>
          <div class="form-field full">
            <label>Former SIT Aeronautical Club(s)</label>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <label class="checkbox-card" style="padding:7px 12px;"><input type="checkbox" name="former_club" value="saosc" ${formerSet.has("saosc") ? "checked" : ""} /><span>SAOSC (Drones &amp; RC)</span></label>
              <label class="checkbox-card" style="padding:7px 12px;"><input type="checkbox" name="former_club" value="lakshya" ${formerSet.has("lakshya") ? "checked" : ""} /><span>Srinivas Lakshya</span></label>
              <label class="checkbox-card" style="padding:7px 12px;"><input type="checkbox" name="former_club" value="parallax" ${formerSet.has("parallax") ? "checked" : ""} /><span>Aero Parallax</span></label>
            </div>
          </div>
          <div class="form-field full">
            <label>Your Career Journey from SIT Mangaluru to Industry / Research *</label>
            <textarea class="textarea" name="alumni_journey" required placeholder="Tell SIT juniors how your coursework, lab projects, competitions, or persistence shaped your path after graduation...">${esc(a.alumni_journey || "")}</textarea>
          </div>
          <div class="form-field full">
            <label>One Key Piece of Advice for Current SIT Aeronautical Students *</label>
            <textarea class="textarea" name="alumni_advice" required placeholder="A concise, inspiring message displayed on your Alumni Directory card...">${esc(a.alumni_advice || "")}</textarea>
          </div>
          <div class="form-field full">
            <label>Mentorship Topics You Can Help Students With (comma-separated)</label>
            <input class="input" name="mentorship_topics" value="${esc(a.mentorship_topics || "")}" placeholder="e.g., GATE Aerospace, ArduPilot Flight Testing, Core Placements, MS in Germany" />
          </div>
          <div class="form-field full">
            <label class="checkbox-card" style="background:#ecfdf5;border-color:rgba(16,185,129,0.32);">
              <input type="checkbox" name="open_to_mentorship" ${a.open_to_mentorship !== false ? "checked" : ""} />
              <span><strong>Open to 1-to-1 Student Mentorship Requests:</strong> Allow verified SIT Aeronautical students (via USN) to send structured guidance requests to me on alumni.avartan.in.</span>
            </label>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-edit-alm">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Alumni Directory Story</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(
          root.querySelector("#edit-alm-identity-slot"),
          alumnus && alumnus.email ? { ...alumnus, global_role: "alumni" } : user && user.global_role === "alumni" ? user : null,
          { mode: "alumni", stepLabel: "Map Your Alumni Profile (Avartan Alumni Code, SIT USN, or Email)" }
        );
        root.querySelector("#cancel-edit-alm").addEventListener("click", closeModal);
        root.querySelector("#edit-alm-profile-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const clubs = Array.from(root.querySelectorAll('input[name="former_club"]:checked')).map((el) => el.value);
          try {
            const res = await global.AvartanAPI.updateAlumniDirectoryProfile({
              alumni_identifier: resolver.getIdentifier(),
              company_or_title: fd.get("company_or_title"),
              alumni_domain: fd.get("alumni_domain"),
              alumni_city: fd.get("alumni_city"),
              higher_studies: fd.get("higher_studies"),
              linkedin_url: fd.get("linkedin_url"),
              github_url: fd.get("github_url"),
              alumni_former_clubs: clubs,
              alumni_journey: fd.get("alumni_journey"),
              alumni_advice: fd.get("alumni_advice"),
              mentorship_topics: fd.get("mentorship_topics"),
              open_to_mentorship: fd.get("open_to_mentorship") === "on",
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

  function openAskQaQuestionModal(user, onSuccess) {
    const isHod = user && (user.global_role === "hod" || user.global_role === "faculty");
    openModal({
      title: "Ask SIT Aeronautical Alumni — HOD-Moderated Q&A Board",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.83rem;">
          <strong>Ask Once, Inspire Every Batch:</strong> Post your technical, career, higher-studies, or IDT question using your SIT Enrollment Number (USN).
          ${isHod ? " As Head of Department, your prompt publishes immediately." : " Questions are briefly moderated by the Head of Department (HOD) before appearing to SIT alumni."}
        </div>
        <div id="qa-ask-identity-slot" style="margin-bottom:14px;"></div>
        <form id="qa-ask-form" class="form-grid">
          <div class="form-field full">
            <label>Topic Category *</label>
            <select class="select" name="category" required>
              <option value="Core Aero Careers">Core Aero Careers &amp; Placements</option>
              <option value="UAV & Drones (SAOSC)">UAV &amp; Drones (SAOSC)</option>
              <option value="Rockets & CubeSats (Lakshya)">Rockets &amp; CubeSats (Srinivas Lakshya)</option>
              <option value="AR/VR & Digital Twins (Parallax)">AR/VR &amp; Digital Twins (Aero Parallax)</option>
              <option value="GATE & Higher Studies">GATE Aerospace &amp; Higher Studies (IISc / IIT / MS Abroad)</option>
              <option value="Projects & IDT Advice">Projects &amp; SITMNG IDT Advice</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Question Title *</label>
            <input class="input" name="title" required placeholder="e.g., How should 5th-sem Aero students build a strong CFD & propulsion portfolio?" />
          </div>
          <div class="form-field full">
            <label>Detailed Context &amp; What You Have Tried *</label>
            <textarea class="textarea" name="body" required placeholder="Share your semester, coursework/club context, and specific questions so alumni can give actionable advice..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-qa-ask">Cancel</button>
            <button type="submit" class="btn btn-primary">${isHod ? "Publish to Q&A Board" : "Submit for HOD Moderation"}</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#qa-ask-identity-slot"), user, {
          mode: "participant",
          stepLabel: "Step 1 — Map Student Profile (SIT Enrollment No. / USN)",
        });
        root.querySelector("#cancel-qa-ask").addEventListener("click", closeModal);
        root.querySelector("#qa-ask-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const manual = resolver.getManualParticipant();
          const base = manual ? { ...manual } : { participant_identifier: resolver.getIdentifier() };
          try {
            const res = await global.AvartanAPI.createQaQuestion({
              ...base,
              category: fd.get("category"),
              title: fd.get("title"),
              body: fd.get("body"),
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

  function openAnswerQaModal(question, user, onSuccess) {
    const isHod = user && (user.global_role === "hod" || user.global_role === "faculty");
    openModal({
      title: `Post Alumni Advice — ${question.question_code}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.84rem;">
          <span class="asset-tag-pill" style="margin-right:6px;">${esc(question.question_code)}</span>
          <span class="badge badge-slate">${esc(question.category)}</span>
          <strong style="display:block;margin-top:6px;">${esc(question.title)}</strong>
          <div style="color:var(--ink-muted);margin-top:4px;">${esc(question.body)}</div>
          <div style="font-size:0.75rem;color:var(--ink-subtle);margin-top:6px;">Asked by ${esc(question.student_name)} (${esc(question.student_usn)})</div>
        </div>
        ${isHod ? "" : `<div id="qa-ans-identity-slot" style="margin-bottom:14px;"></div>`}
        <form id="qa-ans-form" class="form-grid">
          <div class="form-field full">
            <label>Your Advice / Technical Guidance for SIT Aeronautical Students *</label>
            <textarea class="textarea" name="answer_body" required placeholder="Share practical steps, pitfalls to avoid, lab/project pointers, or industry expectations..."></textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-qa-ans">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish Verified Advice</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = isHod
          ? null
          : mountIdentityResolver(root.querySelector("#qa-ans-identity-slot"), user, {
              mode: "alumni",
              stepLabel: "Map Your Alumni Profile (Avartan Alumni Code, SIT USN, or Email)",
            });
        root.querySelector("#cancel-qa-ans").addEventListener("click", closeModal);
        root.querySelector("#qa-ans-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (resolver && !(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const payload = { answer_body: fd.get("answer_body") };
            if (resolver) payload.alumni_identifier = resolver.getIdentifier();
            const res = await global.AvartanAPI.createQaAnswer(question.id, payload);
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
  // R3: Alumni Design Challenges & Aerospace Playbooks Modals
  // ---------------------------------------------------------------------------
  function openPostChallengeModal(clubs, user, onSuccess) {
    if (typeof user === "function") {
      onSuccess = user;
      user = null;
    }
    const clubOptions = (clubs && clubs.length ? clubs : [
      { slug: "saosc", short_name: "SAOSC", name: "SAOSC — Drones & RC Planes" },
      { slug: "lakshya", short_name: "Srinivas Lakshya", name: "Srinivas Lakshya — Rockets & CubeSats" },
      { slug: "parallax", short_name: "Aero Parallax", name: "Aero Parallax — AR/VR Studio" },
    ]);
    openModal({
      title: "Post Alumni Design Challenge (Non-Monetary Skill Brief)",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.83rem;">
          <strong>Verified Portfolio Endorsements:</strong> Challenge SIT Aeronautical students with a real-world engineering problem. Top solutions receive your technical feedback and an official <strong>Standout Endorsement</strong> logged to their verified student portfolio.
        </div>
        <div id="post-chl-identity-slot" style="margin-bottom:14px;"></div>
        <form id="post-challenge-form" class="form-grid">
          <div class="form-field">
            <label>Target Laboratory / Scope *</label>
            <select class="select" name="club_slug" required>
              <option value="all">Department-Wide (All Aeronautical Labs)</option>
              ${clubOptions.map((c) => `<option value="${esc(c.slug)}">${esc(c.short_name || c.name)}</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Skill Track *</label>
            <input class="input" name="skill_track" required placeholder="e.g., GNC &amp; Flight Log Analysis, Propulsion DAQ, CAD &amp; FEA" />
          </div>
          <div class="form-field full">
            <label>Challenge Title *</label>
            <input class="input" name="title" required placeholder="e.g., Fixed-Wing PID Auto-Tune Benchmarking on ArduPlane Logs" />
          </div>
          <div class="form-field full">
            <label>Problem Brief &amp; Engineering Context *</label>
            <textarea class="textarea" name="problem_brief" required placeholder="Describe the technical scenario, constraints, baseline data, and what students need to solve..."></textarea>
          </div>
          <div class="form-field full">
            <label>Evaluation Criteria *</label>
            <textarea class="textarea" name="evaluation_criteria" required placeholder="List objective engineering metrics, validation plots, or rubric items..."></textarea>
          </div>
          <div class="form-field">
            <label>Deliverable Format *</label>
            <input class="input" name="deliverable_format" required placeholder="e.g., GitHub Repo / PDF Report + Parameter Diff" />
          </div>
          <div class="form-field">
            <label>Submission Deadline *</label>
            <input class="input" type="date" name="deadline" value="${defaultDueDate(30)}" required />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-post-chl">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish Design Challenge</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#post-chl-identity-slot"), user, {
          mode: "alumni",
          stepLabel: "Step 1 — Map Alumni Profile (AVT-ALM-YYYY-XXX, USN, or Email)",
        });
        root.querySelector("#cancel-post-chl").addEventListener("click", closeModal);
        root.querySelector("#post-challenge-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.createDesignChallenge({
              alumni_identifier: resolver.getIdentifier(),
              club_slug: fd.get("club_slug"),
              skill_track: fd.get("skill_track"),
              title: fd.get("title"),
              problem_brief: fd.get("problem_brief"),
              evaluation_criteria: fd.get("evaluation_criteria"),
              deliverable_format: fd.get("deliverable_format"),
              deadline: fd.get("deadline"),
            });
            showToast(res.message || "Design challenge published.", "success");
            closeModal();
            if (onSuccess) onSuccess(res);
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  function openSubmitChallengeModal(challenge, user, onSuccess) {
    if (typeof user === "function") {
      onSuccess = user;
      user = null;
    }
    if (!challenge) return;
    openModal({
      title: `Submit Solution — ${challenge.challenge_code || "Design Challenge"}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.83rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <strong>${esc(challenge.title)}</strong>
            <span class="asset-tag-pill">${esc(challenge.challenge_code)}</span>
          </div>
          <div style="color:var(--ink-muted);">Expected Deliverable: <strong>${esc(challenge.deliverable_format)}</strong> · Deadline: <span class="mono">${esc(challenge.deadline)}</span></div>
        </div>
        <div id="submit-chl-identity-slot" style="margin-bottom:14px;"></div>
        <form id="submit-challenge-form" class="form-grid">
          <div class="form-field full">
            <label>Solution Summary &amp; Engineering Approach (min 10 characters) *</label>
            <textarea class="textarea" name="solution_summary" minlength="10" required placeholder="Summarize your methodology, key results, validation plots, or test observations..."></textarea>
          </div>
          <div class="form-field full">
            <label>Artifact / Repository / Report URL (Optional)</label>
            <input class="input" type="text" name="artifact_url" placeholder="https://github.com/... or github.com/... link" />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-sub-chl">Cancel</button>
            <button type="submit" class="btn btn-primary">Submit Solution</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#submit-chl-identity-slot"), user, {
          mode: "participant",
          stepLabel: "Step 1 — Map Student Profile (SIT USN, Alumni Code, or Email)",
        });
        root.querySelector("#cancel-sub-chl").addEventListener("click", closeModal);
        root.querySelector("#submit-challenge-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          const manual = resolver.getManualParticipant();
          const payload = manual
            ? {
                student_name: manual.student_name,
                usn: manual.usn,
                email: manual.email,
                solution_summary: fd.get("solution_summary"),
                artifact_url: fd.get("artifact_url") || "",
              }
            : {
                participant_identifier: resolver.getIdentifier(),
                solution_summary: fd.get("solution_summary"),
                artifact_url: fd.get("artifact_url") || "",
              };
          try {
            const res = await global.AvartanAPI.submitChallengeSolution(challenge.id, payload);
            showToast(res.message || "Solution submitted successfully.", "success");
            closeModal();
            if (onSuccess) onSuccess(res);
          } catch (err) {
            // Keep modal open cleanly (including 409 duplicate USN error) so user sees full feedback
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  function openReviewSubmissionModal(submission, challenge, user, onSuccess) {
    if (typeof user === "function") {
      onSuccess = user;
      user = null;
    }
    if (!submission || !challenge) return;
    const isHod = Boolean(user && user.global_role === "hod");
    openModal({
      title: `Review Challenge Submission — ${challenge.challenge_code || ""}`,
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.83rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong>${esc(submission.student_name)}</strong>
            <span class="asset-tag-pill">${esc(submission.student_usn)}</span>
          </div>
          <p style="margin:0 0 6px;color:var(--ink);line-height:1.5;">${esc(submission.solution_summary)}</p>
          ${
            submission.artifact_url
              ? `<a href="${esc(submission.artifact_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent-dark);font-weight:700;">Open Submitted Artifact &rarr;</a>`
              : `<span style="color:var(--ink-subtle);">No external artifact URL attached.</span>`
          }
        </div>
        ${isHod ? "" : `<div id="review-chl-identity-slot" style="margin-bottom:14px;"></div>`}
        <form id="review-submission-form" class="form-grid">
          <div class="form-field full">
            <label>Review Decision &amp; Portfolio Endorsement *</label>
            <select class="select" name="endorsement_status" required>
              <option value="reviewed" ${submission.endorsement_status === "reviewed" ? "selected" : ""}>Reviewed — Record Technical Feedback</option>
              <option value="endorsed_standout" ${submission.endorsement_status === "endorsed_standout" ? "selected" : ""}>Standout Solution — Endorse &amp; Log to Student Portfolio</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Alumni Technical Feedback *</label>
            <textarea class="textarea" name="alumni_feedback" required placeholder="Provide specific engineering feedback on methodology, plots, or next steps...">${esc(submission.alumni_feedback || "")}</textarea>
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-rev-chl">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Review &amp; Endorsement</button>
          </div>
        </form>
      `,
      onMount(root) {
        const slot = root.querySelector("#review-chl-identity-slot");
        const resolver = slot
          ? mountIdentityResolver(slot, user, {
              mode: "alumni",
              stepLabel: "Verify Reviewer Identity (Challenge Author AVT-ALM- Code or HOD)",
            })
          : null;
        root.querySelector("#cancel-rev-chl").addEventListener("click", closeModal);
        root.querySelector("#review-submission-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (resolver && !(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const payload = {
              endorsement_status: fd.get("endorsement_status"),
              alumni_feedback: fd.get("alumni_feedback"),
            };
            if (resolver) payload.alumni_identifier = resolver.getIdentifier();
            const res = await global.AvartanAPI.reviewChallengeSubmission(submission.id, payload);
            showToast(res.message || "Submission reviewed.", "success");
            closeModal();
            if (onSuccess) onSuccess(res);
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  function openPublishPlaybookModal(clubs, user, onSuccess) {
    if (typeof user === "function") {
      onSuccess = user;
      user = null;
    }
    const clubOptions = (clubs && clubs.length ? clubs : [
      { slug: "saosc", short_name: "SAOSC", name: "SAOSC — Drones & RC Planes" },
      { slug: "lakshya", short_name: "Srinivas Lakshya", name: "Srinivas Lakshya — Rockets & CubeSats" },
      { slug: "parallax", short_name: "Aero Parallax", name: "Aero Parallax — AR/VR Studio" },
    ]);
    openModal({
      title: "Publish Aerospace Playbook / Technical Checklist",
      wide: true,
      bodyHtml: `
        <div class="callout callout-info" style="margin-bottom:14px;font-size:0.83rem;">
          <strong>Field-Tested Engineering Knowledge:</strong> Share repeatable lab checklists, test protocols, simulation workflows, or career prep guides for SIT Aeronautical cohorts (zero monetary fields).
        </div>
        <div id="publish-plb-identity-slot" style="margin-bottom:14px;"></div>
        <form id="publish-playbook-form" class="form-grid">
          <div class="form-field">
            <label>Target Laboratory *</label>
            <select class="select" name="club_slug" required>
              <option value="all">Department-Wide (All Aeronautical Labs)</option>
              ${clubOptions.map((c) => `<option value="${esc(c.slug)}">${esc(c.short_name || c.name)}</option>`).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>Playbook Category *</label>
            <select class="select" name="category" required>
              <option value="Flight Test & Avionics">Flight Test &amp; Avionics</option>
              <option value="Propulsion & Static Fire">Propulsion &amp; Static Fire</option>
              <option value="CAD, FEA & CFD">CAD, FEA &amp; CFD</option>
              <option value="XR & Simulation">XR &amp; Simulation</option>
              <option value="Careers & GATE/MS">Careers &amp; GATE/MS</option>
            </select>
          </div>
          <div class="form-field full">
            <label>Playbook Title *</label>
            <input class="input" name="title" required placeholder="e.g., Pre-Flight ArduPilot EKF3 &amp; Vibration Isolation Checklist" />
          </div>
          <div class="form-field full">
            <label>Technical Summary &amp; Scope *</label>
            <textarea class="textarea" name="summary" required placeholder="Explain when students should use this checklist and what failures it prevents..."></textarea>
          </div>
          <div class="form-field full">
            <label>Key Takeaways / Step-by-Step Checklist *</label>
            <textarea class="textarea" name="key_takeaways" required placeholder="Enter 3–5 concise takeaways (one per line or separated by |)..."></textarea>
          </div>
          <div class="form-field full">
            <label>Reference URL (GitHub, Guide, or Spec Sheet — Optional)</label>
            <input class="input" type="text" name="resource_url" placeholder="https://github.com/... or github.com/..." />
          </div>
          <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="cancel-pub-plb">Cancel</button>
            <button type="submit" class="btn btn-primary">Publish Playbook</button>
          </div>
        </form>
      `,
      onMount(root) {
        const resolver = mountIdentityResolver(root.querySelector("#publish-plb-identity-slot"), user, {
          mode: "alumni",
          stepLabel: "Step 1 — Map Alumni Profile (AVT-ALM-YYYY-XXX, USN, or Email)",
        });
        root.querySelector("#cancel-pub-plb").addEventListener("click", closeModal);
        root.querySelector("#publish-playbook-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!(await resolver.ensureResolved())) return;
          const fd = new FormData(e.target);
          try {
            const res = await global.AvartanAPI.createAlumniPlaybook({
              alumni_identifier: resolver.getIdentifier(),
              club_slug: fd.get("club_slug"),
              category: fd.get("category"),
              title: fd.get("title"),
              summary: fd.get("summary"),
              key_takeaways: fd.get("key_takeaways"),
              resource_url: fd.get("resource_url") || "",
            });
            showToast(res.message || "Aerospace playbook published.", "success");
            closeModal();
            if (onSuccess) onSuccess(res);
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      },
    });
  }

  global.AvartanUI = {
    esc,
    accessibleClubAccent,
    showToast,
    openModal,
    closeModal,
    roleBadge,
    statusBadge,
    defaultDueDate,
    avatarHtml,
    socialLinksHtml,
    formatShippingAddressText,
    openPrintableQRSheet,
    openAssetQRModal,
    openIssueModal,
    openBorrowRequestModal,
    openReturnModal,
    openAddItemModal,
    openAlumniProposalModal,
    openVolunteerNeedModal,
    openWorkshopRSVPModal,
    openAuthModal,
    openAccountModal,
    openPostProgressModal,
    openPostNeedModal,
    openAnnualReportModal,
    openRecruiterDossierModal,
    openAddContributionModal,
    openEditProfileModal,
    openFlyerBrochureModal,
    openAddEventMediaModal,
    openPhotoLightboxModal,
    openUploadPhotoModal,
    openPostJobModal,
    openApplyJobModal,
    openRdCollabModal,
    openOfficialCitationModal,
    openConferHonorModal,
    openComponentRequestModal,
    openComponentPledgeModal,
    openVoluntaryShipmentModal,
    openPledgeReceiptModal,
    openUpdateShipmentStageModal,
    openConfirmComponentReceiptModal,
    openBadgeOfHonourModal,
    honourBadgeCrestSVG,
    openIdtSubmitModal,
    openIdtFeedbackModal,
    openAlumniStoryDossierModal,
    openMentorshipRequestModal,
    openRespondMentorshipModal,
    openEditAlumniProfileModal,
    openAskQaQuestionModal,
    openAnswerQaModal,
    openPostChallengeModal,
    openSubmitChallengeModal,
    openReviewSubmissionModal,
    openPublishPlaybookModal,
  };
})(window);
