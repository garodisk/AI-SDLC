# Activities

Part of the [Accountable spec](../spec.md).

## Activity

Something that happened, or needs to happen, with a contact or deal.

| Field | Rules |
|---|---|
| Type | Note, Call or Email for activities the user logs. Stage change for the entries the app writes. |
| Related to | Exactly one contact or one deal. |
| Description | Required for user-logged activities, up to 2,000 characters. |
| When | Required date and time. Defaults to now. It can be in the future, for a planned call. |
| Follow-up date | Optional date. |
| Done | Only for activities with a follow-up. Starts as not done. |

- A **stage-change entry** reads "Moved from Proposal to Negotiation". The app writes one whenever a deal's stage changes, including to Won or Lost. It can't be edited or deleted, and is removed only when its deal is deleted. It shows on the deal's timeline, on its main contact's timeline and in the dashboard's recent activity. The person who changed the stage is its author.
- A **follow-up** is an activity with a follow-up date that isn't done. It's **overdue** if its date is before today. It shows on the dashboard as a task until it's marked done.
- **Timelines** are newest first, by the activity's "when":
  - A deal's timeline shows its own activities and stage changes.
  - A contact's timeline shows their own activities, plus every activity and stage change on deals where they're the main contact. Each of the deal entries is labelled with the deal's name, linked to the deal.

## Log activity

- **Form:** on contact and deal pages, above the timeline:
  - A type choice (Note, Call, Email), shown as segmented buttons with icons.
  - A description box.
  - "When", which means now until it's changed: an untouched field keeps up with the clock and logs the moment Log is pressed.
  - An optional follow-up date.
  - A "Log" button.
- **Timeline entries** show:
  - A type icon in a soft colour circle: Note in Marigold, Call in Sea Green, Email in Cerulean, Stage change in Midnight.
  - The description, the time and who added it: the person's name, or "Sample data".
  - The follow-up date with a "Done" checkbox. Overdue ones are in the Raspberry text shade.
  - Edit and Delete in a "⋯" menu, for user-logged activities only. Editing happens in a dialog.
