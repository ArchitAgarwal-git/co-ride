<div align="center">

<img src="./public/icon-192.png" alt="Co.Ride Dot-Matrix Icon" width="72" height="72" />

<h1>CO.RIDE</h1>

<p><strong>Minimalist, Nothing OS-inspired daily carpool expense tracker &amp; weekly settlement PWA</strong></p>

<p>
  <img src="https://img.shields.io/badge/React-19-0A0A0B?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-0A0A0B?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-0A0A0B?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Framer_Motion-15-0A0A0B?style=flat-square&logo=framer&logoColor=white" alt="Framer Motion" />
  <img src="https://img.shields.io/badge/PWA-Offline--Ready-D71921?style=flat-square" alt="PWA Offline-Ready" />
  <img src="https://img.shields.io/badge/License-MIT-047857?style=flat-square" alt="MIT License" />
</p>

<p>
  <strong><a href="https://co-ride.byarchit.workers.dev">Live App — Launch Co.Ride</a></strong>
</p>

</div>

---

## Visual Showcase

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./docs/screenshots/01-log-dark.png" alt="Co.Ride Log Tab in Obsidian Dark Mode" width="220" />
      <br />
      <sub><strong>01 · Fast Trip Logger (Dark)</strong><br />Custom dot-matrix ₹ &amp; live split telemetry</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/screenshots/02-weekly-dark.png" alt="Co.Ride Weekly Settlement Hub in Obsidian Dark Mode" width="220" />
      <br />
      <sub><strong>02 · Weekly Settlement Hub (Dark)</strong><br />Personal net bento &amp; Direct / Simplified toggle</sub>
    </td>
    <td align="center" width="33%">
      <img src="./docs/screenshots/03-receipt-dark.png" alt="Co.Ride Thermal Receipt Modal in Obsidian Dark Mode" width="220" />
      <br />
      <sub><strong>03 · Thermal Receipt (Dark)</strong><br />Geometric mono ₹ breakdown &amp; WhatsApp export</sub>
    </td>
  </tr>
</table>

<p align="center">
  <table>
    <tr>
      <td align="center" width="50%">
        <img src="./docs/screenshots/04-feed-light.png" alt="Co.Ride Feed Tab in Industrial Light Mode" width="220" />
        <br />
        <sub><strong>04 · Commute Feed (Light)</strong><br />Date-grouped trip ledger</sub>
      </td>
      <td align="center" width="50%">
        <img src="./docs/screenshots/05-weekly-light.png" alt="Co.Ride Weekly Tab in Industrial Light Mode" width="220" />
        <br />
        <sub><strong>05 · Weekly Hub (Light)</strong><br />Industrial Light dual-theme contrast</sub>
      </td>
    </tr>
  </table>
</p>

---

## Key Features

