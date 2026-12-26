# Tables and forms

Part of the [Accountable spec](../spec.md).

## What every table does

- **Search box:**
  - It filters rows as you type, matching any text column, regardless of case.
  - It filters only this table's rows. The top bar's search box finds records anywhere (see [Search](search.md)).
  - It shows "No matches for "acme"" with a "Clear search" button when nothing matches.
- **Sorting:**
  - Clicking a column heading sorts by it. Clicking again reverses the order, shown by an arrow in the heading.
  - Numbers and dates sort as numbers and dates, not as text.
- **Rows:**
  - Clicking a row opens the record's page.
  - Each row ends with Edit (pencil) and Delete (bin) icon buttons, each with an accessible label.
- **Add:** the page's main button ("New organization", "New contact", "New deal") opens the form. That's how a new deal, a new lead or a new customer is added.
- **Size:** there's no paging. All rows show, and the table header stays in view while scrolling.

## Forms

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
