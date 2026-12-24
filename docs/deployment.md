# Deployment

- **Site**: static files on Vercel, project `mouna-ai` → https://mouna-ai.vercel.app.
  The project is linked to the GitHub repository `Suliman-4422/Mouna-AI`: a push to `main` deploys to production and any other branch gets a preview
  (the last production deployment, 2026-12-05, is recorded as the "Vercel" status on commit `1e32e4f`). `.vercelignore` keeps
  `supabase/`, `engine/`, `scripts/`, `docs/`, `report/` and the unused `js/db.js` out of the site.
- **Backend**: Supabase project `mouna-ai` (ref `witunktmhkzsdxeuowei`, Frankfurt, free plan). Migrations `supabase/migrations/0001–0009`,
  then `supabase/seed.sql`. `0009` (Alexandria areas) was applied on 25 Dec 2026. The browser only has the **publishable** key (`js/config.js`); RLS protects the data.
- **Accounts**: created with `private.make_user(email, password, name)` in the SQL editor, then set `profiles.role` / `store_id`.
  Passwords are kept outside the repo.
- **Dashboard settings to check** (Auth): turn **off** "Confirm email" (Sign In / Providers → Email) for instant sign-up,
  and set Site URL to `https://mouna-ai.vercel.app` (URL Configuration).
- **Rebuild seed**: `python scripts/build_seed.py --images <folder of OFF photos named by barcode>`.
