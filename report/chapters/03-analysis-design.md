# Chapter 3: Analysis and Design

## 3.1 Requirements

**User needs.** A household member needs to know what is at home, what will run out soon, and where the next purchase is cheapest. Store staff need to see new orders at once, and to move them forward without mistakes. The admin needs an overview.

The requirements were written from the working application, its documentation, and the proposal. @tab:fr lists the functions, and @tab:nfr the qualities and constraints.

@include tables/requirements.md

## 3.2 Tools, Methodology, Team and Timeline

### Technology

@tab:tech gives the main choices and the reason for each.

Table: Main technology choices {#tab:tech widths=2.2,2.8,4.6}

| Part | Choice | Reason |
|---|---|---|
| Interface | HTML, CSS and JavaScript, no framework | No build step, so every member can run it |
| Design | A project design system with shared colours, type and components | The same look in every page and in both languages |
| Database and accounts | Supabase: PostgreSQL, Auth, RPC functions, Realtime | One hosted backend with a free plan, and no server to run |
| Access control | PostgreSQL row-level security | The rules live in the database and apply to every query, whatever the browser sends |
| Prediction engine | SQL functions, with a Python copy | SQL runs next to the data. Python is easier to test and evaluate |
| Hosting | Vercel, linked to the GitHub repository | A push to `main` updates the site |
| Testing | pytest, Playwright, a written checklist | Unit tests for the engine, and checks on the live site |

PostgreSQL row security limits which rows each user can read or change [@postgres], and Supabase runs these rules inside the database [@supabase]. Vercel deploys a linked repository on every push [@vercel]. The proposal had planned React (Next.js), FastAPI and Figma. The team replaced them with the choices above, because the first version does not need a separate server. A Python model service is planned for models 3 to 21, which cannot reasonably run as SQL.

### Development approach

The work moved in short steps: a proposal, a design prototype, a static prototype, and then a working application on a real database. Changes go through GitHub branches and pull requests, and database changes are kept as numbered migration files. For the data science part, the proposal's order is followed: a simple model that can be explained comes first, then an evaluation against simple alternatives, and only then more complex models.

### Team

The work is divided into seven roles, shown in @tab:team.

Table: Team responsibilities {#tab:team widths=2.2,3.4,4.2}

| Member | Role | Main responsibility |
|---|---|---|
| Marwan | 1, customer application | Household application |
| Jedoo | 2, backend | Database, repository and pull requests |
| Haitham | 3, store and product data | Catalogue, prices, shelf life |
| Ahmed | 4, store dashboard | Store dashboard and admin page |
| Mahmoud | 5, design | Design system, screens |
| Amin | 6, prediction engine | Models 1 and 2 and their evaluation |
| Marwan and Mustafa | 7, deployment, testing, survey | Site deployment, test checklist, survey |

[TODO: full names, and confirm each responsibility]

### Milestones

@tab:miles lists what was reached in Project I and the target dates for Project II.

Table: Milestones of Project I and target dates for Project II {#tab:miles widths=2.4,5.4,2}

| Date | Milestone | Status |
|---|---|---|
| 19 Oct 2026 | First idea and preliminary report | Completed |
| Late Oct 2026 | Supervisor asks for more prediction; proposal versions 1 to 4 | Completed |
| 2 Nov 2026 | Site map | Completed |
| 5 Nov 2026 | First design prototype | Completed |
| 15 Nov 2026 | Proposal version 5, with success criteria | Completed |
| 18 Nov 2026 | Static prototype published | Completed |
| 20 Nov 2026 | Work plan with seven roles | Completed |
| 4 Dec 2026 | Design merged; 17-point functional checklist run | Completed |
| 5 Dec 2026 | Working application on Supabase and Vercel | Completed |
| 24 Dec 2026 | Engine evaluated on simulated homes; live checks repeated | Completed |
| [TODO: date] | Project I report and discussion | Ongoing |
| Feb 2027 [TODO: confirm] | Survey launched; FAOSTAT norms | Planned |
| Mar 2027 [TODO: confirm] | Weight re-estimated; pilot starts; models 3, 4 and 5 | Planned |
| Apr 2027 [TODO: confirm] | Models 8, 13, 17 and 18; RQ4 test | Planned |
| May 2027 [TODO: confirm] | Pilot ends; extended models as time allows | Planned |
| Jun 2027 [TODO: confirm] | Final evaluation and report | Planned |

## 3.3 Architecture and Diagrams

![System architecture. Dashed: planned](figures/architecture.png){#fig:arch h=11.5}

@fig:arch shows the parts and how they connect. The pages are static files on Vercel. In the browser, the supabase-js library talks to Supabase with a publishable key. Most actions call database functions (RPC) instead of writing to tables directly. The run-out engine is a set of SQL functions beside the data, and a Python copy is used for testing. Realtime sends changes back to open pages. The model service for models 3 to 21 is planned.

![Use case diagram. Dashed: planned for Project II](figures/use-case.png){#fig:use h=12.5}

@fig:use shows who does what. A line to a group means that the actor uses every case in it, except where a case names one actor. The run-out engine is drawn as a system actor because it answers the pantry's requests without a person. The dashed cases are not built.

![The system and its users: data flow at context level](figures/dfd-context.png){#fig:dfd}

@fig:dfd shows what each user gives to the system and receives from it. The household gives its members, orders and use of items, and receives price comparisons, order status and run-out days.

![Sequence from checkout to prediction](figures/sequence-loop.png){#fig:seq h=9.6}

@fig:seq follows one order through the whole cycle. The store cannot mark an order "ready" until every item has an expiry date. On "delivered", the database adds the items to the pantry. After that, every "used some" or "finished" is recorded, and the next prediction uses it.

![Life of an order](figures/order-states.png){#fig:state}

@fig:state shows the allowed steps. An order moves one step at a time, and can be cancelled only before it is ready. Cancelling returns the items to stock.

![Data flow of the run-out engine](figures/engine-flow.png){#fig:engine}

@fig:engine shows how a run-out day is calculated. The members and the norms give a baseline (model 2). Finished packs give an observed rate. The two are blended with a weight that grows with the number of finished packs, and the amount left is divided by the result (model 1). Section 4.4 explains each step.

![Entity relationship diagram of the 13 tables](figures/erd.png){#fig:erd landscape}

@fig:erd is drawn from the migration files. Every primary key and foreign key is shown, with the main other columns. The fork marks the "many" side of a relation. Four groups can be seen: the catalogue (families, products, offers, stores and norms), the home and its members, the cart and orders, and the pantry with its log of use. Fields marked "FK auth.users" point to the accounts table that Supabase manages.
