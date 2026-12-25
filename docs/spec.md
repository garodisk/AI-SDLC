# Spec: Accountable

This spec describes Accountable as it stands today: what it's for, how it behaves, how it looks and how it's built. It's the authority on the product. When code and this spec disagree, one of them is wrong.

Every change has its own folder in `docs/changes/<branch name>/`, with an `intent.md` and a `plan.md`. A change updates this spec so it describes the product as it will be once the change is merged. Once merged, the change's folder is history, and this spec is what's true.

The look follows the brand skill (`.claude/skills/brand`), which takes priority over general design guidance.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

**Who uses it:** one salesperson at a small company that sells software and services to other businesses, using Accountable on their own computer every day. No other systems are involved.

**What it has:** five sections (Dashboard, Pipeline, Deals, Contacts and Organizations), four kinds of record (organizations, contacts, deals and activities), realistic sample data, one command to start and one to reset.

**What it doesn't have yet:** sign-in, user accounts or several users; sharing data between people or a record of who did what; a phone layout; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data; running anywhere but the one computer.

## Platform

- **Browser:** Google Chrome on a laptop or desktop screen at least 1280 pixels wide, in light or dark mode. Other browsers and narrower screens aren't tested.
- **Runs locally:** one documented command starts it, on Mac, Linux and Windows, and it needs no internet connection.
- **Keeps every change:** a change is still there after a browser refresh, and every time the app starts it shows every change made before.
- **Reset:** one documented command puts the sample data back, to start again from scratch. It leaves the saved light or dark choice alone.
- **Appearance:** a light and a dark mode, switched by a toggle on every page. Light is the default, and the chosen mode is saved, so it's the same the next time the app starts.

## Records

All records have an id and the times they were created and last updated. Dates are calendar dates in the computer's local time.

### Organization

A company we do business with. An organization has many contacts and many deals.

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Website | Optional. Shown as a link that opens in a new tab. `https://` is added if missing. |
| Industry | Optional, chosen from a fixed list: Software, Financial services, Healthcare, Retail, Manufacturing, Logistics, Education, Media, Professional services, Other. |
| Notes | Optional, free text. |

### Contact

A person we deal with. A lead is a contact with the Lead status, so there's no separate list of leads.

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Email | Optional. Must look like an email address. |
| Phone | Optional, free text. |
| Job title | Optional. |
| Organization | Optional. |
| Status | Required: Lead, Qualified or Customer. New contacts start as Lead. |

### Deal

A potential sale.

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Organization | Required. |
| Main contact | Optional, but a newly chosen contact must be a contact of the deal's organization. |
| Stage | Required: New, Qualified, Proposal, Negotiation, Won or Lost. |
| Value | Required, a whole number of US dollars, 0 or more. |
| Probability of close | A whole percentage from 0 to 100. Set from the stage unless set by hand (see below). |
| Close date | Required. The expected close date while the deal is open, the actual close date once it's Won or Lost. |
| Position | The card's place in its stage's column on the pipeline. Not shown in forms. |

**Main contact and organization:**

- The contact picker on a deal lists only that organization's contacts, and a deal can't be saved with a newly chosen contact from elsewhere.
- If a contact later moves to another organization, their existing deals keep them. Those deals can still be edited and moved without choosing a new contact, and the deal form keeps listing the deal's own contact.

**Usual probability by stage:**

| New | Qualified | Proposal | Negotiation | Won | Lost |
|---|---|---|---|---|---|
| 10% | 25% | 50% | 75% | 100% | 0% |

- A new deal takes its stage's usual probability unless one is typed in.
- When a deal's stage changes, by drag, menu or edit, it takes the new stage's usual probability, replacing any hand-set one.
- A probability set by hand on an open deal is kept until the stage changes.
- Won is always 100% and Lost always 0%. The probability field is locked for them, since a closed deal's probability is settled.

**Derived values:**

- **Open** means any stage except Won and Lost.
- **Expected revenue** of a deal is value × probability. Only open deals count towards expected revenue totals.
- A deal is **late** if it's open and its close date is before today.

**Moving to Won or Lost:** the close date becomes today. Moving to Won also changes the main contact's status to Customer if it isn't already.

