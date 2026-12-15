---
name: Absen Marketing Toyo
colors:
  primary: "#03453A"
  on-primary: "#FFFFFF"
  accent: "#00D3B0"
  on-accent: "#032B24"
  header: "#03453A"
  on-header: "#FFFFFF"
  surface: "#F3F8F7"
  surface-card: "#FFFFFF"
  on-surface: "#0B1F1B"
  muted: "#4A625D"
  outline: "#D0DEDB"
  error: "#B3261E"
  on-error: "#FFFFFF"
  warning-bg: "#FFF3D6"
  on-warning: "#6B4300"
  success-bg: "#DDF5E7"
  on-success: "#05603A"
  danger-bg: "#FDE7E5"
  on-danger: "#8C1D18"
typography:
  display:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
  title:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
  body:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
  label:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
rounded:
  sm: 8px
  md: 12px
  lg: 20px
  full: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
motion:
  duration-fast: 120ms
  duration-base: 200ms
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 48px
    padding: 0 24px
  button-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 48px
    padding: 0 24px
  button-danger:
    backgroundColor: "{colors.error}"
    textColor: "{colors.on-error}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 48px
    padding: 0 24px
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 16px
  input:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: 48px
    padding: 0 16px
  app-header:
    backgroundColor: "{colors.header}"
    textColor: "{colors.on-header}"
    typography: "{typography.label}"
    height: 68px
  hint:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.body}"
  badge-pending:
    backgroundColor: "{colors.warning-bg}"
    textColor: "{colors.on-warning}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: 2px 10px
  badge-approved:
    backgroundColor: "{colors.success-bg}"
    textColor: "{colors.on-success}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: 2px 10px
  badge-rejected:
    backgroundColor: "{colors.danger-bg}"
    textColor: "{colors.on-danger}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: 2px 10px
---

## Overview

Internal field-reporting tool for Toyo marketing staff, used mostly on phones between customer visits. The look follows the Artience Toyo Ink logo: deep forest green with a bright teal accent. The interface is calm and dense enough to scan a list of tasks quickly, with large touch targets for one-handed use.

## Colors

- **primary** `#03453A`: header, primary buttons, active tab, links. Taken from the logo body.
- **accent** `#00D3B0`: single highlight per screen (active tab underline, focus ring, "Approve"). Always paired with `on-accent` dark text, never white.
- **surface** is the page background, **surface-card** is cards and inputs. Cards separate from the page by a 1px `outline` border, not by color alone.
- **muted** is secondary text (time, customer label, hints).
- Status colors come in bg/text pairs: pending (amber), approved (green), rejected (red). Status is never shown by color only; the badge always carries a text label.

### Dark mode

Light is the default. The user can switch to dark with the sun/moon button; the choice is stored in `localStorage`. Dark values override the same token names in CSS under `[data-theme="dark"]`:

| Token | Dark |
| --- | --- |
| primary / on-primary | `#2DD4B4` / `#032B24` |
| surface / surface-card | `#0A1512` / `#12231F` |
| on-surface / muted / outline | `#E6F2EF` / `#9DB5AF` / `#2A423C` |
| error / on-error | `#F2766D` / `#1F0705` |
| warning-bg / on-warning | `#3A2D0C` / `#FFD98A` |
| success-bg / on-success | `#0E3A27` / `#7DE3AE` |
| danger-bg / on-danger | `#4A1B18` / `#FFB4AB` |

`header` and `accent` do not change, so the app bar looks the same in both modes. The logo has two files: `logo.png` (dark green body) for light surfaces and `logo-light.png` (mint body) for the header and dark mode.

## Typography

Plus Jakarta Sans for everything. `display` for page headings, `title` for card headings, `body` for content, `label` for buttons, form labels and badges. Minimum body size is 15px so text stays readable outdoors.

## Layout

Single column, max width 640px, centered. 16px page padding on mobile. Spacing steps use the 4/8/16/24/40 scale. Form fields stack vertically; start and end time sit side by side.

## Elevation & Depth

Flat. Cards use a 1px outline. The sticky header uses a 1px bottom border. No drop shadows except a soft focus ring.

## Shapes

Inputs and buttons use `md` (12px). Cards use `lg` (20px). Badges use `full`.

## Motion

Color and border transitions use `duration-fast`. Nothing moves on its own. All transitions are disabled under `prefers-reduced-motion`.

## Voice & Content Strategy

Short, direct, work-focused. Indonesian is the default and English is available. Buttons say what they do ("Kirim tugas", "Setujui"). Error messages say what to fix. No exclamation marks.

## Components

- **button-primary**: main submit actions. **button-accent**: approve. **button-danger**: reject.
- **card**: one task per card with a status badge, time range, customer, description and optional photo thumbnail.
- **input**: all text, date and time fields. 48px minimum height.
- **badge-***: task status.

## Do's and Don'ts

- Do keep tap targets at least 44px high.
- Do show the rejection note on the SPV's own card, in the same place every time.
- Do use `on-accent` text on teal.
- Don't use white text on `accent`; contrast fails.
- Don't convey status with color alone.
- Don't add colors outside this file; add a token first.
