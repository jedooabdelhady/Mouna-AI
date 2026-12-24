# Requirements

Table: Functional requirements {#tab:fr widths=0.7,4,1.6,1.2,3}

| ID | The system shall... | Actor | Status | Where |
|---|---|---|---|---|
| FR1 | let a person sign up and log in with email and password | Household member | Completed | `app.html`, Supabase Auth |
| FR2 | create a home of type "Just me" or "Shared home", with each member's sex and age group | Household member | Completed | `create_household` |
| FR3 | let others join a home with an invite code and claim their place | Household member | Completed | `find_household`, `join_household` |
| FR4 | show products by store and by aisle, grouping types and sizes into families | Household member | Completed | `app.html#store`, `#catalog` |
| FR5 | rank the stores' offers of a product by price per kg, litre or piece | Household member | Completed | `compare_product` |
| FR6 | keep one shared cart, split by store, and suggest moving items when that saves money after delivery | Household member | Completed | `cart_summary`, `move_cart_section` |
| FR7 | create one cash-on-delivery order per store, lower the stock, and allow cancelling before "ready" | Household member | Completed | `place_orders`, `cancel_order` |
| FR8 | show each order's progress live | Household member | Completed | Realtime on `orders` |
| FR9 | make the store write an expiry date for every item before "ready" | Store staff | Completed | `set_order_status` |
| FR10 | put delivered items into the home's pantry with their expiry dates | Store staff, system | Completed | `set_order_status` |
| FR11 | log "used some", "finished" and "throw away", and accept items added by hand | Household member | Completed | `use_pantry_item`, `finish_pantry_item`, `add_pantry_item` |
| FR12 | show the days left for each pantry product and what the estimate is based on | Run-out engine | Completed | `pantry_predictions` |
| FR13 | let a store edit its own prices, stock and availability, and see a daily report | Store staff | Completed | `store.html` |
| FR14 | show the admin totals per store and allow a reset of the demonstration site | Admin | Completed | `admin_stats`, `reset_demo` |
| FR15 | read a real barcode or QR code with the camera | Household member, store staff | Planned | Today: a demo scan and placeholder QR labels |
| FR16 | predict waste risk, next basket and budget (models 3, 4, 5) | Household member | Planned | Model service |
| FR17 | forecast prices, store demand, availability and delivery time (models 8, 13, 17, 18) | Household member, store staff | Planned | Model service |
| FR18 | provide the extended and stretch models (6, 7, 9 to 12, 14 to 16, 19 to 21) | All | Planned | Model service |
| FR19 | accept online payment | Household member | Planned | Today: cash on delivery only |
| FR20 | suggest recipes, and show store offers | Household member | Planned | Not started |

Table: Quality requirements and constraints {#tab:nfr widths=1.6,4.4,3.6}

| Area | Requirement | State on 25 December 2026 |
|---|---|---|
| Security | Every table has row-level security; the browser holds only the publishable key | Met: 13 of 13 tables, 23 policies (from the migrations) |
| Isolation | A home sees only its own data; a store sees only its own orders and offers | Met in the checks of 4 December; the anonymous part was repeated on 25 December |
| Privacy | No phone number at sign-up; the planned survey is anonymous | Met; survey planned |
| Language | English and Egyptian Arabic, with right-to-left layout | Met |
| Small screens | Usable at a width of 375 px without sideways scrolling | Met at 375 px in earlier checks; the pantry was re-checked at 390 px |
| Explainability | Every prediction says what it is based on | Met |
| Constraint: no build step | Plain HTML, CSS and JavaScript that any member can open and edit | Met |
| Constraint: free plan | The Supabase project pauses after a week without use | Accepted for the prototype |
| Constraint: email confirmation | New accounts need a confirmation email until the setting is switched off | Open |
