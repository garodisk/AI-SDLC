# Sample data

Part of the [Accountable spec](../spec.md).

Accountable comes with realistic sample data, so every screen looks alive the first time it starts. A new Supabase database starts with it too (see [Deployment](deployment.md)). It's the data of a small B2B software and services company, with buyers such as CTOs, heads of operations and founders.

The seed makes it fresh, with a fixed random seed so it's the same each time, and every date relative to the day it runs. So "due soon", "overdue" and "running late" are true on that day, and running the reset command (see [Platform](platform.md)) brings them back in line.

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
- Organizations and contacts are dated before their deals.
- None of it has an author: its records and activities show "Sample data" where a person's name would be (see [Records](records.md#who-added-and-changed-a-record)).