**Moving out of Won or Lost:** only the stage and probability change. The close date and the contact's status stay as they are. If the close date is now in the past, the deal shows as late, which prompts the salesperson to set a new one.

### Activity

Something that happened, or needs to happen, with a contact or deal.

| Field | Rules |
|---|---|
| Type | Note, Call or Email for activities the user logs. Stage change for the entries the app writes. |
| Related to | Exactly one contact or one deal. |
| Description | Required for user-logged activities, up to 2,000 characters. |
| When | Required date and time. Defaults to now. It can be in the future, for a planned call. |
| Follow-up date | Optional date. |
| Done | Only for activities with a follow-up. Starts as not done. |

- A **stage-change entry** reads "Moved from Proposal to Negotiation". The app writes one whenever a deal's stage changes, including to Won or Lost. It can't be edited or deleted, and is removed only when its deal is deleted. It shows on the deal's timeline, on its main contact's timeline and in the dashboard's recent activity.
- A **follow-up** is an activity with a follow-up date that isn't done. It's **overdue** if its date is before today. It shows on the dashboard as a task until it's marked done.
- **Timelines** are newest first, by the activity's "when":
  - A deal's timeline shows its own activities and stage changes.
  - A contact's timeline shows their own activities, plus every activity and stage change on deals where they're the main contact. Each of the deal entries is labelled with the deal's name, linked to the deal.

## Deleting

Every delete asks first in a dialog. The dialog names the record, says exactly what will happen to linked records with counts, and has a Raspberry "Delete" button and a "Cancel" button. Focus starts on Cancel.

| Deleting | What happens to linked records | Example message |
|---|---|---|
| Organization | Its contacts stay, with no organization. Its deals are deleted, with their activities. | "Delete Northwind Labs? Its 3 deals and their 14 activities will also be deleted. Its 4 contacts will be kept, with no organization." |
| Contact | Their activities are deleted. Their deals stay, with no main contact. | "Delete Maya Chen? Their 6 activities will also be deleted. 2 deals will be kept, with no main contact." |
| Deal | Its activities and stage-change entries are deleted. | "Delete Analytics platform rollout? Its 9 activities will also be deleted." |
| Activity | Nothing else. | "Delete this call from 12 March?" |

When there are no linked records, the message says only "Delete {name}? This can't be undone." Messages say "their", not "her" or "his", since the app doesn't know anyone's pronouns.

After deleting from a record's own page, the app goes back to that section's table.

## Sections and screens

The look of every screen is drawn in `docs/mockups/4-chosen.html`, with screenshots beside it: the dashboard and app shell of mockup 1 (Midnight rail) with the pipeline of mockup 3 (Colour band). Where this spec and the mockup differ, this spec wins. The mockup is the reference for the look.

### App shell

- A fixed **sidebar** on the left, on a Midnight background. It's 232px wide when the window is 1440px or wider. Below that, it becomes a 72px icon rail with the same links, each with a tooltip and an accessible label. It contains:
  - The "Accountable" wordmark at the top.
  - Links to the five sections, with Lucide icons, in this order: Dashboard, Pipeline, Deals, Contacts, Organizations.
  - The current section has a Sea Green marker and Sea Green icon. Sidebar text is Sea Mist.
