# Organizations

Part of the [Accountable spec](../spec.md).

## Organization

A company we do business with. An organization has many contacts and many deals.

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Website | Optional, up to 300 characters, counting the `https://`. Shown as a link that opens in a new tab. `https://` is added if missing. A longer one is refused with a 422 and a message that says why. |
| Industry | Optional, chosen from a fixed list: Software, Financial services, Healthcare, Retail, Manufacturing, Logistics, Education, Media, Professional services, Other. |
| Notes | Optional, free text. |

## Organizations (`/organizations`)

The companies we do business with.

- **Table columns:** Name, Industry, Website, Contacts (count), Open deals (count), Open value.
- The default sort is by name.
- **Organization page** (`/organizations/:id`):
  - **Header:** the name, plus Edit and Delete buttons.
  - **Details panel:** website, industry, notes, and who added the organization and who last changed it (see [Records](records.md#who-added-and-changed-a-record)).
  - **Contacts panel:** with its own "Add contact" button, which presets the organization.
  - **Deals panel:** with "Add deal", which presets the organization. It lists open deals first, then closed ones.
