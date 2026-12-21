# Design System Master File — Avartan Institutional Aerospace Swiss

> **LOGIC:** When building a specific page, first check `design-system/avartan/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Avartan (आवर्तन) — Department of Aeronautical Engineering, SIT Mangaluru
**Updated:** 2026-12-21
**Category:** Institutional Aerospace Engineering Platform & Multi-Subdomain Portal
**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON).
**CSS variables:** `tokens.css` (`:root` + `[data-club]` custom properties).
Token files are master-level only; `--page` overrides do not emit tokens.
**Design Dials:** Variance 1/10 (Centered / Minimal) | Motion 2/10 (Subtle) | Density 3/10 (Architectural Swiss)

---

## Global Rules

### Color Palette (WCAG AA/AAA Verified)

| Role | Hex | CSS Variable | Notes |
|------|-----|--------------|-------|
| Primary | `#1E3A5F` | `--color-primary` | Institutional Navy (11.50:1 on white) |
| On Primary | `#FFFFFF` | `--color-on-primary` | Pure White |
| Secondary / Deep Orbital | `#0B1D3A` | `--color-secondary` | Orbital Navy header/hero/dark bands |
| On Secondary | `#FFFFFF` | `--color-on-secondary` | Pure White |
| Aerospace Gold (AA Text) | `#B45309` | `--color-accent` | 5.02:1 on `#FFFFFF` |
| Aerospace Gold (Bright) | `#D97706` | `--color-accent-bright` | Use strictly on `#0B1D3A` dark backgrounds, borders, or icons (never small text on white) |
| On Accent/CTA | `#FFFFFF` | `--color-on-accent` | Pure White |
| Background (Canvas) | `#F8FAFC` | `--color-background` | Alabaster Swiss canvas across all 5 subdomains |
| Foreground (Ink) | `#0F172A` | `--color-foreground` | Slate-950 (17.06:1 on canvas) |
| Card | `#FFFFFF` | `--color-card` | Crisp white card surfaces |
| Card Foreground | `#0F172A` | `--color-card-foreground` | Slate-950 |
| Muted Surface | `#F1F5F9` | `--color-muted` | Table headers, secondary chips |
| Muted Foreground | `#475569` | `--color-muted-foreground` | 7.58:1 on white |
| Subtle Foreground | `#526071` | `--color-subtle-foreground` | 6.0+:1 on white, >= 5.3:1 on muted |
| Border (Hairline) | `#E2E8F0` | `--color-border` | 1px card & section dividers |
| Border (Strong) | `#CBD5E1` | `--color-border-strong` | Input & interactive borders |
| Success | `#047857` | `--color-success` | 5.48:1 on white |
| Destructive | `#DC2626` | `--color-destructive` | Error states |
| On Destructive | `#FFFFFF` | `--color-on-destructive` | Pure White |
| Ring | `#1E3A5F` | `--color-ring` | Focus outline |

### Subdomain `[data-club]` Accents

| Subdomain | `data-club` | Accent | Dark Hover | Soft Tint | Border Tint |
|-----------|-------------|--------|------------|-----------|-------------|
| `avartan.in` | `hub` | `#1E3A5F` | `#0B1D3A` | `#EFF6FF` | `#BFDBFE` |
| `saosc.avartan.in` | `saosc` | `#0F766E` | `#115E59` | `#F0FDFA` | `#99F6E4` |
| `lakshya.avartan.in` | `lakshya` | `#C2410C` | `#9A3412` | `#FFF7ED` | `#FED7AA` |
| `parallax.avartan.in` | `parallax` | `#4338CA` | `#3730A3` | `#EEF2FF` | `#C7D2FE` |
| `alumni.avartan.in` | `alumni` | `#92400E` | `#78350F` | `#FFFBEB` | `#FDE68A` |

**Color Notes:** Unified `#F8FAFC` Alabaster canvas + `#FFFFFF` 1px bordered cards with Orbital Navy (`#0B1D3A`/`#1E3A5F`) and Aerospace Gold (`#B45309`/`#D97706`) discipline.