- A **main area** on the page background, with each page's title (H1) at the top left and its main action at the top right, such as "New deal".
- A **dark-mode toggle** sits in that top-right header slot on every page: beside the main action where there is one, and on its own on the Dashboard and the record pages. It's there too while a record is loading and when a record or a page doesn't exist, where it's the only thing in the header. It's an icon button labelled "Dark mode", showing a sun in light and a moon in dark, that switches the whole app between the two. It works by keyboard like any other control. The choice is saved on the backend, so it's the same in every browser on the computer. If the save fails, the app goes back to the mode it had and a message says so. On the Pipeline it sits in the band, after "New deal".
- The content fills the full width of the window, with 32px padding (24px when the sidebar is a rail). Nothing on any page scrolls sideways at 1280px or wider.
- **Routes:** `/` (dashboard), `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. The browser's Back button works throughout, and every page has its own URL that survives a refresh.
- Opening a record that doesn't exist shows a message such as "That deal doesn't exist."

### Dashboard (`/`)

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
7. **Recent activity** (6 columns wide): the 10 newest activities and stage changes. Each row shows a type icon, a short description, what it's for (linked), and the time it happened, such as "2 hours ago" or "12 Mar".

**Charts:**
- Axes and gridlines are light grey, and labels use the muted text colour.
- Money on axes is abbreviated with its currency ("$40k"), and tooltips show the full amount ("$40,250").
- Each chart has a text alternative for screen readers listing its figures.
- In dark mode the charts follow the theme: axes and gridlines use a faint light line, labels use the dark muted text, and the series keep their stage and brand colours (lightened where needed), so the revenue line stays Sea Green.

Every figure is worked out from the live data, so marking a deal won or adding a follow-up changes the dashboard the next time it's shown.

### Pipeline (`/pipeline`)

- **Header:** a Midnight band, rounded like a panel, with "Pipeline" in white, the search box, the "New deal" button and the dark-mode toggle. Below them, it has four figures in white JetBrains Mono, with Sea Mist labels and captions:
  - **Open value**, with the number of open deals.
  - **Expected revenue**.
  - **Late deals**, how many are past their expected close date.
  - **Won this month**, with how many deals.
- **Board:**
  - Six columns side by side (New, Qualified, Proposal, Negotiation, Won, Lost), sharing the full width equally. Won and Lost are full columns. The board never scrolls sideways.
  - At 1280px wide each column is about 180px.
  - The board fills the rest of the window's height, and each column scrolls up and down on its own when its cards don't fit.
  - Each column is a white panel with a 6px bar in its stage colour across the top.
- **Column header:**
  - The stage name and the number of deals.
  - For open stages, the column's total value with its expected revenue on the line below.
  - For Won and Lost, the total value and "All time", since they have no expected revenue.
  - A "+" button that opens the new deal form with that stage already chosen.
- **Card** (flat, `#F4F7F8` on the white column, rounded 10px, no shadow until it's picked up):
  - The deal name (semibold) and organization name (muted).
  - The value (JetBrains Mono) and probability.
  - The close date, and the main contact's initials in a small rounded square.
  - A **late** card is tinted pink (`#FCE8ED`). It has a "Late" tag in white on `#A52F4C`, and its close date is in `#A52F4C`. That pairing is 5.76:1, which passes AA.
  - Clicking a card opens the deal's page.
  - Each card has a "⋯" menu with "Move to stage" options, Edit and Delete, so moving a deal never depends on a mouse. "Move to stage" puts the card at the top of the target column.
- **Dragging:**
  - A card can be dropped anywhere in any column, including higher or lower in its own column. It stays exactly where it was dropped, including after a refresh.
  - While dragging, the card lifts with a bigger shadow, and a gap opens where it will land. The drag aims by the pointer.
  - By keyboard, Space picks a card up, the up and down arrows move it within its column, the left and right arrows move it to the previous or next stage, and Space drops it. Screen readers hear the column and position the card would land at.
  - The move shows at once (an optimistic update), and the column and board totals change straight away.
  - If saving fails, the card goes back to where it was (unless another move is still saving), an error message explains what happened, and the board is fetched again. Once every move in flight has answered, the board is fetched again.
- **Moving to a new stage** applies the stage rules: the stage's probability and the stage-change entry, and for Won or Lost the close date, and for Won the contact becoming a customer.
- **Order within a column:** a card dropped in a column takes the position it was dropped at. A new deal goes to the top of its column.

### Deals (`/deals`)

The potential sales.

- **Table columns:** Name, Organization, Main contact, Stage (chip), Value, Probability, Expected revenue, Close date.
- The default sort is by close date, soonest first. Stages sort in pipeline order.
- The search also matches the stage and close date as shown, such as "Negotiation" or "12 Mar 2026".
- A **late** deal's row shows a Raspberry "Late" tag next to its close date, which is in the Raspberry text shade.
- Above the table there's a **stage filter**, each with its count: All, Open (the default), Won, Lost. The chosen filter is kept in the URL.
- **Deal page** (`/deals/:id`):
  - **Header:** the deal name, its stage chip and Late tag, plus Edit and Delete buttons.
  - **Details panel:** organization (linked), main contact (linked), value, probability, expected revenue and close date.
  - **Stage control:** a stepper showing the six stages. Clicking one changes the stage.
  - **Timeline panel:** the "Log activity" form at the top and the timeline below.

