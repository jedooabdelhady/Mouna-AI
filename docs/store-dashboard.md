# Store dashboard (`store-login.html`, `store.html`, `admin.html`, `js/dash.js`)

- **Getting there**: "Dashboard / لوحة التحكم" in the app sidebar, the app's sixth tab on phones, and the website menu,
  all open `store-login.html`.
- **Login routing** by `profiles.role`: `store` → `store.html#orders`; `admin` → `admin.html`
  (`?to=store` sends an admin to the store view). A **customer** account is signed out of the dashboard session at once
  and sees "This is a customer account. The dashboard is for stores and admins only." with a "Back to the app" button.
  Nothing new is granted; RLS is unchanged.
- Each store logs in with its own email (`store-a@mouna.app`, `store-b@…`, `store-c@…`).
  Passwords are not in the repo; the team has them.

## Store screens and links
Each view has its own link; Back in the browser steps between them.

| Link | View |
|---|---|
| `#report` | **Today's report**: today's orders and sales, orders by status, orders per hour, low stock |
| `#orders` | **Orders** queue per status. Opening an order shows the items; the store writes an **expiry date per item** ("Fill typical dates" uses each product's shelf life). Buttons move it one step at a time; it can't be marked ready without dates. "Delivered" puts the items into the household's pantry with those dates. Cancel restores stock. New orders arrive live with a notification |
| `#products/<aisle>` | **Products & stock** in **aisle tabs** (dairy by default, with a count per aisle); search looks in every aisle. Edit price and stock, switch availability; saved straight to the database |
| `#qr` | **QR labels**: printable labels per product. The QR pattern is a visual placeholder, not a scannable code |

- A store only ever sees its own orders and offers (RLS).
- **Admin** (`admin@mouna.app`): KPIs, per-store table, the 21 AI models and their status, and **Reset the site**
  (`reset_demo()`). The admin can also open any store's dashboard with the store picker.