- **Under-5-Second Commute Logging:** Auto-defaults to `MORNING` (before `14:00`) or `EVENING` (`14:00` onwards), pairs an oversized dot-matrix fare input with customizable quick-fare presets, `SAME AS LAST` & `ALL` rider shortcuts, quick note tags, and a live `Total ÷ N = Share / EACH` telemetry bar.
- **Exact Integer Minor-Unit Math:** Every fare is stored and split in integer minor units (`paise` / `cents`) with deterministic remainder distribution across sorted riders—guaranteeing `sum(net) === 0` and eliminating `±0.01` floating-point drift.
- **Direct Pairwise Settlements & Optional Debt Simplification:** Defaults to **Direct (Pairwise) Settlements** with bilateral netting between rider and payer so separate rides never cross-link, paired with an optional **`SIMPLIFIED` (min-transactions)** toggle. Tracks accurate `TO PAY` and `TO RECEIVE` tiles even when net balance is `0.00`, and supports `● ALL UNSETTLED` across weeks with partial settlement persistence and automatic orphaned-transfer pruning.
- **Dual Nothing OS Design System & Custom Rupee Glyphs:** Instant switching between **Obsidian Dark** (`#0A0A0B`) and **Industrial Light** (`#F2F2F0`) with dynamic `<meta name="theme-color">` sync, WCAG AA-compliant contrast, notch safe-area & input anti-zoom polish, and custom dot-matrix and geometric monospace SVG Rupee (`₹`) glyphs tailored to match `Doto` and `Space Mono` (while preserving native Unicode `₹` for WhatsApp exports and screen-reader accessibility).
- **Thermal Receipt & WhatsApp Summary:** Generates an industrial receipt modal (`CO.RIDE RECEIPT`) and copies a formatted, emoji-aligned WhatsApp settlement breakdown in one tap.
- **Multi-Currency Support:** Switch anytime between `₹ INR`, `$ USD`, `€ EUR`, and `£ GBP` across the logger, presets, feed cards, weekly telemetry, thermal receipts, and WhatsApp exports.
- **First-Visit-Only Onboarding & Demo Mode:** A 2-step onboarding sheet (`WHO'S DRIVING THE LOG?` → `ADD YOUR CREW`) appears strictly on a clean first visit (`coride_onboarded_v1`), includes `TRY DEMO DATA` with a dismissible `● DEMO MODE · CLEAR & START FRESH` top pill, and never re-triggers after clearing data or migrating legacy storage.
- **Offline-First PWA Updates & JSON Backup:** Runs offline with automatic PWA update detection (surfacing a one-tap `UPDATE READY` pill above the dock plus manual **Check for Updates** in Settings), full `localStorage` persistence, one-time migration from legacy keys, and full JSON Backup / Restore (including crew, archived members, trips, settlements, settlement mode, currency, and theme).

---

## Tech Stack & Design System

| Layer | Technology / Token | Role |
| :--- | :--- | :--- |
| **UI Framework** | React 19 | Component architecture & reactive ledger state |
| **Build Tool** | Vite 8 | Fast HMR dev server & optimized production bundling |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) | Utility styling & responsive mobile frame (`max-w-md`) |
| **Motion** | Framer Motion | Spring bottom sheets, segmented pills & micro-interactions |
| **Icons** | Lucide React | Crisp monochrome industrial vector iconography |
| **PWA Engine** | `vite-plugin-pwa` + `workbox-window` (`generateSW`) | Prompted update detection (`UPDATE READY`), cache cleanup & offline precaching |
| **Typography** | `Doto`, `Space Mono`, `Inter` + custom SVG `₹` | Dot-matrix hero figures, geometric tabular telemetry & crisp UI copy |
| **Palette** | `#0A0A0B` / `#F2F2F0` · `#D71921` · `#10B981` | Obsidian Dark / Industrial Light surfaces, Signal Red & Emerald accents |

---

## Local Development & Deployment

```bash
git clone https://github.com/ArchitAgarwal-git/co-ride.git
cd co-ride
npm install
npm run dev
```

Build and preview the production PWA locally (configured for **Cloudflare Workers Static Assets** via `wrangler.jsonc`):

```bash
npm run build
npm run preview
```

**Installing as a PWA:**
- **Android (Chrome):** Tap the in-app `INSTALL CO.RIDE FOR OFFLINE USE` bar or open browser menu → **Install app** to launch standalone from your home screen.
- **iOS (Safari):** Tap the **Share** button → **Add to Home Screen** to run full-screen offline with the `CR.` dot-matrix icon.

---

## Privacy & Architecture

Co.Ride is **100% local-first**: there are no user accounts, no remote databases, no analytics scripts, and zero tracking. All crew profiles, trips, settlements, presets, currency, and theme state live strictly on-device in `localStorage` (`coride_state_v1`), with portable JSON export/import built in whenever you want to back up or move devices.

---

## License

MIT © 2026 [Archit Agarwal](./LICENSE)

---

Built by [Archit Agarwal](https://github.com/ArchitAgarwal-git)