### Contacts (`/contacts`)

The people we deal with, including leads and customers.

- **Table columns:** Name, Organization, Job title, Email, Phone, Status (chip).
- The default sort is by name.
- Above the table there's a **status filter** of segmented buttons, each with its count: All, Lead, Qualified, Customer.
- **Contact page** (`/contacts/:id`):
  - **Header:** the name and status chip, plus Edit and Delete buttons.
  - **Details panel:** organization (linked), job title, email (a `mailto:` link), phone.
  - **Deals panel:** the deals where they're the main contact.
  - **Timeline panel:** "Log activity" and the timeline, including their deals' activities (see [Activity](#activity)).

### Organizations (`/organizations`)

The companies we do business with.

- **Table columns:** Name, Industry, Website, Contacts (count), Open deals (count), Open value.
- The default sort is by name.
- **Organization page** (`/organizations/:id`):
  - **Header:** the name, plus Edit and Delete buttons.
  - **Details panel:** website, industry, notes.
  - **Contacts panel:** with its own "Add contact" button, which presets the organization.
  - **Deals panel:** with "Add deal", which presets the organization. It lists open deals first, then closed ones.

### What every table does

- **Search box:**
  - It filters rows as you type, matching any text column, regardless of case.
  - It shows "No matches for "acme"" with a "Clear search" button when nothing matches.
- **Sorting:**
  - Clicking a column heading sorts by it. Clicking again reverses the order, shown by an arrow in the heading.
  - Numbers and dates sort as numbers and dates, not as text.
- **Rows:**
  - Clicking a row opens the record's page.
  - Each row ends with Edit (pencil) and Delete (bin) icon buttons, each with an accessible label.
- **Add:** the page's main button ("New organization", "New contact", "New deal") opens the form. That's how a new deal, a new lead or a new customer is added.
- **Size:** there's no paging. All rows show, and the table header stays in view while scrolling.

### Forms

- **Layout:** adding and editing happen in a dialog over the page. It has a title ("New deal", "Edit deal"), labelled fields, and "Save" (primary) and "Cancel" buttons.
- **Validation:**
  - Required fields are marked.
  - Mistakes are shown under the field when Save is pressed, in the Raspberry text shade, with an icon. Colour is never the only signal.
  - A save the server refuses shows the server's message.