### Typography

- **Heading / Display Font:** `Space Grotesk` (with `Noto Sans Devanagari` fallback)
- **Body Font:** `Inter` (`16px` base / `1.6` line-height, with `Noto Sans Devanagari` fallback)
- **Monospace Font:** `JetBrains Mono` (serial tags, USNs, `AVT-*` codes, telemetry)
- **Devanagari Lockup Font:** `Noto Sans Devanagari` (`आवर्तन` brand pill & headings)
- **Mood:** institutional, aerospace, swiss-grid, architectural, technical
- **Google Fonts:** [Inter + JetBrains Mono + Noto Sans Devanagari + Space Grotesk](https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Noto+Sans+Devanagari:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap)

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Noto+Sans+Devanagari:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap');
```

### Spacing Variables

*Density: 3/10 — Architectural Swiss*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `24px` / `1.5rem` | Standard card & grid padding |
| `--space-lg` | `32px` / `2rem` | Section padding |
| `--space-xl` | `48px` / `3rem` | Large gaps |
| `--space-2xl` | `64px` / `4rem` | Section margins |
| `--space-3xl` | `96px` / `6rem` | Hero padding |

### Shadow Depths (Restrained Swiss Elevation)

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-xs` | `0 1px 2px rgba(15, 23, 42, 0.04)` | Secondary buttons, tables |
| `--shadow-sm` | `0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)` | Default card elevation |
| `--shadow-md` | `0 8px 20px rgba(15, 23, 42, 0.08), 0 2px 6px rgba(15, 23, 42, 0.04)` | Card hover, prominent banners |
| `--shadow-lg` | `0 20px 44px rgba(11, 29, 58, 0.18)` | Modals, 3D viewer, simulation studio |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: var(--accent, #1E3A5F);
  color: #FFFFFF;
  padding: 10px 17px;
  border-radius: 10px;
  font-weight: 600;
  transition: all 160ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  background: var(--accent-dark, #0B1D3A);
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: #FFFFFF;
  color: #0F172A;
  border: 1px solid #CBD5E1;
  padding: 10px 17px;
  border-radius: 10px;
  font-weight: 600;
  transition: all 160ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 14px;
  padding: 24px;
  box-shadow: var(--shadow-sm);
  transition: all 220ms ease;
}

.card-hover:hover {
  border-color: #CBD5E1;
  box-shadow: var(--shadow-md);
  transform: translateY(-3px);
}
```

### Inputs

```css
.input {
  padding: 10px 13px;
  border: 1px solid #CBD5E1;
  border-radius: 10px;
  font-size: 0.92rem;
  background: #FFFFFF;
  color: #0F172A;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.input:focus {
  border-color: var(--accent, #1E3A5F);
  outline: none;
  box-shadow: 0 0 0 3px var(--accent-soft, #EFF6FF);
}
```

### Watermarks (Subtle Aerospace Telemetry)

- `.wm-item`: strictly `< 0.08` opacity (`0.045–0.055`), zero `drop-shadow` blur, zero center-column overlay (`.wm-pos-5` hidden).
- Animations: `>= 20s` slow drift/orbit (`.wm-rotor` `32s`, `.wm-spin-cw` `68s`, `.wm-spin-ccw` `80s`), fully disabled under `@media (prefers-reduced-motion: reduce)`.

---

## Anti-Patterns & Pre-Delivery Checklist

- ❌ No radial body aura washes or `backdrop-filter: blur()` on content cards/tables
- ❌ No small `#D97706` text on white surfaces (use `#B45309` on white/light surfaces)
- ❌ No monetary symbols, currency codes, cost estimates, or invented faculty names
- ✅ 4.5:1 minimum text contrast across all 5 subdomains
- ✅ `Noto Sans Devanagari` loaded for `आवर्तन` brand lockups
- ✅ Zero horizontal overflow at `1440x900` and `375x812`
- ✅ Visible `:focus-visible` outlines and `prefers-reduced-motion` support
