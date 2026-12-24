# Figures: captions and explanations

Generated from the chapters by `report/build/build.js`.

## Figure 1. System architecture. Dashed: planned

File: `figures/architecture.png`

Figure 1 shows the parts and how they connect. The pages are static files on Vercel. In the browser, the supabase-js library talks to Supabase with a publishable key. Most actions call database functions (RPC) instead of writing to tables directly. The run-out engine is a set of SQL functions beside the data, and a Python copy is used for testing. Realtime sends changes back to open pages. The model service for models 3 to 21 is planned.

## Figure 2. Use case diagram. Dashed: planned for Project II

File: `figures/use-case.png`

Figure 2 shows who does what. A line to a group means that the actor uses every case in it, except where a case names one actor. The run-out engine is drawn as a system actor because it answers the pantry's requests without a person. The dashed cases are not built.

## Figure 3. The system and its users: data flow at context level

File: `figures/dfd-context.png`

Figure 3 shows what each user gives to the system and receives from it. The household gives its members, orders and use of items, and receives price comparisons, order status and run-out days.

## Figure 4. Sequence from checkout to prediction

File: `figures/sequence-loop.png`

Figure 4 follows one order through the whole cycle. The store cannot mark an order "ready" until every item has an expiry date. On "delivered", the database adds the items to the pantry. After that, every "used some" or "finished" is recorded, and the next prediction uses it.

## Figure 5. Life of an order

File: `figures/order-states.png`

Figure 5 shows the allowed steps. An order moves one step at a time, and can be cancelled only before it is ready. Cancelling returns the items to stock.

## Figure 6. Data flow of the run-out engine

File: `figures/engine-flow.png`

Figure 6 shows how a run-out day is calculated. The members and the norms give a baseline (model 2). Finished packs give an observed rate. The two are blended with a weight that grows with the number of finished packs, and the amount left is divided by the result (model 1). Section 4.4 explains each step.

## Figure 7. Entity relationship diagram of the 13 tables

File: `figures/erd.png`

Figure 7 is drawn from the migration files. Every primary key and foreign key is shown, with the main other columns. The fork marks the "many" side of a relation. Four groups can be seen: the catalogue (families, products, offers, stores and norms), the home and its members, the cart and orders, and the pantry with its log of use. Fields marked "FK auth.users" point to the accounts table that Supabase manages.

## Figure 8. Price comparison for one product

File: `figures/screens/app-product.png`

Figure 8 shows one litre of milk. Store C sells a 500 ml pack for EGP 27. That looks cheapest, but it costs EGP 54 per litre, and the 1 litre pack at store B costs EGP 49. The page ranks offers by price per unit for this reason. All prices are simulated.

## Figure 9. Shared cart with a bundling suggestion

File: `figures/screens/app-cart.png`

In Figure 9, moving the items of store C to store A costs EGP 2 more but saves a delivery fee of EGP 10, so the home saves EGP 8. The suggestion appears only when the main store has all of these items in stock. Checkout then creates one order per store, paid in cash on delivery.

## Figure 10. Shared pantry with run-out days

File: `figures/screens/app-pantry.png`

Figure 10 shows the days left and the reason for each estimate: "learning from 4 packs you finished", or "based on homes like yours" when there is no history. The second phrase describes the baseline. It comes from estimated norms, and not from data of other homes. An item can also be added by hand. The barcode screen is a demonstration and does not read a real code (Planned).

## Figure 11. The application on a phone: home in English, pantry in English and Arabic

File: `figures/screens/phone-home.png`, `figures/screens/phone-pantry.png`, `figures/screens/phone-pantry-ar.png`

Figure 11 shows the same application on a phone. Navigation moves to the bottom, and the Arabic version runs from right to left.

## Figure 12. Error after each finished pack, on simulated homes

File: `figures/learning-curve.png`

Table: MAE in days on 500 simulated homes. The mean pack life is 9.6 days in scenario A {#tab:mae widths=3.4,1.2,1.2,1.2,1.2,1.2}