- **Pickers:**
  - Organization and contact pickers are searchable dropdowns.
  - The deal form's contact picker lists only the chosen organization's contacts (and the deal's own contact, if it has moved organization).
- **Deal form:** changing the stage refills the probability with the new stage's usual one. A new deal's close date defaults to 30 days from today.
- **After saving:**
  - The dialog closes, the table or page updates, and a short message confirms it ("Deal saved").
  - Saving a new record from a table leaves you on the table, with the new row briefly highlighted.
- **Keys:** Escape cancels, and Enter in a single-line field saves.
- The date and time fields use Chrome's own pickers, so they follow the computer's date format.

### Log activity

- **Form:** on contact and deal pages, above the timeline:
  - A type choice (Note, Call, Email), shown as segmented buttons with icons.
  - A description box.
  - "When", which means now until it's changed: an untouched field keeps up with the clock and logs the moment Log is pressed.
  - An optional follow-up date.
  - A "Log" button.
- **Timeline entries** show:
  - A type icon in a soft colour circle: Note in Marigold, Call in Sea Green, Email in Cerulean, Stage change in Midnight.
  - The description and the time.
  - The follow-up date with a "Done" checkbox. Overdue ones are in the Raspberry text shade.
  - Edit and Delete in a "⋯" menu, for user-logged activities only. Editing happens in a dialog.

## Look and feel

Designed for a laptop or desktop screen, in a light and a dark mode. Light is the default and looks exactly as it did before this change; everything below describes it. Dark mode keeps the same layout, type, spacing and shapes, and changes only the surfaces and the text shades, following the brand's dark palette. The colours live in one place as tokens, so switching mode swaps their values with no per-screen overrides.

### Fonts

- **Instrument Sans** for all UI text and headings.
- **JetBrains Mono** for money, percentages, counts in tiles and dates in tables, with tabular figures so columns line up.
- **Instrument Serif** only for the occasional accent, such as the empty-state line on the dashboard.
- All three are bundled with the app, not loaded from Google Fonts, so it works offline.

| Use | Size / weight |
|---|---|
| Page title (H1) | 28px / 600 |
| Panel title (H2) | 16px / 600 |
| Body, table cells | 14px / 400 |
| Small labels, chips | 12px / 500 |
| Headline figure | 32px / 500, JetBrains Mono |

### Colour

Several brand colours fail WCAG AA as text, or with white text on them. So brand colours are used as fills, and each has a darker text shade for text, icons, chart lines, focus rings, and any fill that carries white text. Every text pairing is at least 4.5:1.

| Token | Fill | Text shade | Used for |
|---|---|---|---|
| Sea Green | `#06D6A0` (Midnight text) | `#037C5C` | Primary buttons, Won, Call, active nav, revenue line |
| Marigold | `#FFC145` (Midnight text) | `#896825` | Qualified, Note |
| Coral | `#F78C6B` (Midnight text) | `#A05A45` | Proposal |
| Cerulean | `#118AB2`, Midnight text only on light tints | `#0E7699` (white text) | New, Email, links, information |
| Raspberry | `#EF476F`, Midnight text only on light tints | `#C33A5B` (white text) | Late, overdue, delete, errors |
| Late card | `#FCE8ED` | `#A52F4C` | Late cards on the pipeline, with their date and Late tag |
| Midnight | `#073B4C` | — | Body text, Negotiation, sidebar |
| Sea Mist | `#CDD8DB` | — | Text on the sidebar |
| Grey | `#B7C5CA` (Midnight text) | — | Lost |
| Muted text | — | `#4E6A74` | Secondary text, captions, axis labels |
| Page | `#F0F4F5` | — | Page background |
| Panel | `#FFFFFF` | — | Panels, cards, tables, dialogs |

- **Stage colours:** New is Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost Grey.
- **Raspberry always means "needs attention":** it's kept for late deals, overdue follow-ups, errors and delete actions, which is why Lost is grey.
- **Status colours:** Lead is Cerulean, Qualified Marigold, Customer Sea Green.
- **Chips** use a light tint of the colour (about 18%) with Midnight text and a solid colour dot, so they pass contrast whatever the colour.
- **Buttons:**
  - Primary buttons are Sea Green with Midnight text.
  - Secondary buttons are white with Midnight text and a soft shadow.
  - The destructive button is Raspberry text shade with white text.

**Dark mode** keeps every colour's meaning and swaps the surfaces and text shades, following the brand. The page background is `#04232E`, panels and cards are near-black (`#06171E`, a little darker than the page, since a shadow can't separate surfaces on a dark screen), and the body ink is Sea Mist `#CDD8DB`. The brand fills are unchanged, so each stage keeps its colour, with one exception: Midnight, the Negotiation fill, would all but disappear on the near-black panel, so as a bar or a dot it's lightened to `#4F7F8F`. What changes is the text shade, lightened on dark so every pairing still meets WCAG AA. Sea Green `#06D6A0` and Marigold `#FFC145` are bright enough to be their own text on dark; Coral, Cerulean and Raspberry are lightened for text, links and focus rings. A fill that carries text (the delete button, the Late tag, the overdue badge, an error toast and a ticked checkbox) uses the lightened shade with dark text (`#04232E`), since white text would fail AA on it. The sidebar and the pipeline band take the panel colour, so they stay the darkest surfaces as Midnight is on light. Tooltips, toasts and chart tooltips stay Midnight, which is lighter than the panels they float over, and menus and lists that open over the page sit on a raised surface. Dialogs, menus, popovers, tooltips and toasts are built on the same tokens, so they switch with the mode, and the charts follow it too.

