/**
 * Avartan Chrome App (PWA) Controller
 * Handles Service Worker registration, Chrome native 1-click install prompt (beforeinstallprompt),
 * standalone window detection, and an institutional Chrome App installation modal.
 */
(function (global) {
  "use strict";

  let deferredPrompt = null;
  let swReady = false;
  let installed = false;

  function isStandalone() {
    if (installed) return true;
    try {
      if (global.matchMedia && global.matchMedia("(display-mode: standalone)").matches) return true;
      if (global.matchMedia && global.matchMedia("(display-mode: window-controls-overlay)").matches) return true;
      if (global.navigator && global.navigator.standalone === true) return true;
    } catch (_) {
      /* ignore */
    }
    return false;
  }

  function notifyChange() {
    try {
      global.dispatchEvent(new CustomEvent("avartan-pwa-change"));
    } catch (_) {
      /* ignore */
    }
  }

  // Register root-scoped Service Worker for Chrome App installability & offline shell
  if ("serviceWorker" in navigator) {
    global.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          swReady = Boolean(reg);
          notifyChange();
        })
        .catch(() => {
          /* non-fatal in restricted environments */
        });
    });
  }

  // Capture Chrome's native "Install Avartan" prompt
  global.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notifyChange();
  });

  global.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    notifyChange();
    if (global.AvartanUI && global.AvartanUI.showToast) {
      global.AvartanUI.showToast("Avartan Chrome App installed successfully.", "success");
    }
  });

  async function triggerNativeInstall() {
    if (!deferredPrompt) return false;
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      notifyChange();
      if (choice && choice.outcome === "accepted") {
        if (global.AvartanUI && global.AvartanUI.showToast) {
          global.AvartanUI.showToast("Installing Avartan Chrome App...", "success");
        }
        return true;
      }
    } catch (_) {
      /* fall back to guide modal */
    }
    notifyChange();
    return false;
  }

  function openInstallModal() {
    const UI = global.AvartanUI;
    if (!UI || !UI.openModal) return;

    const standalone = isStandalone();
    const canOneClick = Boolean(deferredPrompt) && !standalone;

    UI.openModal({
      title: standalone ? "Avartan Chrome App — Active" : "Install Avartan as a Google Chrome App",
      wide: true,
      bodyHtml: `
        <div class="pwa-hero-card">
          <img src="/static/icons/icon-192.png" alt="Avartan Chrome App Icon" width="76" height="76" class="pwa-hero-icon" />
          <div style="flex:1;min-width:220px;">
            <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:#7dd3fc;font-weight:700;margin-bottom:4px;">
              ${standalone ? "Installed Desktop / Chrome App Mode Active" : "Official Google Chrome Installable Web App (PWA)"}
            </div>
            <h3 style="margin:0 0 6px;color:#ffffff;font-size:1.22rem;">Avartan — SIT Aeronautical Engineering</h3>
            <p style="margin:0;font-size:0.84rem;color:rgba(226,232,240,0.88);line-height:1.55;">
              Run Avartan in its own dedicated standalone Chrome App window on macOS, Windows, Chromebook, or Linux — with a Dock / Taskbar icon, instant launch, and right-click shortcuts to Alumni Portal, Lab Gear, SAOSC, Srinivas Lakshya, and Aero Parallax.
            </p>
          </div>
        </div>

        ${
          standalone
            ? `<div class="callout callout-success" style="margin-bottom:14px;">
                <strong>You are already running the installed Avartan Chrome App.</strong>
                Updates published to Render sync automatically every time you open the app.
              </div>`
            : canOneClick
            ? `<div class="callout callout-info" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                <div>
                  <strong>Google Chrome 1-Click Install Ready</strong><br/>
                  <span style="font-size:0.82rem;color:var(--ink-muted);">Click below to install Avartan directly into Chrome Apps &amp; your desktop Dock / Start Menu.</span>
                </div>
                <button type="button" class="btn btn-primary" id="btn-pwa-native-install">Install Avartan Chrome App Now</button>
              </div>`
            : ""
        }

        <div class="grid-2" style="gap:14px;margin-bottom:14px;">
          <div class="card" style="padding:16px;">
            <div class="mono" style="font-size:0.68rem;color:var(--accent-dark);font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:6px;">
              Option 1 · Chrome Address Bar (Fastest)
            </div>
            <ol style="margin:0;padding-left:18px;font-size:0.83rem;color:var(--ink-muted);line-height:1.65;">
              <li>Open <strong>Avartan</strong> in <strong>Google Chrome</strong> (or Microsoft Edge).</li>
              <li>Click the <strong>Install Avartan</strong> icon on the right side of the address bar.</li>
              <li>Click <strong>Install</strong> to launch Avartan in its own standalone Chrome App window.</li>
            </ol>
          </div>
          <div class="card" style="padding:16px;">
            <div class="mono" style="font-size:0.68rem;color:var(--accent-dark);font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:6px;">
              Option 2 · Chrome Menu (macOS / Windows)
            </div>
            <ol style="margin:0;padding-left:18px;font-size:0.83rem;color:var(--ink-muted);line-height:1.65;">
              <li>Click Chrome Menu (<strong>⋮</strong>) at the top-right corner.</li>
              <li>Choose <strong>Cast, save, and share</strong> &rarr; <strong>Install page as app...</strong></li>
              <li>Confirm <strong>Install</strong> (pin to macOS Dock / Windows Taskbar for one-click access).</li>
            </ol>
          </div>
        </div>

        <div class="card" style="padding:14px 16px;background:var(--surface-alt);margin-bottom:14px;">
          <div style="font-size:0.78rem;font-weight:700;color:var(--ink);margin-bottom:8px;">Included Chrome App Quick Shortcuts (Right-Click App Icon)</div>
          <div class="chip-row">
            <span class="chip">Alumni Hardware Portal</span>
            <span class="chip">Lab Gear &amp; Sensor Borrow</span>
            <span class="chip">SAOSC — Drones &amp; RC</span>
            <span class="chip">Srinivas Lakshya</span>
            <span class="chip">Aero Parallax XR</span>
          </div>
          <div class="mono" style="font-size:0.72rem;color:var(--ink-subtle);margin-top:8px;">
            Manifest: /manifest.webmanifest · Service Worker: ${swReady ? "Active (/sw.js)" : "Registered (/sw.js)"} · Auto-updates with Render deployments
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-secondary" id="btn-close-pwa-modal">Close</button>
        </div>
      `,
      onMount(root) {
        const closeBtn = root.querySelector("#btn-close-pwa-modal");
        if (closeBtn) closeBtn.addEventListener("click", UI.closeModal);
        const nativeBtn = root.querySelector("#btn-pwa-native-install");
        if (nativeBtn) {
          nativeBtn.addEventListener("click", async () => {
            const ok = await triggerNativeInstall();
            if (ok) UI.closeModal();
          });
        }
      },
    });
  }

  async function install() {
    if (deferredPrompt && !isStandalone()) {
      await triggerNativeInstall();
      return;
    }
    openInstallModal();
  }

  global.AvartanPWA = {
    isStandalone,
    hasNativePrompt: () => Boolean(deferredPrompt),
    isServiceWorkerReady: () => swReady,
    install,
    openInstallModal,
  };
})(window);
