# Spec: Accountable

This spec describes Accountable as it stands today: what it's for, how it behaves, how it looks and how it's built. It's the authority on the product. When code and this spec disagree, one of them is wrong.

This file is the summary of the whole product, and the index of its parts. The detail is in one file per product area in `docs/specs/`. In this file, "this spec" means this file and those area files together.

Every change has its own folder in `docs/changes/<branch name>/`, with an `intent.md` and a `plan.md`. A change updates this spec so it describes the product as it will be once the change is merged. Once merged, the change's folder is history, and this spec is what's true.

The look follows the brand skill (`.claude/skills/brand`), which takes priority over general design guidance.

The look of every screen is drawn in `docs/mockups/4-chosen.html`, with screenshots beside it: the dashboard and app shell of mockup 1 (Midnight rail) with the pipeline of mockup 3 (Colour band). Where this spec and the mockup differ, this spec wins. The mockup is the reference for the look. It was drawn before sign-in, so it doesn't show the sign-in screen, the top bar or the user menu, which are described in [auth](specs/auth.md) and [app-shell](specs/app-shell.md).

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM that a small team shares on the web: a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

**Who uses it:** a small team at a company that sells software and services to other businesses. Everyone signs in to the same Accountable every day and works on the same records. The only other system involved is Supabase, which holds the data and the sign-in.

**What it has:** five sections (Dashboard, Pipeline, Deals, Contacts and Organizations), four kinds of record (organizations, contacts, deals and activities) that each show who added them, realistic sample data, sign-in with an email and password, a search box in the top bar that finds any organization, contact or deal, a user menu for the theme and for signing out, one command to start and one to reset, and a way to run it on Render.

**What it doesn't have yet:** roles or permissions, since everyone can do everything; signing up in the app, signing in with Google or by magic link, or a password reset; moving the data from an earlier local copy into Supabase; a phone layout; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Areas

Read this file first, then only the area files the change touches.

| Area | Covers |
|---|---|
| [platform](specs/platform.md) | Browser, running locally and on the web, signed in and shared, keeping every change, reset, and light, dark and system appearance. |
| [deployment](specs/deployment.md) | The three settings, the ways to run the app, Render, and the database. |
| [auth](specs/auth.md) | Who can sign in, the sign-in screen, the session, what the API refuses, people's names, and test mode. |
| [records](specs/records.md) | What every record has, who added and last changed it, and what deleting one does to the records linked to it. |
| [organizations](specs/organizations.md) | The organization record, and the Organizations section and its pages. |
| [contacts](specs/contacts.md) | The contact record, and the Contacts section and its pages. |
| [deals](specs/deals.md) | The deal record, its stages, probabilities and derived values, and the Deals section and its pages. |
| [activities](specs/activities.md) | The activity record, follow-ups and timelines, and the Log activity form. |
| [pipeline](specs/pipeline.md) | The Pipeline board: header, columns, cards, dragging and moving to a stage. |
| [dashboard](specs/dashboard.md) | The Dashboard: headline figures, charts, follow-ups and recent activity. |
| [search](specs/search.md) | The top bar's search box, which finds any organization, contact or deal. |
| [app-shell](specs/app-shell.md) | The sidebar, the top bar, the user menu and the theme, the routes, and pages that don't exist. |
| [tables-and-forms](specs/tables-and-forms.md) | What every table does (search, sorting, rows, add), and the forms, dialogs and validation. |
| [look-and-feel](specs/look-and-feel.md) | Fonts, colour in light and dark mode, surfaces and shape, language and accessibility. |
| [sample-data](specs/sample-data.md) | The sample data the app starts with, and how it's made. |
| [technical-design](specs/technical-design.md) | The structure, the libraries, the API and the data. |
| [quality](specs/quality.md) | The speed, accessibility, error and testing rules every change keeps. |
