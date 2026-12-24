# Chapter 1: Introduction and Background

## 1.1 Introduction and Background

"Mouna" (مونة) is the Arabic word for the food that a household keeps in store. Many homes buy a month of staples at once, often dozens of items, and then rely on memory to know what is left and what is about to expire.

Mouna AI is a web platform for households in Egypt that follows food past the point of delivery. A home orders from partner stores, the delivered items enter a shared digital pantry with their expiry dates, and the members log what they use. From this, the system estimates how long each item will last. The project is a Data Science graduation project, so its centre is the prediction. The website is the instrument that collects the data and shows the result.

This report covers Project I. Each part of the work is marked **Completed**, **Ongoing** or **Planned**.

## 1.2 Problem Statement

Households cannot see how much food they have, how fast they use it, or when it will run out. This affects the members of the home, and also the stores that serve them. Six difficulties follow from it:

- **Unnoticed expiry.** Products expire at home without anyone noticing.
- **Sudden run-outs.** The home finds out that a product is finished when it is needed.
- **Homes differ.** A student living alone, a family with children and four friends in a flat use the same products at different rates, so one general reminder does not fit them all.
- **Manual tracking does not last.** Typing in every item and date is tedious, so people stop.
- **Prices are hard to compare.** Stores sell different pack sizes and charge different delivery fees.
- **Stores see sales, not need.** A store knows what it sold, but not what homes still have.

Current practice covers only part of this. The delivery applications that we reviewed end their work at the door, and the pantry applications start only after someone has typed the food in. Section 2.1 gives the comparison.

## 1.3 Motivation and Significance

Household waste is a large part of the problem of food waste. UN News, reporting the Food Waste Index Report 2024 of the UN Environment Programme, gives 1.05 billion tonnes of food wasted in 2022. Households account for 631 million tonnes, or up to 60% of the total. The average is 79 kg per person each year [@unnews]. These are world figures. We did not find a figure for Egypt that we could verify, so we do not quote one.

Three groups may benefit:

- **Households** may waste less, avoid urgent purchases, and see the price per unit before they buy.
- **Partner stores** could receive an early and anonymous sign of demand.
- **Research** may gain evidence on a question that sales data cannot answer: does knowing what homes still hold improve a store's demand forecast?

These are expected benefits. Project I did not measure any of them.

## 1.4 Aim and Objectives

**Aim.** To predict when each household will run out of each grocery product, accurately enough to be useful from the first day, and better as the household uses the platform.

The objectives are:

- **O1.** Build one shared pantry per home that fills itself from delivered orders, with quantities and expiry dates.
- **O2.** Compare the price per unit of a product across partner stores, and take delivery fees into account.
- **O3.** Predict run-out days for a new home from its members alone (model 2, RQ1).
- **O4.** Make the prediction learn from finished packs, and end with a lower error than simple alternatives (model 1, RQ2).
- **O5.** Collect real consumption data: a survey of at least 100 households and a pilot of 15 to 20 homes for 6 to 8 weeks.
- **O6.** Give stores a dashboard to prepare orders, write expiry dates and manage prices and stock.
- **O7.** Give each prediction an honest range (RQ3), and test whether pooled pantry data improves store demand forecasts (RQ4).
- **O8.** Add models 3 to 21 in priority order.

Section 5.2 checks the objectives one by one.

## 1.5 Project Plan and Scope

@tab:plan divides the work between the two semesters.

Table: Plan for the two semesters {#tab:plan widths=1.6,4,4}

| Area | Project I (Semester 1) | Project II (Semester 2) |
|---|---|---|
| Website | **Completed:** household application, store dashboard, admin page, in English and Arabic | **Planned:** real barcode and QR scanning, online payment, recipes, offers |
| Prediction | **Completed:** models 1 and 2, tested on simulated homes | **Planned:** a re-estimated weight, prediction ranges, models 3 to 21 |
| Data | **Completed:** a catalogue with simulated prices and estimated norms. The survey is designed but not launched | **Planned:** survey, FAOSTAT norms, real prices, pilot |
| Report | **Ongoing:** this report | **Planned:** final report and evaluation |

**In scope.** Packaged groceries for homes in Egypt; the order, delivery and pantry cycle; prediction of consumption; and a dashboard for partner stores.

**Out of scope.** Non-food items such as cleaning products, running a delivery fleet, and any use of the prototype for real sales.

Three things changed from the proposal:

- **Household types.** The proposal had three: individual, family and shared home. The build has two, "Just me" and "Shared home". A family and a shared flat work in the same way in the system: both have several members, an invite code and one pantry. [TODO: the team confirms this reason]
- **Catalogue.** The proposal listed 50 generic essentials. The build has 53 branded products in 30 families, including snacks and drinks, because prices and pack sizes belong to real branded packs. Fresh produce, meat, eggs and bread are not in it. [TODO: confirm with Haitham]
- **Stores.** The proposal planned real partner stores in Alexandria. The build uses three fictional stores called A, B and C. Real partners are planned.
