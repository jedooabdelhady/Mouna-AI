# Abstract

Households usually learn that a grocery item is finished, or has expired, when they need it. Delivery applications help them to buy, but keep no record of what happens to the food at home. Mouna AI is a web platform that joins the two. Its objectives are to keep one shared pantry per home, to compare prices per unit across partner stores, and to predict when each item will run out. The prediction starts from a baseline built on the age group and sex of each member, and moves towards the home's own rate as packs are finished. In Project I we built the household application, the store dashboard, the database and the first two of 21 planned models. The prototype uses three fictional stores, 53 products, and simulated prices. On 500 simulated homes, the mean error in pack life fell from 2.85 days with no history to 1.57 days after five packs. It beat the baseline and a global average, but not the observed rate alone, so the weighting must be re-estimated. No real home has been measured yet. Project II will collect real consumption data, run a pilot, test whether pantry data improves store demand forecasts, and add the remaining models in priority order.

**Keywords:** household consumption prediction, grocery, smart pantry, price comparison, food waste

# Abbreviations {.abbr}

| Term | Meaning |
|---|---|
| API | Application programming interface |
| EGP | Egyptian pound |
| ERD | Entity relationship diagram |
| FAO | Food and Agriculture Organization of the United Nations |
| FK, PK | Foreign key, primary key |
| MAE | Mean absolute error |
| RLS | Row-level security |
| RPC | Remote procedure call: a database function called by the application |
| RQ | Research question |
| RTL | Right to left |
| SQL | Structured Query Language |
