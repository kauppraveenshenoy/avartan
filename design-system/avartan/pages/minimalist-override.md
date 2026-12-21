# Avartan — Institutional Aerospace Swiss Override

> **Applies globally on top of `../MASTER.md`** per UI/UX Pro Max (`minimalism-and-swiss-style` + Institutional Aerospace Swiss design tokens).

## Visual Direction
- **Canvas:** Architectural Alabaster (`#F8FAFC`) with pure white card surfaces (`#FFFFFF`) and restrained neutral secondary surface (`#F1F5F9`). Zero decorative body radial glow washes or card-level `backdrop-filter` frosted blurs.
- **Ink & Contrast:** Slate-950 `#0F172A` primary text (17.06:1 on canvas), Slate-600 `#475569` secondary text (7.58:1 on white), Subtle `#526071` metadata (>= 5.3:1 on muted surfaces).
- **Borders & Elevation:** Hairline `1px solid #E2E8F0` structure everywhere (`#CBD5E1` for inputs and strong borders); restrained Swiss shadow (`0 1px 3px rgba(15, 23, 42, 0.05)`) on cards. Modals use a crisp orbital shadow (`0 20px 44px rgba(11, 29, 58, 0.18)`).
- **Subdomain Single-Accent Discipline:**
  - `avartan.in` (`hub`): `#1E3A5F` (Orbital Navy; dark `#0B1D3A`)
  - `saosc.avartan.in` (`saosc`): `#0F766E` (Deep Teal; dark `#115E59`)
  - `lakshya.avartan.in` (`lakshya`): `#C2410C` (Aerospace Combustion; dark `#9A3412`)
  - `parallax.avartan.in` (`parallax`): `#4338CA` (Optical Indigo; dark `#3730A3`)
  - `alumni.avartan.in` (`alumni`): `#92400E` (Honour Bronze; dark `#78350F`)
  - **Aerospace Gold:** `#B45309` on light surfaces (`>= 5.02:1`), `#D97706` strictly on dark `#0B1D3A` backgrounds, borders, or icons.
- **Typography:** `Space Grotesk` for display headings (`h1`–`h4`, `.brand-title`, `.kpi-value`), `Inter` (`16px` base / `1.6` line-height) for body and UI copy, `JetBrains Mono` for serial numbers, asset tags, USNs, and `AVT-*` coordinates, and `Noto Sans Devanagari` for the `Avartan · आवर्तन` brand lockup (`EB Garamond` reserved strictly for official HOD-signed Department Citations if needed).
- **Minimalist Account UX:** Single understated account pill in top utility strip; focused `440px` single-column Sign-In dialog with collapsible trial credentials (`<details>`); streamlined Account modal (`My Portfolio`, `Edit Profile`, `Switch Account`, `Sign Out`).
- **Iconography & Motion:** Crisp monochrome SVG icons only (no emoji icons). Subtle 160–220ms transitions, `>= 20s` low-opacity (`< 0.08`) aerospace watermarks with center `.wm-pos-5` hidden, full `prefers-reduced-motion` support, and visible `:focus-visible` keyboard focus rings.