| Token | Dark surface / fill | Dark text | Used for |
|---|---|---|---|
| Page | `#04232E` | — | Page background |
| Panel | `#06171E` | — | Panels, tables, dialogs, the sidebar and the pipeline band |
| Card | `#0C2A36` | — | Pipeline cards and inset areas, such as the log form (hover `#17394A`) |
| Raised | `#0E2E3B` | — | Menus and lists that open over the page |
| Field | `#04232E` | — | Inputs, with a `#35535F` outline |
| Line | `#1A3844` | — | Table dividers, chart gridlines and axes |
| Row hover | `#0A2430` | — | Table row hover |
| Ink | — | Sea Mist `#CDD8DB` | Body text |
| Sea Green | `#06D6A0` | `#06D6A0` | Primary, Won, Call, active nav, revenue line |
| Marigold | `#FFC145` | `#FFC145` | Qualified, Note |
| Coral | `#F78C6B` | `#F89B7E` | Proposal |
| Cerulean | `#118AB2` | `#4FB3D4` | New, Email, links, information, focus ring |
| Raspberry | `#EF476F` | `#F2778F` | Late, overdue, delete, errors |
| Late card | `#3A1620` | `#F2778F` | Late cards, with their date and Late tag |
| Muted text | — | `#8FA3AA` | Secondary text, captions, axis labels |
| Grey | `#B7C5CA` | — | Lost |
| Midnight (as a fill) | `#4F7F8F` | — | Negotiation and Stage change bars and dots |

These dark text shades are each checked against their surface for AA by a unit test that reads the token file, as the light shades were, and every bar and dot is checked for 3:1 against the panel. Light mode's values above are unchanged.

### Surfaces and shape

- **Panels and cards:** white and rounded (12px for panels, 10px for cards, 8px for buttons and inputs), with no outline. A soft shadow (`0 1px 2px rgb(7 59 76 / 6%), 0 4px 12px rgb(7 59 76 / 6%)`) separates them from the page. In dark mode the soft shadow barely shows, so a panel is told apart by its near-black surface against the slightly lighter page, with the radii and the no-outline rule unchanged.
- **Things the brand rules out:** no border on one edge of a panel, no single-line rule across the top of the page, and gradients only for the chart area fill.
- **Spacing:** on a 4px grid. Panels have 24px padding, and the grid has a 24px gap.
- **Table rows:** 44px tall, divided by very light lines (`#E2E9EB`), with a hover tint of `#F6F9FA`. In dark mode the divider lines and the hover tint use dark equivalents of these.

### Language

- **Tone:** plain business English, short labels and no exclamation marks. "New deal", not "Create a new opportunity".
- **Money** always has its currency: `$48,500`. Table headings say "Value (USD)" once, and amounts show `$` throughout.
- **Dates:** "12 Mar 2026" in tables, and "12 Mar" or relative times ("2 hours ago") in activity lists.
- **Empty states** say what's missing and offer the action: "No deals at this stage. Add a deal."

### Accessibility

- **Keyboard:** everything works by keyboard alone. That includes moving deals between stages (by keyboard drag or the "Move to stage" menu), the dialogs, the follow-up checkboxes, the table sorting and the dark-mode toggle.
- **Focus:** always visible, as a 2px Cerulean text-shade ring with a 2px offset. In dark mode the ring uses the lightened Cerulean, so it stays visible on dark.
- **Dialogs** trap focus and return it to the button that opened them. A dialog opened from a "⋯" menu returns focus to the "⋯" button.
- **Labels:** icon buttons have accessible labels, form fields have labels, and errors are linked to their fields.
- **Colour is never the only signal:** late deals say "Late", overdue follow-ups say "Overdue", and chips have text.
- **Contrast:** all text meets WCAG AA (4.5:1, or 3:1 for text 24px or larger), in both light and dark mode.

## Sample data

Accountable comes with realistic sample data, so every screen looks alive the first time it starts. It's the data of a small B2B software and services company, with buyers such as CTOs, heads of operations and founders.

The seed makes it fresh, with a fixed random seed so it's the same each time, and every date relative to the day it runs. So "due soon", "overdue" and "running late" are true on that day, and running the reset command brings them back in line.

