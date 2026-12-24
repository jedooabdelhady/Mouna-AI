# Customer app (`app.html`, `js/app.js`)

- **Account**: sign up / log in (Supabase Auth). "Open the demo" logs in as `demo@mouna.app` / `demo1234`.
- **Household**: individual or shared; each member's sex and age group set the starting consumption rate.
  Shared homes have an invite code (More); people join and pick themselves from the list.

## Screens and links
Every screen has its own `#link`. The browser's Back button and the back arrow at the top of a screen go back one step.
Nothing opens as a full-screen pop-up over another screen (small sheets remain for pantry actions, alerts and members).

| Link | Screen | Back goes to |
|---|---|---|
| `#home`, `#pantry`, `#orders`, `#more` | the tabs | previous screen |
| `#shop` | **Stores**: an "All stores: compare prices" card, then one card per store (A, B, C) with area, delivery fee and time, opening hours / open now, and how many products are in stock | — |
| `#store/<slug>/<aisle>` | **One store**: header with its details; products in **aisle tabs** (dairy, staples, oils, canned & spreads, drinks, snacks), one aisle at a time. Each card: photo, brand, name, pack, price, price per kg / L / piece, stock, add button. If another store is cheaper: "Cheaper at C by EGP 3", which opens the product screen | `#shop` |
| `#catalog/<aisle>` | **All stores**: one row per **product family** in the same aisle tabs, with the lowest price, the store, the number of stores and the number of options. The search box searches every aisle | `#shop` |
| `#product/<family>/<key>` | **Product**: large photo, **type and size chips**, then a **price table per store**: pack, pack price, price per base unit, difference from the cheapest, delivery fee and time, stock, "Add from this store". Sorted cheapest per unit first; the cheapest is marked; unavailable stores are greyed at the bottom. Uses `compare_product()` | `#catalog/<aisle>` |
| `#cart` | **Cart**: shared by the household, one section per store with its own delivery fee; the "Move them / No, keep them" bundling suggestion | `#shop` |
| `#checkout/<store ids>` | **Checkout**: address, cash on delivery, one order per store | `#cart` |
| `#order/<id[,id]>` | **Order**: right after checkout it shows "Order sent" (replacing the checkout entry in history); also used for an order's details from the Orders tab: timeline, items with expiry dates, totals, cancel while placed/preparing | `#orders` |

Aisle tab changes are history entries too: Store A → Dairy → Drinks → Back shows Dairy → Back shows the stores.

## Variants
Products that come in types or sizes (Indomie flavours, Juhayna milk full/half/skimmed in 200 ml / 1 L / 1.5 L, …)
are grouped in a **family** (`product_families`). The catalog shows one row per family; the product screen shows a
"Type" row and a "Size" row of chips (each row only when there are two or more choices). A dashed chip means that
combination doesn't exist and picking it jumps to the nearest one (e.g. Vegetable + Jumbo → Chicken Jumbo).
Each variant is its own product, so cart, orders, pantry and predictions are unchanged.
Display names add the type and size when the family has more than one (e.g. "Full cream milk · 1.5 L").

## Elsewhere
- **Dashboard**: the sidebar (desktop) and a sixth tab (phone) open `store-login.html`. The website's top menu has the same link.
- **Orders**: 5-step timeline updated live; tap an order for `#order/<id>`.
- **Pantry**: product photos, quantity bar, expiry, run-out days and why ("learning from N packs" / "based on homes like yours").
  "Used some" (quarter, half, whole pack or any amount), "Finished", "Throw away". Add items by hand or the demo barcode scan.
- **Languages**: Arabic and English, RTL handled; checked at 375 px.
