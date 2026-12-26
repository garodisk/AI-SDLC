# Look and feel

Part of the [Accountable spec](../spec.md).

Designed for a laptop or desktop screen, in a light and a dark mode, and a System choice that follows the device's setting. Light is the default and looks exactly as it did before this change; everything below describes it. Dark mode keeps the same layout, type, spacing and shapes, and changes only the surfaces and the text shades, following the brand's dark palette. The colours live in one place as tokens, so switching mode swaps their values with no per-screen overrides.

## Fonts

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

## Colour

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

## Surfaces and shape

- **Panels and cards:** white and rounded (12px for panels, 10px for cards, 8px for buttons and inputs), with no outline. A soft shadow (`0 1px 2px rgb(7 59 76 / 6%), 0 4px 12px rgb(7 59 76 / 6%)`) separates them from the page. In dark mode the soft shadow barely shows, so a panel is told apart by its near-black surface against the slightly lighter page, with the radii and the no-outline rule unchanged.
- **Things the brand rules out:** no border on one edge of a panel, no single-line rule across the top of the page, and gradients only for the chart area fill.
- **Spacing:** on a 4px grid. Panels have 24px padding, and the grid has a 24px gap.
- **Table rows:** 44px tall, divided by very light lines (`#E2E9EB`), with a hover tint of `#F6F9FA`. In dark mode the divider lines and the hover tint use dark equivalents of these.

## Language

- **Tone:** plain business English, short labels and no exclamation marks. "New deal", not "Create a new opportunity".
- **Money** always has its currency: `$48,500`. Table headings say "Value (USD)" once, and amounts show `$` throughout.
- **Dates:** "12 Mar 2026" in tables, and "12 Mar" or relative times ("2 hours ago") in activity lists.
- **Empty states** say what's missing and offer the action: "No deals at this stage. Add a deal."

## Accessibility

- **Keyboard:** everything works by keyboard alone. That includes moving deals between stages (by keyboard drag or the "Move to stage" menu), the dialogs, the follow-up checkboxes, the table sorting, the search and the user menu.
- **Focus:** always visible, as a 2px Cerulean text-shade ring with a 2px offset. In dark mode the ring uses the lightened Cerulean, so it stays visible on dark.
- **Dialogs** trap focus and return it to the button that opened them. A dialog opened from a "⋯" menu returns focus to the "⋯" button.
- **Labels:** icon buttons have accessible labels, form fields have labels, and errors are linked to their fields.
- **Colour is never the only signal:** late deals say "Late", overdue follow-ups say "Overdue", and chips have text.
- **Contrast:** all text meets WCAG AA (4.5:1, or 3:1 for text 24px or larger), in both light and dark mode.