- **About 20 organizations** across the industries above, with believable names, websites and notes.
- **About 60 contacts:**
  - Two to five per organization, plus a few with no organization.
  - Job titles such as CTO, VP Engineering, Head of Operations, Founder, Procurement Manager and IT Director.
  - A mix of statuses: about 25 leads, 15 qualified and 20 customers.
- **About 45 deals:**
  - Worth $5,000 to $150,000, with names like "Analytics platform rollout" or "Support retainer 2026".
  - About 15 open across the four open stages, 3 to 4 of them late.
  - About 20 won and 10 lost, spread over the last 12 months, so every month of the charts has data.
  - Every customer has at least one won deal.
- **About 120 activities:**
  - Notes, calls and emails over the past months.
  - A stage-change entry for each stage a deal has been through.
  - About 10 open follow-ups: 3 overdue, 2 due today and the rest in the next 7 days, plus a few already done.
- Organizations and contacts are dated before their deals.

## Technical design

This follows `docs/TECH_STACK.md`.

### Structure

- **`backend/`:** a FastAPI app with SQLAlchemy Core tables (no raw SQL), keeping its data in one SQLite file, `data/accountable.db`, which git ignores. When the database is new, it's created and filled with the sample data. Alembic migrations in `backend/migrations/` change the tables, so the user's data survives upgrades.
  - One module per kind of record (`organizations.py`, `contacts.py`, `deals.py`, `activities.py`), plus `stages.py` (the stage rules), `pipeline.py` (the board and moves), `dashboard.py`, `settings.py` (stored preferences, such as the theme) and `seed.py`.
  - Routers in `backend/app/routers/` only handle HTTP. They open a transaction, call a module, and turn "not found" and rule errors into 404, 409 and 422.
- **`frontend/`:** React with TypeScript and Vite, served on its own port, with Vite proxying `/api` to the backend.
  - One API file per area in `frontend/src/api/`, holding its types, query keys and TanStack Query hooks.
  - The API types are generated from the backend's OpenAPI description by `npm run api:types`, and a backend test fails if they're out of date.
  - Pages are in `frontend/src/pages/<section>/`, shared components in `frontend/src/components/`, and logic such as formatting, stages, follow-up grouping, the board's optimistic move and the theme (reading and setting the mode, applying it to the document root) in `frontend/src/lib/`. The colours are CSS custom properties on the document root, and a `data-theme` attribute of `light` or `dark` selects the set, so a change of mode swaps the token values with no per-screen overrides. A settings API file loads the stored mode and saves a change, and the last mode is cached in the browser so the right theme shows on first paint, before the backend answers.
- **`e2e/`:** Playwright tests in Google Chrome, which start their own API and web servers on ports 8100 and 5174 with their own database.
- **Root `package.json`:**
  - `npm run dev` starts both.
  - `npm test` runs pytest, then tsc and Vitest, then Playwright, carrying on after a failure, and exits with 1 if any failed.
  - `npm run seed` resets the data to the sample data.
  - `npm run api:types` regenerates the frontend's API types.

### Libraries

- **TanStack Table** for the tables.
- **Recharts** for the charts.
- **dnd-kit** for the pipeline, with keyboard support.
- **React Router** for the routes.
- **TanStack Query** for loading data and optimistic updates.
- **Radix UI** primitives for dialogs, menus, popovers, tooltips and toasts, which handle accessibility.
- **cmdk** for the searchable pickers.
- **React Hook Form** and **Zod** for forms and their validation.
- **date-fns** for relative times.
- **Lucide** for icons.
- **`@fontsource`** for the bundled fonts.

### API

JSON over `/api`. Errors return a status code with `{ "detail": "message" }`, and the message is shown to the user.

