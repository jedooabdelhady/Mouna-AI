# Mouna AI

A household grocery app with a shared pantry, run-out predictions and price comparison across three partner stores. Data science graduation project, Alexandria University, 2026–27.

Live at **https://mouna-ai.vercel.app**. Design by Mahmoud Salah Ibrahim (role 5), in `design/`.

## Open it

Serve the folder (the pages call Supabase, so a local server works better than double-clicking):

```
python -m http.server 8797
```

Then open http://localhost:8797. There is no build step: plain HTML, CSS and JS. On Windows, `start.bat` does the same.

## Pages

| File | What it is |
|---|---|
| `index.html` | Public landing page (Mahmoud's design, rendered by `design/pages.js`) |
| `app.html` | Household app on Supabase: sign up / log in, household setup, home, pantry, stores A/B/C, product families with type and size chips, price table per store, cart split per store, checkout, orders, more |
| `store-login.html` | Dashboard login for stores A, B, C and the admin |
| `store.html` | Store dashboard: today's report, order queue with expiry dates per item, products and stock by aisle, QR labels |
| `admin.html` | Admin: live KPIs, per-store table, the 21 AI models, reset the site |
| `models.html` | Public catalogue of the 21 AI models (live / coming soon) |
| `design-system.html` | Design system: logo, colour, type, components, rules |
| `design/index.html` | Design preview: every designed screen on sample data, with a screen picker |
| `privacy.html`, `terms.html` | Privacy and terms (EN + AR) |

Every page is English + Egyptian Arabic (toggle in the header; the choice is remembered across pages under `khz-lang`). The app has a sidebar on desktop and bottom tabs on phones.

App links: `app.html#signup`, `#login`, `#demo` (opens the demo account), `#home`, `#pantry`, `#shop`, `#store/<slug>/<aisle>`, `#catalog/<aisle>`, `#product/<family>/<key>`, `#cart`, `#checkout/<ids>`, `#order/<ids>`, `#orders`, `#more`. Browser Back steps one screen at a time. Links from the landing page (`app.html?view=stores`, `compare`, `cart`, …) open the matching screen. Store dashboard links: `store.html#report`, `#orders`, `#products/<aisle>`, `#qr`.

## Accounts and data

- **Backend: Supabase** (Postgres + Auth + Row Level Security + Realtime). Schema, policies and functions in `supabase/migrations/` (0001–0009; all applied to the live project), seed in `supabase/seed.sql` (built by `scripts/build_seed.py` from `supabase/seed/*.csv`). The publishable key is in `js/config.js`; no secret keys are in this repo.
- **3 stores: A, B, C**, each with its own dashboard login.
- **30 product families, 53 products** (23 type and size variants, e.g. Indomie flavours, Juhayna milk full / half / skimmed in 200 ml / 1 L / 1.5 L), 145 store offers, 424 consumption norms. Prices are **simulated** for the project.
- **Demo account:** `demo@mouna.app` / `demo1234` ("Open the demo"): a 4-person home, a pantry with history, a cart split between A and C with a bundling suggestion, and orders in every state. "Reset demo data" in More puts it back.
- Store and admin passwords are not in this repo; the team has them.
- **The loop:** compare prices → cart split per store → order → the store writes expiry dates and moves the order along → delivered items land in the pantry → "Used some" / "Finished" teach the run-out engine (`engine/engine.py`, mirrored in SQL in `0005_engine.sql`; tests in `engine/tests/`).

More in `docs/`: `customer-app.md`, `store-dashboard.md`, `backend.md`, `data-contract.md`, `data-catalogue.md`, `engine.md`, `deployment.md`, `test-checklist.md`, and the design notes `design.md`, `design-review.md`, `design-validation.md`.

## Stack

- **Design:** Mahmoud's design system. Tokens in `css/base.css`; components in `design/design.css` and `design/premium.css`; the landing, models and design-system pages in `design/pages.css`. The live app (`css/app.css`) and dashboard (`css/dash.css`) build on the same tokens and classes: sidebar, top bar, page heads, the pantry hero, store cards with storefront art (`assets/stores/`), essential cards.
- **Fonts:** Bricolage Grotesque (display), Figtree (interface) and IBM Plex Sans Arabic, all self-hosted in `fonts/` with their SIL OFL notices. Nothing loads from another site.
- **Scripts:** `js/core.js` (icons, language, helpers), `js/api.js` (Supabase calls), `js/app.js` (household app), `js/dash.js` (login, store dashboard, admin). Supabase JS and anime.js are vendored in `vendor/`.
- Respects `prefers-reduced-motion`.

## Households

- Two kinds of home: **Just me** and **Shared home** (a family, friends or students under one roof).
- Every member has a sex and an age group (child, teen, adult, older adult); these set the starting consumption rate.
- Others join with the home's invite code and pick themselves from the members already listed.

## Deploy

Vercel project `mouna-ai`, linked to this repository: a push to `main` deploys to production, other branches get a preview. It is a static site with no build step (Framework preset *Other*, output directory `.`). `.vercelignore` keeps the docs, report, scripts, engine and SQL out of the deployment. See `docs/deployment.md`.

## Notes

- Product photos are retailer packshots used for this student project; replace them before any commercial use.
- Online payment, recipes, offers and AI models 3–21 are not part of this version (cash on delivery only).
