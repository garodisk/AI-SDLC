# Contacts

Part of the [Accountable spec](../spec.md).

## Contact

A person we deal with. A lead is a contact with the Lead status, so there's no separate list of leads.

| Field | Rules |
|---|---|
| Name | Required, up to 120 characters. |
| Email | Optional. Must look like an email address. |
| Phone | Optional, free text, up to 60 characters. A longer one is refused with a 422 and a message that says why. |
| Job title | Optional. |
| Organization | Optional. |
| Status | Required: Lead, Qualified or Customer. New contacts start as Lead. |

## Contacts (`/contacts`)

The people we deal with, including leads and customers.

- **Table columns:** Name, Organization, Job title, Email, Phone, Status (chip).
- The default sort is by name.
- Above the table there's a **status filter** of segmented buttons, each with its count: All, Lead, Qualified, Customer.
- **Contact page** (`/contacts/:id`):
  - **Header:** the name and status chip, plus Edit and Delete buttons.
  - **Details panel:** organization (linked), job title, email (a `mailto:` link), phone, and who added the contact and who last changed it (see [Records](records.md#who-added-and-changed-a-record)).
  - **Deals panel:** the deals where they're the main contact.
  - **Timeline panel:** "Log activity" and the timeline, including their deals' activities (see [Activity](activities.md#activity)).