| Method and path | Does |
|---|---|
| `GET /api/organizations` | Rows with contact count, open deal count and open value. |
| `POST /api/organizations`, `GET/PUT/DELETE /api/organizations/{id}` | One organization. GET includes its contacts and deals. |
| `GET /api/organizations/{id}/delete-impact` | The counts the delete dialog shows. The same exists for contacts and deals. |
| `GET /api/contacts?status=` | Rows with the organization name, optionally filtered by status. |
| `POST /api/contacts`, `GET/PUT/DELETE /api/contacts/{id}` | One contact. GET includes their organization, deals and timeline. |
| `GET /api/deals?filter=open\|won\|lost\|all` | Rows with names, expected revenue and whether they're late. The filter defaults to open. The Deals page loads `all` and filters in the browser. |
| `POST /api/deals`, `GET/PUT/DELETE /api/deals/{id}` | One deal. GET includes its organization, contact and timeline. PUT keeps a probability only if the request includes one. |
| `POST /api/deals/{id}/move` | `{ stage, index }`: puts the card at `index` (from 0 at the top) in the stage's column, applying the stage rules, and returns the board. |
| `GET /api/pipeline` | The deals by stage in position order, with each column's and the board's totals. |
| `GET /api/activities` | Every activity and stage-change entry, newest first. |
| `POST /api/activities`, `PUT/DELETE /api/activities/{id}` | One activity. Stage-change entries answer 409 to PUT and DELETE. |
| `POST /api/activities/{id}/done` | `{ done }`: marks a follow-up done or not done, which also powers Undo. |
| `GET /api/dashboard` | Every dashboard figure, worked out on the server from the data. |
| `GET /api/settings` | The stored preferences, including the theme (`light` or `dark`). |
| `PUT /api/settings` | Updates a preference, such as the theme. |
| `GET /api/health` | Answers when the API is up. |

The server works out lateness, overdue follow-ups and expected revenue, so each has one definition. The frontend repeats lateness only to redraw a card the moment it moves.

The **stage rules** are in one place on the server, `stages.py`: probability, close date, contact status and the stage-change entry. They apply whether the stage changes by a move or by an edit, and they happen in one database transaction. A move renumbers the affected columns from 0 in the same transaction.

The usual probabilities are kept in both Python and TypeScript, and a test on each side pins them to this spec's numbers.

### Data

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, timestamps |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `organization_id` → organizations ON DELETE SET NULL, `status`, timestamps |
| `deals` | `id`, `name`, `organization_id` → organizations NOT NULL ON DELETE CASCADE, `contact_id` → contacts ON DELETE SET NULL, `stage`, `value` (whole dollars), `probability`, `close_date`, `position`, timestamps |
| `activities` | `id`, `type` (note, call, email, stage_change), `contact_id` → contacts ON DELETE CASCADE, `deal_id` → deals ON DELETE CASCADE, `description`, `occurred_at`, `follow_up_date`, `done`, timestamps. Exactly one of `contact_id` and `deal_id` is set. |
| `settings` | `key`, `value`, timestamps. One row per preference; the theme is stored under the `key` `theme`, with `value` `light` or `dark`. A migration adds the table, and a new database starts with the theme `light`. |

The foreign keys carry out the delete rules, with foreign keys turned on for every SQLite connection.

## Quality

These hold for the whole product, and every change keeps them true:

- **Speed:** with the sample data, every screen loads, and every action completes, in under a second. Every API request takes well under 100ms.
- **Accessibility:** everything can be done with a keyboard alone, focus is always visible, and text meets WCAG AA contrast (see [Accessibility](#accessibility)).
- **No errors:** using every screen and action in Chrome logs no errors in the browser's console, apart from the 404 Chrome logs when a record doesn't exist. The end-to-end tests fail on any other console error.
- **Tests:** pytest covers the backend rules (stage probabilities, the Won and Lost effects, moves, deletes and their effects, timelines, the dashboard figures, the sample data, validation, migrations, the settings read and write, and the API types). Vitest covers frontend logic and components (formatting, stages, follow-up grouping, the optimistic move and moves in flight, the table, the delete dialog, returning focus, the deal form, follow-ups, the theme toggle, the colour tokens' contrast, and that no colour sits outside the tokens). The Playwright tests cover each section's add, search, sort, edit and delete, dragging between and within columns with a refresh after, logging and completing follow-ups, the dashboard updating after a win, the reset command, layout at 1280 and 1440 pixels, switching to dark mode and back with the choice kept after a reload, keyboard reach and speed.
- **Hands-on:** a change that touches the screens is used in a real browser, the way a salesperson would, before it's called done. Passing tests is necessary, but it isn't enough.
- **Daily use:** the person it's built for would really use it every day to track their own sales.
