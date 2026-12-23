# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design. The intent says what we're building and why. This document says exactly how it behaves and how it looks. The look follows the brand skill (`.claude/skills/brand`), which takes priority over general design guidance.

## Concerns

Each concern came with a proposed answer, and all of them were agreed on 23 Dec 2026. The rest of this spec follows these answers.

1. **The brand's colours fail WCAG AA in places, which success criterion 10 requires.** White text on Cerulean is 3.96:1 and on Raspberry 3.62:1, below the 4.5:1 AA needs for normal text. As text on white, Sea Green (1.89:1), Marigold (1.62:1) and Coral (2.35:1) are unreadable, and as chart lines they're below the 3:1 that graphics need. **Agreed:** keep the brand colours for fills, and add a darker "text shade" of each (see [Colour](#colour)) for text, icons, chart lines and any fill that carries white text. Every pairing in this spec has been checked against AA.
2. **There are six stages but five brand colours, and Raspberry is also the alert colour.** If Lost were Raspberry, it would look like the "late" warning. **Agreed:** New is Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, and Lost a neutral grey. Raspberry is kept for late deals, overdue follow-ups and delete actions, so it always means "needs attention".
3. **The brand's fonts come from Google Fonts, but the app must work without an internet connection.** **Agreed:** bundle the three fonts with the app (the `@fontsource` npm packages) rather than loading them from Google.
4. **Moving a deal back out of Won or Lost isn't covered by the intent.** **Agreed:** the deal takes the new stage's probability as usual, and its close date and its contact's status stay as they are. A past close date then shows the deal as late, which prompts the salesperson to set a new one.
5. **Can a Won or Lost deal have a hand-set probability?** The intent keeps a hand-set probability until the stage changes, but a closed deal's probability is settled. **Agreed:** Won is always 100% and Lost always 0%, and the probability field is locked for closed deals. Hand-set probabilities apply only to open deals.
6. **Stage-change entries in a timeline need rules.** **Agreed:** they're written by the app, can't be edited or deleted, and are removed only when their deal is deleted. Each shows on the deal's timeline, on its main contact's timeline (as all deal activities do) and in the dashboard's recent activity.
7. **"Coming up" needs a time window.** **Agreed:** the dashboard shows follow-ups that are overdue, due today, or due in the next 7 days. Later follow-ups show only on their record's timeline.
8. **Should a deal's main contact belong to the deal's organization?** **Agreed:** yes. The contact picker on a deal lists only that organization's contacts, and the deal can't be saved with a contact from elsewhere. If a contact moves to another organization later, their existing deals keep them.
9. **"How much value reaches each stage" can be read two ways.** **Agreed:** the funnel counts every deal that is at a stage or has gone past it, over deals created in the last 12 months, excluding Lost. Each bar is therefore at least as wide as the next, which is what makes it a funnel. Open deals by their current stage are shown separately, on the pipeline board and in a stage bar on the dashboard.
10. **Dragging cards isn't possible by keyboard alone.** **Agreed:** use a drag-and-drop library with keyboard support (dnd-kit), and also give each card a "Move to stage" menu, so moving a deal never depends on a mouse.
11. **Success criterion 11 ("would really use it every day") can't be tested automatically.** **Agreed:** you judge it at the end of the Test stage, after the hands-on walkthrough in criterion 8. Anything that stops you using it daily goes into `docs/STATUS.md` as a known issue or next step.

## Chosen design

From the three mockups in `docs/mockups/`, the design combines two of them. It's drawn as `docs/mockups/4-chosen.html`, with screenshots beside it. On 23 Dec 2026 you chose:

- **The dashboard and app shell of mockup 1 (Midnight rail).** It has the Midnight sidebar, four headline tiles, the revenue chart beside the stage list, the horizontal funnel, and the follow-ups and recent activity panels.
- **The pipeline of mockup 3 (Colour band).** It has a Midnight band of headline figures, white columns topped by a stage colour bar, flat cards, and late cards tinted pink.

**Why:**
- You liked mockup 1's dashboard best.
- You preferred mockup 3's pipeline.
- You don't want the board to scroll sideways.
- You want every page to use the full width of the Chrome window, left to right.

**What that changes from the original spec:**
- **Full width:** the content is no longer capped at 1440px.
- **Sidebar:** below 1440px it shrinks to an icon rail, so all six pipeline columns fit on a 1280px screen.

Where this spec and the mockup differ, this spec wins. The mockup is the reference for the look.

## Scope

In the MVP: the five sections, the four kinds of record and the behaviour described below, sample data, one command to start and one to reset.

Not in the MVP, as the intent says: sign-in, user accounts or several users; dark mode or a phone layout; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data. Sharing data between people, a record of who did what, and making the app available beyond one computer are left for later intents.

**Platform:** Google Chrome on a laptop or desktop at least 1280 pixels wide, in light mode. It runs locally, with no internet connection needed.

## Records

All records have an id and the times they were created and last updated. Dates are calendar dates in the computer's local time.

### Organization

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Website | Optional. Shown as a link that opens in a new tab. `https://` is added if missing. |
| Industry | Optional, chosen from a fixed list: Software, Financial services, Healthcare, Retail, Manufacturing, Logistics, Education, Media, Professional services, Other. |
| Notes | Optional, free text. |

An organization has many contacts and many deals.

### Contact

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Email | Optional. Must look like an email address. |
| Phone | Optional, free text. |
| Job title | Optional. |
| Organization | Optional. |
| Status | Required: Lead, Qualified or Customer. New contacts start as Lead. |

### Deal

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Organization | Required. |
| Main contact | Optional, but if set, it must be a contact of the deal's organization. |
| Stage | Required: New, Qualified, Proposal, Negotiation, Won or Lost. |
| Value | Required, a whole number of US dollars, 0 or more. |
| Probability of close | A whole percentage from 0 to 100. Set from the stage unless set by hand (see below). |
| Close date | Required. The expected close date while the deal is open, the actual close date once it's Won or Lost. |
| Position | The card's place in its stage's column on the pipeline. Not shown in forms. |

**Usual probability by stage:**

| New | Qualified | Proposal | Negotiation | Won | Lost |
|---|---|---|---|---|---|
| 10% | 25% | 50% | 75% | 100% | 0% |

- A new deal takes its stage's usual probability unless one is typed in.
- When a deal's stage changes, by drag or by edit, it takes the new stage's usual probability, replacing any hand-set one.
- A probability set by hand on an open deal is kept until the stage changes.
- Won is always 100% and Lost always 0%. The field is locked for them.

**Derived values:**

- **Open** means any stage except Won and Lost.
- **Expected revenue** of a deal is value × probability. Only open deals count towards expected revenue totals.
- A deal is **late** if it's open and its close date is before today.

**Moving to Won or Lost:** the close date becomes today. Moving to Won also changes the main contact's status to Customer if it isn't already. Moving a deal out of Won or Lost changes only its stage and probability (concern 4).

### Activity

| Field | Rules |
|---|---|
| Type | Note, Call or Email for activities the user logs. Stage change for the entries the app writes. |
| Related to | Exactly one contact or one deal. |
| Description | Required for user-logged activities, up to 2,000 characters. |
| When | Required date and time. Defaults to now. It can be in the future, for a planned call. |
| Follow-up date | Optional date. |
| Done | Only for activities with a follow-up. Starts as not done. |

- A **stage-change entry** reads "Moved from Proposal to Negotiation". The app writes it whenever a deal's stage changes, and it can't be edited or deleted (concern 6).
- A **follow-up** is an activity with a follow-up date that isn't done. It's **overdue** if its date is before today.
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

### App shell

- A fixed **sidebar** on the left, on a Midnight background. It's 232px wide when the window is 1440px or wider. Below that, it becomes a 72px icon rail with the same links, each with a tooltip and an accessible label. It contains:
  - The "Accountable" wordmark at the top.
  - Links to the five sections, with Lucide icons, in this order: Dashboard, Pipeline, Deals, Contacts, Organizations.
  - The current section has a Sea Green marker and Sea Green icon. Sidebar text is Sea Mist.
- A **main area** on the page background, with each page's title (H1) at the top left and its main action at the top right, such as "New deal".
- The content fills the full width of the window, with 32px padding (24px when the sidebar is a rail). Nothing on any page scrolls sideways at 1280px or wider.
- **Routes:** `/` (dashboard), `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`. The browser's Back button works throughout, and every page has its own URL that survives a refresh.

### Dashboard (`/`)

The landing page, and the showpiece. It's laid out on a 12-column grid with white panels:

1. **Headline figures**, a row of four tiles, each with its label, its figure in JetBrains Mono, and a small comparison line:
   - **Revenue won this month**, with the difference from last month ("$12,400 more than last month").
   - **Open pipeline**, the value of open deals and how many there are.
   - **Expected revenue**, the sum of expected revenue from open deals.
   - **Win rate**, over the last 12 months: deals won ÷ deals won or lost, by count.
2. **Revenue won** (line chart, 8 columns wide): revenue won per month for the last 12 months, ending with the current month. It has a Sea Green area under a dark Sea Green line, a dot on each month, and a tooltip with the month, revenue and number of deals.
3. **Open pipeline by stage** (4 columns wide): one horizontal bar split into the four open stages' colours by value, with a legend below it showing each stage's count, value and expected revenue.
4. **Deals won and lost** (bar chart, 6 columns wide): per month for the last 12 months, with Won bars in Sea Green and Lost bars in grey, side by side.
5. **Sales funnel** (6 columns wide): horizontal bars from New down to Won, centred so they narrow like a funnel. Each bar shows the value that reached that stage (concern 9) and the share of the first stage's value that it is. The bars are in stage colours.
6. **Follow-ups** (6 columns wide): grouped into Overdue (with a Raspberry count badge), Today and Next 7 days. Each row shows a checkbox to mark it done, the description, the contact or deal it's for (linked), and the date. Ticking the box marks it done, and it leaves the list straight away with an "Undo" option shown for 5 seconds. If there are none: "No follow-ups due in the next 7 days."
7. **Recent activity** (6 columns wide): the 10 newest activities and stage changes. Each row shows a type icon, a short description, what it's for (linked), and the time it happened, such as "2 hours ago" or "12 Mar".

**Charts:**
- Axes and gridlines are light grey, and labels use the muted text colour.
- Money on axes is abbreviated with its currency ("$40k"), and tooltips show the full amount ("$40,250").
- Each chart has a text alternative for screen readers listing its figures.

Every figure is worked out from the live data, so marking a deal won or adding a follow-up changes the dashboard the next time it's shown.

### Pipeline (`/pipeline`)

- **Header:** a Midnight band, rounded like a panel, with "Pipeline" in white, the search box and the "New deal" button. Below them, it has four figures in white JetBrains Mono, with Sea Mist labels and captions:
  - **Open value**, with the number of open deals.
  - **Expected revenue**.
  - **Late deals**, how many are past their expected close date.
  - **Won this month**, with how many deals.
- **Board:**
  - Six columns side by side (New, Qualified, Proposal, Negotiation, Won, Lost), sharing the full width equally. The board never scrolls sideways.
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
  - Each card has a "⋯" menu with "Move to stage" options, Edit and Delete, so everything can be done by keyboard (concern 10).
- **Dragging:**
  - A card can be dropped anywhere in any column, including higher or lower in its own column. It stays exactly where it was dropped, including after a refresh.
  - While dragging, the card lifts with a bigger shadow, and a gap opens where it will land.
  - The move shows at once (an optimistic update), and the column and board totals change straight away.
  - If saving fails, the card goes back to where it was and an error message explains what happened.
- **Moving to a new stage** applies the stage's probability, and writes the stage-change entry. A move to Won or Lost also sets the close date, and a move to Won makes the contact a customer.
- **Order within a column:** a card dropped in a column takes the position it was dropped at. A new deal goes to the top of its column.

### Deals (`/deals`)

- **Table columns:** Name, Organization, Main contact, Stage (chip), Value, Probability, Expected revenue, Close date.
- The default sort is by close date, soonest first.
- A **late** deal's row shows a Raspberry "Late" tag next to its close date, which is in the Raspberry text shade.
- Above the table there's a **stage filter**: All, Open (the default), Won, Lost.
- **Deal page** (`/deals/:id`):
  - **Header:** the deal name, its stage chip and Late tag, plus Edit and Delete buttons.
  - **Details panel:** organization (linked), main contact (linked), value, probability, expected revenue and close date.
  - **Stage control:** a stepper showing the six stages. Clicking one changes the stage.
  - **Timeline panel:** the "Log activity" form at the top and the timeline below.

### Contacts (`/contacts`)

- **Table columns:** Name, Organization, Job title, Email, Phone, Status (chip).
- The default sort is by name.
- Above the table there's a **status filter** of segmented buttons, each with its count: All, Lead, Qualified, Customer.
- **Contact page** (`/contacts/:id`):
  - **Header:** the name and status chip, plus Edit and Delete buttons.
  - **Details panel:** organization (linked), job title, email (a `mailto:` link), phone.
  - **Deals panel:** the deals where they're the main contact.
  - **Timeline panel:** "Log activity" and the timeline, including their deals' activities (see [Activity](#activity)).

### Organizations (`/organizations`)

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
- **Add:** the page's main button ("New organization", "New contact", "New deal") opens the form.
- **Size:** no paging is needed at this size. All rows show, and the table header stays in view while scrolling.

### Forms

- **Layout:** adding and editing happen in a dialog over the page. It has a title ("New deal", "Edit deal"), labelled fields, and "Save" (primary) and "Cancel" buttons.
- **Validation:**
  - Required fields are marked.
  - Mistakes are shown under the field when Save is pressed, in the Raspberry text shade, with an icon. Colour is never the only signal.
- **Pickers:**
  - Organization and contact pickers are searchable dropdowns.
  - The deal form's contact picker lists only the chosen organization's contacts.
- **Defaults:** a new deal's close date defaults to 30 days from today.
- **After saving:**
  - The dialog closes, the table or page updates, and a short message confirms it ("Deal saved").
  - Saving a new record from a table leaves you on the table, with the new row briefly highlighted.
- **Keys:** Escape cancels, and Enter in a single-line field saves.

### Log activity

- **Form:** on contact and deal pages, above the timeline:
  - A type choice (Note, Call, Email), shown as segmented buttons with icons.
  - A description box.
  - "When", defaulting to now.
  - An optional follow-up date.
  - A "Log" button.
- **Timeline entries** show:
  - A type icon in a soft colour circle: Note in Marigold, Call in Sea Green, Email in Cerulean, Stage change in Midnight.
  - The description and the time.
  - The follow-up date with a "Done" checkbox. Overdue ones are in the Raspberry text shade.
  - Edit and Delete in a "⋯" menu, for user-logged activities only.

## Look and feel

### Fonts

- **Instrument Sans** for all UI text and headings.
- **JetBrains Mono** for money, percentages, counts in tiles and dates in tables, with tabular figures so columns line up.
- **Instrument Serif** only for the occasional accent, such as the empty-state line on the dashboard.
- All three are bundled with the app (concern 3).

| Use | Size / weight |
|---|---|
| Page title (H1) | 28px / 600 |
| Panel title (H2) | 16px / 600 |
| Body, table cells | 14px / 400 |
| Small labels, chips | 12px / 500 |
| Headline figure | 32px / 500, JetBrains Mono |

### Colour

Brand colours are used as fills. Text shades are for text, icons, chart lines, focus rings, and any fill that carries white text. Every text pairing is at least 4.5:1, which meets WCAG AA.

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

- **Stage colours:** New is Cerulean, Qualified Marigold, Proposal Coral, Negotiation Midnight, Won Sea Green, Lost Grey (concern 2).
- **Status colours:** Lead is Cerulean, Qualified Marigold, Customer Sea Green.
- **Chips** use a light tint of the colour (about 18%) with Midnight text and a solid colour dot, so they pass contrast whatever the colour.
- **Buttons:**
  - Primary buttons are Sea Green with Midnight text.
  - Secondary buttons are white with Midnight text and a soft shadow.
  - The destructive button is Raspberry text shade with white text.

### Surfaces and shape

- **Panels and cards:** white and rounded (12px for panels, 10px for cards, 8px for buttons and inputs), with no outline. A soft shadow (`0 1px 2px rgb(7 59 76 / 6%), 0 4px 12px rgb(7 59 76 / 6%)`) separates them from the page.
- **Things the brand rules out:** no border on one edge of a panel, no single-line rule across the top of the page, and gradients only for the chart area fill.
- **Spacing:** on a 4px grid. Panels have 24px padding, and the grid has a 24px gap.
- **Table rows:** 44px tall, divided by very light lines (`#E2E9EB`), with a hover tint of `#F6F9FA`.

### Language

- **Tone:** plain business English, short labels and no exclamation marks. "New deal", not "Create a new opportunity".
- **Money** always has its currency: `$48,500`. Table headings say "Value (USD)" once, and amounts show `$` throughout.
- **Dates:** "12 Mar 2026" in tables, and "12 Mar" or relative times ("2 hours ago") in activity lists.
- **Empty states** say what's missing and offer the action: "No deals at this stage. Add a deal."

### Accessibility

- **Keyboard:** everything works by keyboard. That includes moving deals between stages (by keyboard drag or the "Move to stage" menu), the dialogs, the follow-up checkboxes and the table sorting.
- **Focus:** always visible, as a 2px Cerulean text-shade ring with a 2px offset.
- **Dialogs** trap focus and return it to the button that opened them.
- **Labels:** icon buttons have accessible labels, form fields have labels, and errors are linked to their fields.
- **Colour is never the only signal:** late deals say "Late", overdue follow-ups say "Overdue", and chips have text.
- **Contrast:** all text meets AA (4.5:1, or 3:1 for text 24px or larger).

## Sample data

A small B2B software and services company. The data is made fresh by the seed, with every date relative to the day it runs, so it always looks current.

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

## Technical design

This follows `docs/TECH_STACK.md`.

### Structure

- **`backend/`:** a FastAPI app with SQLAlchemy Core tables (no raw SQL), keeping its data in one SQLite file in `data/`, which git ignores. When the database is new, it's created and filled with the sample data.
- **`frontend/`:** React with TypeScript and Vite, served on its own port, with Vite proxying `/api` to the backend.
- **Root `package.json`:**
  - `npm run dev` starts both.
  - `npm test` runs Vitest, pytest and the Playwright end-to-end tests, which start their own servers on a separate test database.
  - `npm run seed` resets the data to the sample data.

### Suggested libraries

All are popular and well supported:

- **TanStack Table** for the tables.
- **Recharts** for the charts.
- **dnd-kit** for the pipeline, which supports the keyboard.
- **React Router** for the routes.
- **TanStack Query** for loading data and optimistic updates.
- **Radix UI** primitives for dialogs, menus and dropdowns, which handle accessibility.
- **Lucide** for icons.
- **`@fontsource`** for the bundled fonts.

### API

JSON over `/api`. Errors return a status code with `{ "detail": "message" }`, and the message is shown to the user.

| Method and path | Does |
|---|---|
| `GET/POST /api/organizations`, `GET/PUT/DELETE /api/organizations/{id}` | Organizations. GET one includes its contacts and deals. |
| `GET /api/organizations/{id}/delete-impact` | The counts the delete dialog shows. The same exists for contacts and deals. |
| `GET/POST /api/contacts`, `GET/PUT/DELETE /api/contacts/{id}` | Contacts. GET one includes their organization, deals and timeline. |
| `GET/POST /api/deals`, `GET/PUT/DELETE /api/deals/{id}` | Deals. GET one includes its organization, contact and timeline. |
| `POST /api/deals/{id}/move` | `{ stage, position }`: changes stage and place in one step, applying the stage rules. |
| `GET/POST /api/activities`, `PUT/DELETE /api/activities/{id}` | Activities. Stage-change entries refuse PUT and DELETE. |
| `GET /api/dashboard` | Every dashboard figure, worked out on the server from the data. |

The **stage rules** are in one place on the server: probability, close date, contact status and the stage-change entry. They apply whether the stage changes by a move or by an edit, and they happen in one database transaction.

**Speed:** with the sample data, every request should take well under 100ms, so every screen and action is comfortably under a second (success criterion 9).

## How we'll know it's done

These are the intent's success criteria 1 to 11, checked as follows:

- **Unit tests:**
  - pytest covers the backend rules: stage probabilities, the Won and Lost effects, deletes and their effects, timelines, and the dashboard figures.
  - Vitest covers frontend logic such as money and date formatting, and late and overdue checks.
- **End-to-end tests** in Chrome cover each section's add, search, sort, edit and delete, and dragging between and within columns with a refresh after. They also cover logging and completing a follow-up, and the dashboard updating after a win.
- **A hands-on walkthrough** in Chrome covers every section and action, checking each screen against the chosen mockup by eye, with no console errors. It also includes a keyboard-only pass and a contrast check.
- **Your judgement** of whether you'd use it every day (concern 11).
