# Dashboard (`/`)

Part of the [Accountable spec](../spec.md).

The landing page, and the showpiece: how sales are going at a glance. It's laid out on a 12-column grid with white panels:

1. **Headline figures**, a row of four tiles, each with its label, its figure in JetBrains Mono, and a small comparison line:
   - **Revenue won this month**, with the difference from last month ("$12,400 more than last month").
   - **Open pipeline**, the value of open deals and how many there are.
   - **Expected revenue**, the sum of expected revenue from open deals.
   - **Win rate**, over the last 12 months: deals won ÷ deals won or lost, by count.
2. **Revenue won** (line chart, 8 columns wide): revenue won per month for the last 12 months, ending with the current month. It has a Sea Green area under a dark Sea Green line, a dot on each month, and a tooltip with the month, revenue and number of deals.
3. **Open pipeline by stage** (4 columns wide): one horizontal bar split into the four open stages' colours by value, with a legend below it showing each stage's count, value and expected revenue.
4. **Deals won and lost** (bar chart, 6 columns wide): per month for the last 12 months, with Won bars in Sea Green and Lost bars in grey, side by side.
5. **Sales funnel** (6 columns wide): horizontal bars from New down to Won, centred so they narrow like a funnel, in stage colours. Each bar shows the value that reached that stage and the share of the first stage's value that it is. A deal counts towards every stage it's at or has gone past, over deals created in the last 12 months, excluding Lost. Each bar is therefore at least as wide as the next.
6. **Follow-ups** (6 columns wide): follow-ups that are overdue, due today or due in the next 7 days, grouped into Overdue (with a Raspberry count badge), Today and Next 7 days. Later follow-ups show only on their record's timeline. Each row shows a checkbox to mark it done, the description, the contact or deal it's for (linked), and the date. Ticking the box marks it done, and it leaves the list straight away with an "Undo" option shown for 5 seconds. If Undo fails, a message says so. If there are none: "No follow-ups due in the next 7 days."
7. **Recent activity** (6 columns wide): the 10 newest activities and stage changes. Each row shows a type icon, a short description, what it's for (linked), who added it (their name, or "Sample data"), and the time it happened, such as "2 hours ago" or "12 Mar".

**Charts:**
- Axes and gridlines are light grey, and labels use the muted text colour.
- Money on axes is abbreviated with its currency ("$40k"), and tooltips show the full amount ("$40,250").
- Each chart has a text alternative for screen readers listing its figures.
- In dark mode the charts follow the theme: axes and gridlines use a faint light line, labels use the dark muted text, and the series keep their stage and brand colours (lightened where needed), so the revenue line stays Sea Green.

Every figure is worked out from the live data, so marking a deal won or adding a follow-up changes the dashboard the next time it's shown. The figures count everyone's records, not just the signed-in person's.
