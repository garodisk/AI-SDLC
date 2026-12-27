# Search

Part of the [Accountable spec](../spec.md).

A search box in the top bar (see [App shell](app-shell.md)) finds any organization, contact or deal, from any page.

- **What it matches:** part of a name, anywhere in it, and it ignores case. "anal" finds "Analytics platform rollout", and "NORTHWIND" finds "Northwind Labs". Spaces and punctuation count as typed, and `%` and `_` are ordinary characters. It matches the same way on SQLite and Postgres. It looks only at names, and at everyone's records. A blank search finds nothing, and neither does one longer than 120 characters, the longest a name can be.
- **As you type:** after a short pause, a list opens under the box with up to 5 matches of each kind. It starts from the first character. The list is grouped under small headings, "Organizations", "Contacts" and "Deals", in that order, and a kind with no match is left out. Within a kind, names that start with what was typed come first, then the rest, each in alphabetical order.
- **Each result** shows a Lucide icon for its kind, the name, and a muted second line:
  - An organization: its industry.
  - A contact: their job title and organization, such as "CTO · Northwind Labs".
  - A deal: its organization and its stage as a chip.
- **Nothing matches:** the list says `No matches for "acme"`.
- **Opening a result:** clicking one, or pressing Enter on the highlighted one, opens that record's page and clears the box.
- **By keyboard:** the box is a combobox. The up and down arrows move through the results, across the groups. Enter opens the highlighted one, and Escape closes the list. Screen readers hear how many results there are and which one is highlighted. Clicking elsewhere also closes the list.
- **The list is a panel:** white, rounded 12px with the soft shadow, and in dark mode on the raised surface. The highlighted row has the table's row hover tint.
- **Separate from the filters:** the search box on each table and on the Pipeline's band only filters that page's own rows (see [Tables and forms](tables-and-forms.md) and [Pipeline](pipeline.md)). The top bar's box finds records anywhere. Its label is "Search all records", so the two can't be mistaken for each other.
- **Speed:** results show within a second.
