# AI SDLC: The AI-Native Software Engineer in the Agentic Era

## Accountable: the course project

![An alien holds a model ship by Tower Bridge at sunrise](assets/accountable.jpg)

This is the repo that accompanies the course. Accountable is a business management system: a sales CRM that grows into a full Business OS, including ERP. Over the two weeks you and your coding agent build it together, using the practices the course teaches.

_If you're looking at this in VS Code or Cursor, right-click `README.md` in the Explorer on the left and choose **Open Preview** to see it formatted._

## What's in this repo

- `docs/`: the documents for Accountable, such as what we build and the tech stack it uses.
- `course/`: your guides. [course/SETUP.md](course/SETUP.md) installs the tools, and [course/coding_agents/](course/coding_agents/) has the steps for each coding agent.
- `course/for_agents/`: guides for your coding agent, so it can help you with the course.
- `course/instructions/`: extra instructions for some days, such as every prompt for Week 1 Days 3 to 5, the worktree demo for Week 2 Day 1, my checkpoints for Week 2 Days 2 to 4, and every prompt for Week 2 Day 5.
- `course/cheap_llm_instructions/`: the same days with simpler prompts and a smaller build, for cheap or free models.
- `AGENTS.md`: the instructions your coding agent reads at the start of each session.
- `community_contributions/`: work shared by students, added by pull request.

## Key links

