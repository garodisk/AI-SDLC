# Records

Part of the [Accountable spec](../spec.md).

All records have an id and the times they were created and last updated. Dates are calendar dates in the server's time zone, which is UTC on Render, and times are shown in the time zone of the person's browser. Every stored time is UTC. The API sends `created_at`, `updated_at` and `occurred_at` as ISO 8601 times in UTC with a `Z`, and accepts `occurred_at` with an offset or without one, where no offset counts as UTC. The browser converts the times it sends and shows, so the "When" field of an activity is in its local time. A calendar date, such as a close date or a follow-up date, has no time or zone, and "today", for late deals and overdue follow-ups, is the server's date.

## Who added and changed a record

Every organization, contact, deal and activity records the person who added it and the person who last changed it. Both come from the signed-in person's token, never from anything the browser sends.

- **Last changed** counts any change to the record itself: an edit, a move or stage change on a deal, and marking an activity done or not done. It also counts a change the stage rules make for that person: moving a deal to Won makes its contact a Customer, which is a change to the contact by the person who moved the deal. A change that follows from a delete, such as a contact left with no organization, doesn't count.
- **Stage-change entries** are added by the person who changed the stage, and can't be changed.
- **Sample data** has neither person. Its records and activities show "Sample data" where a name would be.
- **A person is shown by their name**, made from their email (see [Sign-in and people](auth.md)). It stays if the person is later removed from Supabase.
- **Where it shows:** each record's page shows who added it and who last changed it. Each activity shows who added it, on timelines and in the dashboard's recent activity. Tables, the pipeline's cards and the dashboard's follow-ups don't show it.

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
