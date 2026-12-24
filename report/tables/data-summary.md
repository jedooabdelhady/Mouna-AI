# Data summary (live database)

Read on 2026-12-25 through the public API with the demo account. Prices are **simulated estimates**.

| Item | Count |
|---|---|
| Stores | 3 |
| Product families | 30 |
| Products | 53 |
| Store offers | 145 |
| Consumption norms (v0) | 424 |

## Products per category

| Category | Products | Families |
|---|---|---|
| dairy | 19 | 7 |
| snacks | 9 | 6 |
| drinks | 8 | 8 |
| staples | 7 | 3 |
| oils | 5 | 1 |
| canned | 5 | 5 |

## Stores

| Store | Area | Delivery fee (EGP) | Minutes | Offers | Not sold | Out of stock | Switched off |
|---|---|---|---|---|---|---|---|
| A | Smouha | 15.0 | 25–40 | 52 | 1 | 0 | 0 |
| B | Bahary | 20.0 | 20–35 | 46 | 7 | 1 | 1 |
| C | Sidi Gaber | 10.0 | 35–55 | 47 | 6 | 0 | 0 |

## Price per base unit (EGP)

| Category | Unit | Offers | Min | Median | Max |
|---|---|---|---|---|---|
| canned | kg | 9 | 115.79 | 154.84 | 182.86 |
| canned | piece | 6 | 30.00 | 46.50 | 65.00 |
| dairy | L | 31 | 46.67 | 51.00 | 80.00 |
| dairy | kg | 6 | 144.00 | 149.00 | 160.00 |
| dairy | piece | 13 | 17.50 | 33.00 | 35.00 |
| drinks | L | 14 | 6.33 | 41.00 | 51.06 |
| drinks | piece | 9 | 0.92 | 2.92 | 17.00 |
| oils | L | 13 | 112.50 | 131.25 | 143.75 |
| snacks | piece | 25 | 5.50 | 9.50 | 15.00 |
| staples | kg | 6 | 36.00 | 45.00 | 55.00 |
| staples | piece | 13 | 11.00 | 12.00 | 16.50 |

Price source in every row: ['simulated estimate (demo), Egyptian retail range late 2026']; price date: ['2026-12-01'].
Offers whose pack size or price differs from `supabase/seed/store_products.csv`: 0. []
