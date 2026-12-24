# Household consumption survey (design)

**Status: planned for Project II. Not launched, no replies.** Target: at least 100 households. Purpose: replace the v0 norms with Egyptian amounts, and estimate `k`.

## Notice at the top of the form
> This survey is anonymous. We do not ask for your name, phone number, email or address. It takes about 5 minutes. The answers are used only in a Data Science graduation project at Alexandria University. You can stop at any time.
>
> الاستبيان ده من غير أسماء. مش هنسألك عن اسمك أو رقمك أو إيميلك أو عنوانك. هياخد حوالي 5 دقايق، والإجابات هتستخدم في مشروع تخرج علوم بيانات بجامعة الإسكندرية بس. تقدر توقف في أي وقت.

## Part A: the home
1. Who lives in your home? One person / a family / friends or students sharing. (The app merges the last two; the survey keeps them apart so the merge can be checked.)
2. For each person: sex (male, female) and age group (child, teen, adult, older adult). The form shows the age limits of each group. [TODO: the team sets the limits; the app does not define them]
3. How many meals a day are usually eaten at home? 1 / 2 / 3
4. How often do you eat out or order ready meals? Never / sometimes / often

## Part B: products (repeat per product)
Ask about 12 to 15 products per person, chosen at random from the list, to keep the form short.
1. Do you buy it? Yes / no
2. Which pack size do you usually buy? (choices from the catalogue, plus "other")
3. How many packs do you buy in a month?
4. How long does one pack usually last? (days)

## Checks and use
- Questions B3 and B4 measure the same thing. Flag an answer when `packs x days` is far from 30.
- Daily rate of the home = pack size / days. Norms per age group and sex come from a regression of that rate on the number of members in each group.
- Keep 20% of homes aside to test the baseline against one average for everyone (RQ1).
- Within-home and between-home variation give an estimate of `k`. One survey answer per home cannot give the within-home part, so that part needs the pilot.

## Limits
Answers are recalled, not measured. An online form over-represents students and their families.
