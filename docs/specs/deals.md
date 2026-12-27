# Deals

Part of the [Accountable spec](../spec.md).

## Deal

A potential sale.

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Organization | Required. |
| Main contact | Optional, but a newly chosen contact must be a contact of the deal's organization. |
| Stage | Required: New, Qualified, Proposal, Negotiation, Won or Lost. |
| Value | Required, a whole number of US dollars, from 0 to 2,147,483,647. A larger value is refused with a 422 and a message that says why. |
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

## Deals (`/deals`)

The potential sales.

- **Table columns:** Name, Organization, Main contact, Stage (chip), Value, Probability, Expected revenue, Close date.
- The default sort is by close date, soonest first. Stages sort in pipeline order.
- The search also matches the stage and close date as shown, such as "Negotiation" or "12 Mar 2026".
- A **late** deal's row shows a Raspberry "Late" tag next to its close date, which is in the Raspberry text shade.
- Above the table there's a **stage filter**, each with its count: All, Open (the default), Won, Lost. The chosen filter is kept in the URL.
- **Deal page** (`/deals/:id`):
  - **Header:** the deal name, its stage chip and Late tag, plus Edit and Delete buttons.
  - **Details panel:** organization (linked), main contact (linked), value, probability, expected revenue and close date, and who added the deal and who last changed it (see [Records](records.md#who-added-and-changed-a-record)).
  - **Stage control:** a stepper showing the six stages. Clicking one changes the stage.
  - **Timeline panel:** the "Log activity" form at the top and the timeline below.
