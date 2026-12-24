# Chapter 4: Implementation and Evaluation

## 4.1 Overview

The prototype runs at https://mouna-ai.vercel.app. It has a landing page, a household application, a dashboard for each of three stores, an admin page, and a public list of the 21 models. Everything in Sections 4.2 to 4.5 is **Completed**, unless marked otherwise. The figures were taken from the live site on 25 December 2026 with the demonstration account.

## 4.2 Household Application

**Home and members.** After signing up, a person creates a home or joins one with an invite code. Each member has a sex and an age group. These set the starting rate of the predictions.

**Stores and price comparison.** Products can be browsed by store or across all stores, in six aisles. A family groups the types and sizes of one product.

![Price comparison for one product](figures/screens/app-product.png){#fig:product h=9.3}

@fig:product shows one litre of milk. Store C sells a 500 ml pack for EGP 27. That looks cheapest, but it costs EGP 54 per litre, and the 1 litre pack at store B costs EGP 49. The page ranks offers by price per unit for this reason. All prices are simulated.

**Cart and orders.** The home shares one cart, with a section and a delivery fee for each store.

![Shared cart with a bundling suggestion](figures/screens/app-cart.png){#fig:cart h=9.3}

In @fig:cart, moving the items of store C to store A costs EGP 2 more but saves a delivery fee of EGP 10, so the home saves EGP 8. The suggestion appears only when the main store has all of these items in stock. Checkout then creates one order per store, paid in cash on delivery.

**Pantry.** Delivered items arrive with the expiry dates that the store wrote. Members press "Used some", "Finished" or "Throw away".

![Shared pantry with run-out days](figures/screens/app-pantry.png){#fig:pantry h=9.3}

@fig:pantry shows the days left and the reason for each estimate: "learning from 4 packs you finished", or "based on homes like yours" when there is no history. The second phrase describes the baseline. It comes from estimated norms, and not from data of other homes. An item can also be added by hand. The barcode screen is a demonstration and does not read a real code (**Planned**).

![The application on a phone: home in English, pantry in English and Arabic](figures/screens/phone-home.png|figures/screens/phone-pantry.png|figures/screens/phone-pantry-ar.png){#fig:phone h=10.5}

@fig:phone shows the same application on a phone. Navigation moves to the bottom, and the Arabic version runs from right to left.

## 4.3 Store Dashboard, Admin and Backend

**Store dashboard.** Each store logs in and sees only its own orders and offers. New orders appear without reloading the page. Staff write an expiry date for each item, or fill in typical dates from the product's shelf life, and then move the order forward. They can edit price, stock and availability, and see a report of the day. Labels can be printed, but the QR pattern on them is only a placeholder (**Planned**). [TODO: a screenshot of the dashboard; it needs a store login]

**Admin.** The admin sees totals and a table per store, and can reset the site to its starting data.

**Database.** The backend has 13 public tables with 25 foreign keys. Rows are protected by 23 row-level security policies. In addition, column rights limit what a role can change: a store can update the price, stock and availability of its own offers, and nothing else. Orders and pantry rows cannot be written from the browser at all. Functions such as `place_orders` do this after checking the caller, the stock and the order of steps. Migration files 0001 to 0009 hold the whole structure. An earlier backend in the team's main repository has its own database tests. It is not the version that runs, and moving those tests is **Planned**.

## 4.4 Prediction Engine

The engine answers one question for every product in a pantry: in how many days will it run out? It has four steps.

1. **Baseline (model 2).** Add the daily norm of each member, by age group and sex. A habit factor can multiply the sum. It is 1.0 for every home today, because the application does not ask about habits yet.
2. **Observed rate.** For each of the last five finished packs, divide the amount by the days that it lasted, and take the mean. Packs that were thrown away do not count. A pack that lasted less than one day counts as one day.
3. **Blend.** With n finished packs, the weight is w = n / (n + 3), and the rate is w × observed + (1 − w) × baseline.
4. **Run-out (model 1).** Divide the amount left by the rate.

Table: One example calculated by hand: 1 litre of milk in a home of four {#tab:example widths=3.4,4,2.4}

| Step | Calculation | Result |
|---|---|---|
| Baseline | 0.15 + 0.12 + 0.15 + 0.0825 | 0.5025 L per day |
| Days left, no history | 1 ÷ 0.5025 | 1.99 days |
| Three packs of 1 L lasted 3, 2.5 and 2.5 days | mean of 0.333, 0.4 and 0.4 | 0.378 L per day |
| Weight | 3 ÷ (3 + 3) | 0.5 |
| Blended rate | 0.5 × 0.378 + 0.5 × 0.5025 | 0.440 L per day |
| Days left, three packs | 1 ÷ 0.440 | 2.27 days |

In @tab:example, the home (a man, a woman, a teenage boy and a girl) uses milk more slowly than the baseline expects. After three packs, the prediction has moved from 1.99 to 2.27 days. The constant 3 was chosen by hand. In credibility theory it should be estimated from data [@frees], and Section 4.6 shows why this matters.

## 4.5 Data and its Preparation

Table: Data in the prototype, read from the live site on 25 December 2026 {#tab:data widths=2.2,1.4,6}

| Data | Amount | Origin and quality |
|---|---|---|
| Stores | 3 | Fictional: A, B and C |
| Products | 53 in 30 families | Real brands sold in Egypt: 19 dairy, 9 snacks, 8 drinks, 7 staples, 5 oils, 5 canned |
| Offers | 145 | Store A 52, B 46, C 47. **Simulated** prices and stock, dated 1 December 2026 |
| Shelf life | 53 | **Estimated** from typical labels |
| Consumption norms | 424 | **Estimated**: 53 products × 4 age groups × 2 sexes, version v0 |
| Photos | 53 | 49 from Carrefour Egypt product pages, 4 from Open Food Facts [@off]. Student use only |

@tab:data summarises the sources. A Python script builds the files. Every quantity is stored in a base unit (kg, litre or piece), so that offers and consumption can be compared.

The norms need a clear warning. The team typed in a daily amount for an adult man for each product, without a measured source. The script multiplies it by a ratio for each group: 0.60 and 0.55 for a boy and a girl, 1.00 and 0.85 for teenagers, 1.00 and 0.80 for adults, and 0.85 and 0.70 for older adults (male, female). The idea that needs differ by age and sex follows energy requirement studies [@energy], but these ratios are the team's own estimates. Food balance sheets are the planned next source. They measure the food supplied to a population, not what each person eats [@fbs], so they will be checked against the survey.

## 4.6 Testing and Evaluation

### Unit tests (Completed)

The engine has 12 test functions with 14 cases. They cover the baseline, the five-pack limit, the one-day floor, the weights, and missing data. They also compare the Python copy with results saved earlier from the SQL functions. On 24 December 2026, the command `python -m pytest -q engine/tests` gave 14 passed.

### Functional checks (Completed, with two gaps)

@tab:func gives the result of the 17-point checklist. The customer checks were repeated on the live site on 25 December, after the last update. The store and admin checks need private passwords, so for them we report the result of 4 December, when a local copy ran against the same database.

Table: Functional checks {#tab:func widths=0.8,5.6,3.4}

| No. | Check | Result |
|---|---|---|
| 1 | The demonstration home opens (4 members, 12 pantry items, 5 orders) | Pass, 25 Dec |
| 2 | The catalogue lists 30 families and 53 products with photos | Pass, 25 Dec |
| 3 | Offers are ranked by price per unit | Pass, 25 Dec |
| 4 | The cart is split by store, with a suggestion | Pass, 25 Dec |
| 5 | "Move them" merges the cart (EGP 300 to 292) | Pass, 25 Dec |
| 6 | Checkout creates an order and lowers stock; cancelling restores it | Pass, 25 Dec |
| 7 | Each store sees only its own orders | Pass, 4 Dec |
| 8 | A store writes dates and moves an order to "delivered" | Pass, 4 Dec |
| 9 | Delivered items enter the pantry with their dates | Pass, 4 Dec |
| 10 | "Used some" lowers the amount and the days left | Pass, 25 Dec |
| 11 | The stated basis matches the number of finished packs | Pass, 25 Dec |
| 12 | A store cannot reset the site | Pass, 4 Dec |
| 13 | A visitor without an account cannot call functions or read homes | Pass, 25 Dec |
| 14 | The admin reset rebuilds the starting data | Pass, 4 Dec. Not repeated, because it deletes customer accounts |
| 15 | Python engine agrees with the SQL engine | Pass, 24 Dec, against SQL results saved earlier |
| 16 | A new person can sign up without a confirmation email | **Fail**: the setting still asks for one |
| 17 | All checks on the deployed site | **Partly**: store and admin checks remain |

### Accuracy on simulated homes (Completed, synthetic data)

**Question.** Does the baseline predict better than one average for everyone (RQ1)? Does the prediction improve as packs are finished, and does it beat simple alternatives (RQ2)?

**Method.** No real consumption data exists yet, so we built 1,000 artificial homes with one to six members. Half were used only to calculate the global average, and the other half were scored. Each home has a hidden true rate for each of the 53 products: the baseline multiplied by a habit factor drawn from a lognormal distribution (σ = 0.35). Daily use varies around this rate (coefficient of variation 0.5). Packs have the real pack sizes. All parameters were fixed before the first run and were not changed afterwards. The error is the difference in days between the predicted and the actual life of the next pack, and we report its mean (MAE).

Two scenarios were run. In scenario A the norms are correct on average. In scenario B the norm of each product is wrong by a hidden factor (σ = 0.5), which is closer to our real situation, because the v0 norms have no measured source.

![Error after each finished pack, on simulated homes](figures/learning-curve.png){#fig:curve}

Table: MAE in days on 500 simulated homes. The mean pack life is 9.6 days in scenario A {#tab:mae widths=3.4,1.2,1.2,1.2,1.2,1.2}

| Predictor | n = 0 | n = 1 | n = 2 | n = 3 | n = 5 |
|---|---|---|---|---|---|
| **Scenario A** | | | | | |
@rows A
| **Scenario B** | | | | | |
@rows B

**Results.** @fig:curve and @tab:mae show four things.

- **The baseline beats the global average.** In scenario A the error is 2.85 days against 5.09 with no history. This is expected, because the hidden rates were built from the baseline. In scenario B, where the norms are wrong, the advantage nearly disappears (5.07 against 5.43).
- **The engine learns.** Its error falls with every finished pack, from 2.85 to 1.57 days in scenario A and from 5.07 to 2.56 in scenario B.
- **It does not beat the simplest alternatives.** Once one pack is finished, the observed rate alone is more accurate at every step: 1.12 days against 1.57 after five packs in scenario A. Even "same as the last pack" is better. The proposal's criterion, that the error should end below every baseline, is **not met** in this simulation.
- **The reason is the constant k = 3.** It gives the baseline half of the weight after three packs, which is too much when a home's own history is reliable. With k = 1, the error after five packs would be 1.25 days instead of 1.57 in scenario A. It would still not beat the observed rate alone.

We did not change k on the strength of this result. In the simulation, every pack is recorded perfectly and each home has one steady rate, and both favour the home's own history. Real members forget to log and change their habits. The correct step is to estimate k from survey and pilot data, which is planned.

**Limitations.** The homes are synthetic, so the numbers do not describe real homes. The mean is dominated by slow products: after five packs, the error in scenario A is 3.21 days for oils and 0.90 for snacks. In scenario A, 9% of packs last under a day, and the one-day floor makes the engine underestimate their rate. The simulation has no weekends, Ramadan, guests, missed logs, or faster use when stock is high, although the last effect is known from research [@ailawadi].

### Planned tests

These tests are **Planned** for Project II and have no results:

- **RQ1 and RQ2 on real homes**, with the survey and the pilot.
- **RQ3, honest ranges:** the share of actual run-outs that fall inside an 80% range. The target is 70 to 90%. The engine does not produce ranges yet.
- **RQ4, pantry signal:** model 13 trained with and without pooled pantry data, compared by MAE and RMSE.
- **Automated database tests**, moved from the earlier backend.
- **A pilot** with 15 to 20 homes, with questions about ease of use.