- The slides for every day and the two PDF handouts: [my Google Drive folder](https://drive.google.com/drive/folders/1ar40RuSIJxJC5CJavHsEDE8CECqEZrC1?usp=sharing)
- My curriculum of courses on Udemy: [edwarddonner.com/curriculum](https://edwarddonner.com/curriculum)
- My digital avatar, which answers common questions about my courses: [edwarddonner.com/avatar](https://edwarddonner.com/avatar)

And in case you haven't heard it from me enough, I'd be delighted if you'd consider connecting or following on [LinkedIn](https://www.linkedin.com/in/eddonner/) or subscribing on [YouTube](https://youtube.com/@edward.donner).

## Four ways to take the course

1. **Follow me exactly.** I use Claude Code in the terminal in VS Code, on a Claude paid plan ([claude.com/pricing](https://claude.com/pricing)).
2. **Use your own paid plan** with another coding agent. The guide for your agent in [course/coding_agents/](course/coding_agents/) has every step.
3. **Use a free or cheap plan:** OpenCode with its free models, Pi with OpenRouter, or Antigravity CLI on a free Google account. Follow the guide for your agent, and expect free models to need a lot of patience. The alternative instructions in [course/cheap_llm_instructions/](course/cheap_llm_instructions/) give these models a better chance of success. You build a simpler CRM through the same stages, with a pipeline board in place of the AI Copilot.
4. **Go free and live vicariously through me.** Switch to my code with git each day (below) and get my results without spending tokens or time.

The guides for each agent:

- [Claude Code](course/coding_agents/claude_code.md)
- [Codex](course/coding_agents/codex.md)
- [GitHub Copilot](course/coding_agents/github_copilot.md)
- [Cursor](course/coding_agents/cursor.md)
- [OpenCode](course/coding_agents/opencode.md)
- [Pi](course/coding_agents/pi.md)
- [Antigravity CLI](course/coding_agents/antigravity.md)
- [Devin CLI](community_contributions/LieBieS/devin.md) (community contribution)

## For immediate help

Just ask your coding agent. It knows it's working on this course, and the guides in `course/for_agents/` tell it what each day covers.

## Switching to my version

You can follow the whole course with your own build. On each day that we work on Accountable with a coding agent, my version at the end of the day is on its own branch:

| Command | What it gets you |
|---|---|
| `git checkout main` | Your own build. When you first clone, it's the starting point: the documents in `docs/` and nothing set up yet |
| `git checkout week1day2-end` | My setup from Week 1 Day 2 in Claude Code: permissions, the Playwright MCP server, the brand skill and the frontend-design plugin |
| `git checkout week1day3-end` | My build from Week 1 Day 3 in Claude Code: the MVP of the sales CRM, with its documents and tests |
| `git checkout week1day4-end` | My build from Week 1 Day 4 in Claude Code: the harness (my coding standards, `npm run check`, hooks and CI) and dark mode. Install gitleaks first, as the Day 4 instructions show, because its commit hook needs it |
| `git checkout week1day5-end` | My build from Week 1 Day 5 in Claude Code: the reviewer and ui-check subagents, then sign-in with Supabase, search and the user menu, ready to deploy to Render. To run it against Supabase or deploy it, you need your own Supabase project and `.env`, as the Day 5 instructions show |
| `git checkout week2day2-end` | My build from Week 2 Day 2: products and company settings, built as two features at the same time |
| `git checkout week2day3-end` | My build from Week 2 Day 3: quotes, invoices and bills, the cash flow chart and one Money section |
| `git checkout week2day4-end` | My build from Week 2 Day 4, from a software factory on GitHub: the double-entry books, profit and loss, a balance sheet, the journal, aged balances, and an invoice made from an accepted quote |
| `git checkout week2day5-end` | My build from Week 2 Day 5: the AI Copilot. It needs an OpenRouter key in your `.env`, as the Day 5 instructions show |

Commit your own changes before you switch branches. From Week 2 Day 2 on, run `npm run seed` after you switch, then `npm run dev`. `npm run seed` brings your local database up to date and puts the sample data back, and it asks first: type `yes`.

Your `main` holds your own build for the whole course, and each change gets a branch of its own that you merge into `main` (Week 1 Day 3 explains this). If you've been building your own version and want to carry on from mine instead, keep yours on a branch with a name you haven't used yet, then move your `main` onto my branch for the day you want. For example, for my Day 2 setup:

```bash
git branch my-day2
git checkout --no-track -B main origin/week1day2-end
```

Each day's instructions give these commands with a branch name for that day.

## Share your work

I'd love to see what you build! Please share it with a pull request to `community_contributions`. A pull request needs your own fork of the repo. We make one at the start of Week 1 Day 3, and at the end of that day you share the documents you wrote. The steps, and how to pull my latest changes, are in [course/for_agents/AGENT_GIT_GUIDE.md](course/for_agents/AGENT_GIT_GUIDE.md), and your coding agent can take you through them.

## Running Accountable

Accountable is a sales CRM for a small team: organizations, contacts, deals, a pipeline board, a dashboard, and a search box and user menu in the top bar. Everyone signs in with an email and password, and everyone works on the same records. The sign-in and the data are on [Supabase](https://supabase.com), and the app can be deployed to [Render](https://render.com). You need Node 24 or later, [uv](https://docs.astral.sh/uv/) and Google Chrome, and `npm run check` also needs [gitleaks](https://github.com/gitleaks/gitleaks#installing). Then `npm install`, once.

### Set up `.env`

The app takes three settings from a file called `.env` in the folder that holds this README. Git ignores it, and you write it yourself, by hand, since it holds a password. These are the names, each with the value you copy from your Supabase project in place of the angle brackets:

```
DATABASE_URL=<the session pooler connection string, with your database password in it>
SUPABASE_URL=<the project's URL>
SUPABASE_PUBLISHABLE_KEY=<the publishable key>
```

- `DATABASE_URL`: click **Connect** at the top of the project, choose **Session pooler** and copy the connection string, with your database password in place of `[YOUR-PASSWORD]`, square brackets included.
- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`: the project's URL and the publishable key, which starts `sb_publishable_`. They're in the same **Connect** dialog, and the key is also under **Settings**, **API Keys**.
- Add each person who may sign in under **Authentication**, **Users**, and turn off **Allow new users to sign up** (**Sign In / Providers**), so nobody can make an account for themselves. The app has no sign-up page.
- `uv run course/check_supabase.py` checks the file without printing your password or key. The steps with more detail are in [course/instructions/week1day5.md](course/instructions/week1day5.md).

### Three ways to run it

| Command | What it does |
|---|---|
| `npm run dev` | The API on port 8000 and the web app on port 5173, signed in against Supabase. It needs `.env` and an internet connection. The first start creates the tables in an empty database and fills them with sample data. |
| `npm start` | For a computer only: always builds the frontend first, then runs one process, on `127.0.0.1` and port 8000 (or the port in `PORT`), that serves the built app and the API, so you can try the built app as Render serves it. It needs `.env` too. Render doesn't run it: `render.yaml` has Render's own build and start commands. |
| `npm run dev:test` | Test mode, on ports 8200 and 5273, with a database of its own (`data/dev-test.db`). It needs no `.env` and never contacts Supabase. |

`npm run seed` puts the sample data back, replacing every record. On a Supabase database it names the database and asks you to type `yes` first.

### Test mode

Test mode is for the tests and for looking at the app without Supabase. Sign in as `test@accountable.test` with the password `test`. That account exists only in test mode, which `npm run dev:test` and the tests switch on with `ACCOUNTABLE_TEST_MODE=1`. Never put that setting in `.env` or on Render: the app refuses to start in test mode on Render.

### The checks

`npm run check` runs every check, including all the tests, and `npm run check:quick` leaves out the end-to-end tests. They run in test mode and need no `.env`. `AGENTS.md` and `docs/STATUS.md` have the details.

### On a network that inspects TLS

The API fetches Supabase's signing keys over HTTPS. A proxy that inspects TLS, such as Cloudflare WARP, breaks that for Python, and signing in fails. Set `SSL_CERT_FILE` to the path of the proxy's CA bundle in the shell where you run the app, for example `export SSL_CERT_FILE=/path/to/ca-bundle.pem` in `~/.zshrc`.

### On Render

`render.yaml` describes one web service on Render's free plan, and it holds no values. First check its `region`: it should be the Render region nearest your Supabase project (`oregon`, `ohio`, `virginia`, `frankfurt` or `singapore`), and Render can't change it after the service is created. Then, in Render, click **New**, then **Blueprint**, connect your GitHub repository and choose its branch. Render reads `render.yaml` and asks for `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`: paste the same values as in your `.env`. Then click **Deploy Blueprint**. The service answers at its `onrender.com` address and shows the sign-in screen. After that, each push to the branch deploys once its GitHub checks pass. Render asks for the three values only when it creates the service from the Blueprint, so to change one later, edit it in the service's **Environment** settings.

Render's free web service [spins down after 15 minutes without a request](https://render.com/docs/free), and the next page takes about a minute while it starts again. Supabase's free plan also pauses a project that has gone unused for a long time.

The first deploy: `render.yaml` has not run on Render yet, so the first deploy proves the following. Render runs the plain `uvicorn` command in `render.yaml`, not `npm start`, which is for a computer.

Not proven, and not stated in Render's docs or not tried on this service:

- `uvicorn` is found on the path when the service starts. If it isn't, change the start command to `.venv/bin/uvicorn backend.app.main:create_app --factory --host 0.0.0.0 --port $PORT`.
- The build output is still in place when the service starts: the `.venv` that `uv sync` makes and the built frontend in `frontend/dist`.
- The build and start commands run from the repo's root folder. The docs say `rootDir` is the repo's root when it is left out, and don't say which folder the commands start in.
- The free plan's 512 MB is enough to run `tsc` and `vite build`.

From Render's docs, not yet proven on this service:

- The [environment variables](https://render.com/docs/environment-variables) page says `RENDER` is always `true`, which is how the app knows to refuse test mode there, and that `PORT` defaults to 10000. It lists `NODE_ENV` only for the Node.js runtime, so it isn't documented as set during a Python build, and `npm ci --include=dev` asks for the dev dependencies anyway.
- The [native runtimes](https://render.com/docs/native-runtimes) page lists `node` and `npm` among the tools of every native runtime, the Python one included.
- The [uv version](https://render.com/docs/uv-version) page says Render adds `uv` to a Python service when `uv.lock` is in the root. The build command installs it with `pip` if it's missing.
- The [Python version](https://render.com/docs/python-version) page says `.python-version` may leave out the patch number, so `3.12` works.
- The [Blueprint spec](https://render.com/docs/blueprint-spec) page says `autoDeployTrigger: checksPass` deploys only when the branch's checks pass, that a `sync: false` value is asked for only when the Blueprint creates the service, and that `preDeployCommand` is for paid services, so the migrations run when the API starts.

If the first deploy fails on one of these, the fallback is a `Dockerfile` with a Node build stage and `runtime: docker` in `render.yaml`. There isn't one yet.

## The journey

### Week 1: Ready for industry today

**Day 1: The AI SDLC.** No code yet: the course, the job market and the lifecycle we follow.

**Day 2: Coding agents crash course.** Install the tools and your coding agent ([course/SETUP.md](course/SETUP.md)), set it up one piece at a time (instructions, settings, permissions, an MCP server, a skill, a plugin), then check your repo and commit it. The steps for your agent are in [course/coding_agents/](course/coding_agents/). My setup: `git checkout week1day2-end`.

**Day 3: Anthropic AI-SDLC.** Build the MVP of Accountable, a sales CRM for one person, and take it through each stage of Anthropic's AI-native SDLC on a branch: Plan, Design, Build, Test, Deploy and Maintain. Fork the repo at the start of the day and share the documents you wrote in a pull request at the end. Every prompt is in [course/instructions/week1day3.md](course/instructions/week1day3.md). My build: `git checkout week1day3-end`, then `npm run dev`.

**Day 4: Harness engineering.** Add a harness to Accountable: your coding standards, `npm run check`, hooks for git and your coding agent, and CI on GitHub. Then add dark mode through the six stages, with the harness in place. Every prompt is in [course/instructions/week1day4.md](course/instructions/week1day4.md). My build: install gitleaks as the instructions show, then `git checkout week1day4-end` and `npm run dev`.

**Day 5: Subagents and Agent Teams.** Add two subagents, a code reviewer and a UI checker. Then take one change through the six stages: sign-in and a shared database on Supabase, search, and a user menu, ending with the app live on Render. I build it with an agent team on camera, as a demo. Every prompt is in [course/instructions/week1day5.md](course/instructions/week1day5.md). My build: `git checkout week1day5-end` and `npm run dev:test`, which runs it on your computer with sample data and no Supabase. To run it against Supabase with `npm run dev`, or to deploy it, first set up your own Supabase project and write your `.env`, as the Day 5 instructions show.

### Week 2: Positioned for the industry of the future

**Day 1: AI SDLC in Industry.** No code today: how the AI SDLC lifecycles work for teams, with AWS's AI-DLC v2 in the most detail. At the end I demo git worktrees, and the steps are in [course/instructions/week2day1.md](course/instructions/week2day1.md) if you'd like to follow along.

**Day 2: Deliver as a Team.** A team builds two features at the same time: products and company settings. The lead prepares `main` first, then two developers each build one feature with their own coding agent in their own worktree, and the person who merges brings both together. Follow along with my checkpoints in [course/instructions/week2day2.md](course/instructions/week2day2.md). My build: `git checkout week2day2-end`, then `npm run seed` and `npm run dev`.

**Day 2 optional extra: AWS AI-DLC.** Use Claude Code and AWS's AI-DLC v2 to build Accountable Status, a status page for Accountable. Every step is in its repo: [ed-donner/accountable-status](https://github.com/ed-donner/accountable-status).

**Day 3: Large Codebases, Security, Testing.** A bigger team builds quotes, invoices and bills at the same time, and the integration lead merges them, tracking down a bug along the way. Then the lead makes one Money section while four developers work on the merged code: a review, a refactor, the sample data and a cash flow chart. Follow along with my checkpoints in [course/instructions/week2day3.md](course/instructions/week2day3.md). My build: `git checkout week2day3-end`, then `npm run seed` and `npm run dev`.

**Day 3 optional extra: a large codebase.** Use Claude Code to make a small change to Odoo, a suite of business apps with about 3 million lines of code. Every step is in my fork of Odoo: [ed-donner/ownership](https://github.com/ed-donner/ownership).

**Day 4: Cloud Agents, Software Factory.** A software factory builds the accounting side of Accountable. Each issue starts a coding agent on GitHub's own computers, which takes it through the six stages and opens a pull request. A second agent reviews each one, and the lead merges. The books come first, then profit and loss, a balance sheet, the journal, aged balances, and an invoice made from an accepted quote. Follow along with my checkpoints in [course/instructions/week2day4.md](course/instructions/week2day4.md). My build: `git checkout week2day4-end`, then `npm run seed` and `npm run dev`.

**Day 4 optional extra: Claude Code Projects.** Use Claude Code Projects to build Accountable Support, a ticket system for the support team behind Accountable. Every step is in its template repo: [ed-donner/accountable-support](https://github.com/ed-donner/accountable-support).

**Day 5: Capstone.** Build an AI Copilot into your own version of Accountable: a panel where you ask about your CRM and books in plain English and have it make changes for you. You take it through the six stages from one intent, then deploy it to Render. Its model comes from OpenRouter, which offers free models. Every prompt is in [course/instructions/week2day5.md](course/instructions/week2day5.md). Then your assignment: an import from Salesforce, Pipedrive or another CRM of your choice. My build: `git checkout week2day5-end`, then `npm run seed` and `npm run dev`.
