# Project I report

**Read this:** `build/Mouna-AI-Project-I-Report.docx` (and `.pdf`). Everything the team must fill in is highlighted in yellow as `[TODO]`.

| Folder | Content |
|---|---|
| `chapters/` | The text, one file per chapter. The Word file is built from these |
| `tables/` | Requirements, data summary, schema summary, test results, engine evaluation |
| `figures/` | Diagrams (`.mmd` or `.py` source, SVG, PNG), screenshots, `CAPTIONS.md` |
| `references.md` | 20 sources, IEEE |
| `build/` | Scripts and the finished files |

To rebuild (Windows with Word): `node report/build/build.js` (needs the `docx` npm package), then `python report/build/export.py`.
**If you edit the Word file directly, do not rebuild afterwards: the rebuild overwrites it.** Choose one place to edit.

## TODO for the team
- [ ] Full names, student IDs, supervisor, exact faculty name
- [ ] Dates of the submission and the discussion; Project II target dates in Table 9
- [ ] Confirm the reason for merging "family" and "shared home" (1.5)
- [ ] Haitham: confirm the reason for 53 branded products (1.5)
- [ ] Confirm the responsibilities in Table 8
- [ ] A screenshot of the store dashboard (needs a store login), for 4.3
- [ ] Read the cited papers in full: only records or abstracts were read for the journal, conference and arXiv papers
- [ ] Each member reviews their part (Part 4 of the brief). Amin should read 4.4 and 4.6 first

## Needs a decision from Marwan
- **"Confirm email"** is still on in Supabase (check 16).
- **Pull request to `jedooabdelhady/Mouna-AI`** (T12): opened on 24 Dec 2026, waiting for the team's review.

## Differences from the brief
- Migration `0009` was applied to the live database on 25 Dec 2026. The comment inside the file still says "not yet applied", because old migrations are not edited.
- The Supabase connector available on 24 Dec was signed in to another account, so nothing could be read as an administrator. The catalogue was read through the site's public API, and the schema summary and ERD come from the migration files. The security advisors were not read.
- `docs/deployment.md` was wrong and the README right: the repository is linked to Vercel.
- `docs/engine.md` had the numbers of models 1 and 2 swapped. Fixed.
- The demo home still has the area "Nasr City" (written by migration 0006).
- The proposal expects the blend to beat every simple alternative. On simulated homes it does not, with k = 3. The report says so.
- `models.html` still shows "[MAE after testing]" for models 1 and 2. Left as it is, because no real-data figure exists.
- T13 and T14 (P3) were not done.
