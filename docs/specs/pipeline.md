# Pipeline (`/pipeline`)

Part of the [Accountable spec](../spec.md).

- **Header:** a Midnight band, rounded like a panel, with "Pipeline" in white, its own search box (separate from the top bar's) and the "New deal" button. Below them, it has four figures in white JetBrains Mono, with Sea Mist labels and captions:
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
