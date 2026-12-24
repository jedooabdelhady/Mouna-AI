# Test results

## Unit tests

`python -m pytest -q engine/tests`, 24 Dec 2026: **14 passed** (12 test functions).

## Live site, customer side

`python report/build/live_checks.py`, 25 Dec 2026 (same results as on 24 Dec), on https://mouna-ai.vercel.app with the public demo account. The script resets the demo home before and after, cancels its test order, and confirms that stock is unchanged.

| No. | Check | Result | Detail |
|---|---|---|---|
| 1 | Demo login opens the demo home | pass | 4 members, 12 pantry items, 5 orders |
| 2 | Catalogue lists families with photos, cheapest offer and store | pass | 30 families, 53 products, 0 broken images in the dairy aisle |
| 3 | Compare ranks stores by price per base unit | pass | Juhayna milk 1 L: 49, 52, 54 EGP/L |
| 4 | Cart is split per store with a delivery fee each, and a bundling suggestion | pass | 2 sections; suggestion {"net": -8, "to_store": 1, "signature": "1<3:64x2", "from_store": 3, "price_diff": 2, "delivery_saved": 10} |
| 5 | "Move them" merges the cart into one store | pass | total 300 -> 292 EGP |
| 6 | Checkout creates one order per store and lowers stock | pass | 1 order; stock changes [(39, 37), (55, 54), (10, 9), (56, 54)] |
| 6b | Cancelling the order restores stock | pass | 0 offers differ |
| 11 | Basis is "learning" with finished packs and "similar homes" without | pass | {'similar_homes': 8, 'learning': 4} |
| 10 | "Used some" lowers the amount and the run-out days | pass | 0.4 -> 0.15 L; days 0.93 -> 0.35 |
| x1 | A customer cannot change a price | pass | price still 6 |
| x2 | Arabic, right to left, no sideways scroll at 390 px | pass |  |
| end | Demo home reset, stock the same as before the run | pass | 0 offers differ |
| x3 | No page errors during the run | pass | [] |
| 13 | Anonymous RPC calls refused; anonymous household reads return nothing | pass | RPC 401; households 200 with 0 rows |
| 16 | Sign-up without a confirmation email | **fail** | mailer_autoconfirm = False |

Numbers follow `docs/test-checklist.md`; `x` and `end` rows are extra.

## Not repeated on 24 or 25 Dec 2026

- **15**: the Python engine was compared with SQL results saved earlier (`engine/tests/parity_cases.json`), not with fresh ones.
- **7, 8, 9, 12**: need store or admin passwords. Last result: pass, 4 Dec 2026.
- **14**: "Reset the site" deletes every customer account. Last result: pass, 4 Dec 2026.
- **16**: open. `mailer_autoconfirm` is false, so sign-up sends a confirmation email.
- **17**: partly closed. The customer checks pass on the deployed site; 7, 8, 9, 12 and 14 remain.

## Planned, no results

RQ1 and RQ2 on real homes; RQ3 coverage of 80% ranges; RQ4 pantry signal; a pilot with real users; the port of the pgTAP suite.

Engine accuracy on synthetic homes: `engine-eval.md`.
