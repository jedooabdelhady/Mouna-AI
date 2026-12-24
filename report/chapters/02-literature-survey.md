# Chapter 2: Literature Survey

## 2.1 Related Work and Existing Solutions

### Grocery delivery

InstaShop lets customers order from local supermarkets, pharmacies and other shops. Its listing mentions shopping lists, ordering again, and finding another store when an item is unavailable. It does not mention comparing prices between stores, or keeping track of food at home [@instashop]. Breadfast delivers its own groceries and bakery products, in minutes or at a set time, and its listing does not mention a choice of store [@breadfast]. A 2021 guide to five grocery applications in Cairo (Breadfast, ElMazr3a, GoodsMart, InstaShop and Talabat) does not describe any of them as comparing prices between stores [@cairo360].

### Pantry tracking

PantryWise keeps a pantry that a family shares, estimates expiry dates, reminds users before food expires, and sends a shopping list to several American stores. Its listing does not state that it predicts when an item will run out [@pantrywise].

A concept application called Pantry was developed by researchers at Loughborough University [@woolley]. A news article reports a test with 10 consumers, in which food waste fell by 34% [@foodnav]. The group was very small, and the developers said that a longer test was needed. We take it as a sign that the idea is worth testing, and not as an effect that we expect to repeat.

### Studies of household consumption

Ailawadi and Neslin studied purchases of yogurt and ketchup. They found that the rate of use is flexible and depends on how much the home holds, and that a model with this property fits better than one with a constant daily rate [@ailawadi]. This matters for our work, because the current engine assumes a constant rate. Dong and Kaiser grouped households by the time between their purchases of cheese, which supports the view that homes should not be treated as one [@dong].

### Next-basket prediction

This field predicts the products in a customer's next order. Li et al. separate repeated items from new ones, and show that this split is needed to judge the real progress of published methods [@li]. Romanov et al. add the time between baskets [@romanov], and Cao et al. add the calendar rhythm of each item [@cao]. Both report better results than strong baselines. These methods learn from orders. They do not observe how much is left at home, which is what our pantry records. They are the natural comparison for model 4 in Project II.

### Combining a group estimate with individual history

A new home has no history, and a home with one finished pack has little. Credibility theory, from insurance, deals with the same situation: it weighs the individual's own record by n / (n + k) and the group estimate by the rest [@buhlmann]. The constant k is the variation within one individual divided by the variation between individuals, and in practice it has to be estimated from data [@frees]. Our engine uses this form.

### Comparison and gap

@tab:related compares the products above with our prototype.

Table: Features of related products and of Mouna AI {#tab:related widths=2.6,1.4,1.4,1.4,1.6,2}

| Feature | InstaShop | Breadfast | PantryWise | Pantry (concept) | Mouna AI, Project I |
|---|---|---|---|---|---|
| Order for delivery | Yes | Yes | Through other stores | No | Yes, prototype |
| Choice of store | Yes | Not stated | Yes | No | Yes, 3 fictional stores |
| Price per unit compared across stores | Not stated | Not stated | Not stated | No | Yes, simulated prices |
| Pantry with expiry dates | Not stated | Not stated | Yes, estimated dates | Yes | Yes, dates written by the store |
| Pantry filled by the order | Not stated | Not stated | Not stated | No | Yes |
| Shared by the household | Not stated | Not stated | Yes | Not stated | Yes |
| Run-out prediction | Not stated | Not stated | Not stated | Not stated | Yes, tested on simulated homes |

"Not stated" means that the page we read does not mention the feature. The application may still have it. InstaShop and Breadfast were read on their App Store pages for the United Arab Emirates, and the Pantry concept in a news article.

**The gap.** In the sources that we reviewed, delivery applications know what was bought but not what happened to it. Pantry applications know what is at home, but depend on manual entry and give reminders by date. We did not find one that fills the pantry from the order and then predicts the run-out day from the home's own use.

## 2.2 Proposed Solution

Mouna AI closes this gap with one cycle: compare, order, receive, use, predict. @tab:solution shows how each feature answers one of the difficulties in Section 1.2.

Table: How the features address the problem {#tab:solution widths=2.4,5,1.6}

| Difficulty | Feature | Status |
|---|---|---|
| Unnoticed expiry | The store writes an expiry date for each item, and the pantry marks items that expire within 4 days | Completed |
| Sudden run-outs | The pantry shows the days left for each product, and marks those with 5 days or less | Completed |
| Homes differ | The starting rate depends on the members, and then moves towards the home's own rate | Completed |
| Manual tracking | Delivered orders enter the pantry without typing. Members log use with one or two taps | Completed |
| Prices hard to compare | Offers are ranked by price per kg, litre or piece, and the cart suggests moving items when that saves money after delivery | Completed, simulated prices |
| Stores cannot see need | Anonymous pooled pantry levels become an input to demand forecasts (model 13) | Planned |

## 2.3 Stakeholders

@tab:stake lists the people who use, manage or are affected by the system.

Table: Stakeholders, their roles and their needs {#tab:stake widths=2,3.6,3.8}

| Stakeholder | Role | Needs |
|---|---|---|
| Household members | Set up the home, order, and log what they use | Fewer surprises, little typing, fair price comparison, private data |
| Partner store staff | Keep prices and stock current, prepare orders, write expiry dates | A clear order queue and, later, demand forecasts |
| Platform admin (the project team) | Looks after the site and the demonstration data | Totals per store, and a safe reset |
| Course supervisor and examiners | Guide and assess the project | Clear method, honest results |
| Survey and pilot households (planned) | Provide consumption data | Anonymity, a short form, the right to stop |
