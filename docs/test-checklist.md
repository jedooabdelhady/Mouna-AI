# Test checklist (run 2026-12-04, local preview against the live Supabase project)

| # | Check | Result |
|---|---|---|
| 1 | Demo login opens the demo home with real server data (4 members, 12 pantry items, 5 orders) | pass |
| 2 | Shop lists 30 products with photos, brand, cheapest offer and store | pass |
| 3 | Compare sheet ranks stores by price per base unit, marks cheapest, greys unavailable | pass |
| 4 | Cart split per store with delivery per section; bundling card shows +2 / −10 / save 8 | pass |
| 5 | "Move them" merges C items into A (one delivery) | pass |
| 6 | Checkout (address, cash on delivery) creates order #1006, stock 39 → 37 | pass |
| 7 | A login sees only A orders; B and C only theirs; admin sees all | pass (API test) |
| 8 | Store writes expiry dates, moves order placed → preparing → ready → on the way → delivered | pass |
| 9 | Delivered items appear in the pantry with the store's expiry dates | pass |
| 10 | "Used some" logs the amount and updates run-out days | pass |
| 11 | Run-out basis: "learning" for products with finished packs, "similar homes" otherwise | pass |
| 12 | Store account calling `reset_demo` is refused (`admins_only`) | pass |
| 13 | Anonymous calls to RPCs are refused (401); anonymous reads of households return nothing | pass |
| 14 | Admin "Reset the site" wipes customer data and rebuilds the demo | pass (after fix 0007) |
| 15 | Python engine parity with SQL (`pytest engine/tests`) | 14 passed |
| 16 | New sign-up with a real email | needs "Confirm email" turned off in the Supabase dashboard; until then sign-up sends a confirmation email |
| 17 | Same checks on https://mouna-ai.vercel.app | partly: 1–6, 10, 11 and 13 pass on 2026-12-24 (`report/tables/test-results.md`); 7, 8, 9, 12, 14 still need a store or admin login |

Bugs found and fixed while testing: customer and store sessions in the same browser overwrote each other (separate storage keys now);
sign-out signed out every device (now local); `reset_demo` failed on Supabase's DELETE-without-WHERE guard (migration 0007);
the home card showed the newest order instead of the one closest to arriving.

## Extra checks (API, same day)
From zero: a new customer has an empty cart, pantry and orders; creates a shared home; a second customer finds it by invite code,
claims an unlinked member and joins; the cart is shared; an order drops stock and cancelling restores it; manual add, "used some"
by another member, finish and throw away all work; customers can't change prices; only the demo account can run `reset_my_demo`.
Realtime: a new order shows in A's dashboard with a toast without reloading; a status change shows in the customer app with a toast.
B's price edit is seen by customers; B can't edit A's offers. The admin can view any store but only the store itself can edit its prices.
