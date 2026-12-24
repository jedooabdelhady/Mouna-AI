# Chapter 5: Future Work and Conclusion

## 5.1 Future Work

All items here are **Planned** for Project II, in order of priority. The first three come before new models, because every later model depends on them.

1. **Real consumption data.** Launch the anonymous survey (at least 100 households), and build norms from FAOSTAT food balance sheets. Replace the v0 norms.
2. **Repair the weighting of the engine.** Estimate k from survey and pilot data, test the change against the observed rate alone, and add prediction ranges (RQ3). Include packs that are still in use, so that slow products are not ignored.
3. **Pilot in Alexandria.** 15 to 20 homes for 6 to 8 weeks. Before it starts: turn off email confirmation or set up a mail service, add a "Did it run out?" question on the predicted day, and complete the store checks on the live site.
4. **Model service and integration.** Run Python models behind an API that the website can call, with the same access rules.
5. **Priority models.** Waste risk (3), next basket (4) and budget (5) first. Then price forecast (8), store demand with pantry signals (13, RQ4), item availability (17) and delivery time (18).
6. **Real prices and partner stores** in Alexandria, instead of simulated offers.
7. **Automated database tests** and a review of the platform's security advice.
8. **Extended models:** overspending risk (6), payday timing (7), recipes (10), seasonal demand (14), churn (15), customer segments (16), delivery window (19), cart abandonment (20) and bad-rating risk (21).
9. **Website features:** real barcode and QR codes, online payment, recipes and offers. Replace the retailers' product photos before any public use.
10. **Stretch models:** budget-optimal basket (9), substitution (11) and offer response (12).

Ramadan 2027 falls inside Semester 2, by the proposal's estimate. It changes how homes eat, so it is a chance to test how fast the engine adapts. @tab:risk lists the main risks and our response to each.

Table: Main risks for Project II {#tab:risk widths=3.4,6}

| Risk | Response |
|---|---|
| Members forget to log what they finish | Ask on the predicted day, and offer a short weekly pantry check |
| Few survey answers | Launch early. Use food balance sheets as a second source |
| The pilot is small | Report results by product category with intervals, and do not generalise |
| Too many models for the time | Keep the priority order. Stretch models are optional |
| The free database pauses without use | Check it weekly, and before every session with users |

## 5.2 Conclusion

Homes do not know what they have, how fast they use it, or when it will run out. Mouna AI addresses this by connecting ordering, a shared pantry and a prediction that starts from the members of the home and learns from finished packs.

Project I produced a working prototype of the whole cycle, from price comparison to run-out days, in two languages, with access rules in the database. It also produced a first evaluation of the engine, on synthetic data. The engine improves with every finished pack, but in its present form it gives too much weight to the baseline. Finding this before the pilot is useful, because the pilot can now be planned to estimate the weight. @tab:obj gives the state of each objective.

Table: Objectives at the end of Project I {#tab:obj widths=3.6,1.4,4.8}

| Objective | State | Evidence and what remains |
|---|---|---|
| O1 Shared pantry filled by orders | Met | Checks 1, 8, 9 and 10 |
| O2 Price comparison per unit, with delivery | Met | Checks 3 to 5, on simulated prices. Real prices remain |
| O3 Prediction for a new home | Partly met | Works from the first day. Accuracy on real homes is unknown, and the norms are estimates |
| O4 Learning from finished packs | Partly met | The error falls on simulated homes, but stays above the observed rate alone |
| O5 Real consumption data | Not met | The survey is designed, not launched. The pilot is planned |
| O6 Store dashboard | Met | Checks 7 to 9, run on 4 December. QR codes are a placeholder |
| O7 Prediction ranges and pantry signal | Not met | Planned for Project II |
| O8 Models 3 to 21 | Not met | Planned for Project II |

The central question, whether run-out can be predicted accurately enough to be useful in real homes, is still open. Project II is planned around answering it.
