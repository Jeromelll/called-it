# Called It

**A forecast ledger with blind second opinions.** Write down what you think will happen and how sure you are, invite a teammate to file their own number before seeing yours, and get scored honestly when the call resolves.

Built for the **AWS Amplify Your Ideas Competition** — category `#workplace-efficiency`.

Live app: **https://calledit.amplify.app**
Demo video: _pending_
Article on AWS Builder Center: _pending_

---

## Why this exists

Teams make a hundred calls a week — "the rewrite ships before the 20th", "activation lifts 10%", "this candidate accepts" — and forget them by Friday. Nobody keeps the receipt, so the same overconfidence repeats: people say 90% and are right 60% of the time, and no one notices.

Called It keeps the receipt:

1. **Commit a call.** A falsifiable statement, a category, a resolve-by date, and your probability.
2. **Ask for a blind second opinion.** Invite a teammate by email. The database will not show them your probability until they have filed their own.
3. **Resolve it.** The author marks what actually happened, with a one-line note.
4. **Get scored.** Brier score, overconfidence in percentage points, and a calibration chart that compares what you said with what happened.

The score is the point. A ledger that flatters you is a diary.

## The interesting part: blindness enforced by the database

Most apps enforce "you can't see X until you do Y" in the UI, which means the API leaks it. Here the rule lives in Postgres row level security:

```sql
create policy "forecasts_select_own_or_revealed" on public.forecasts for select to authenticated
  using (forecaster_id = (select auth.uid())
         or call_id in (select private.my_forecasted_call_ids()));
```

You can read your own forecasts, and other people's forecasts **on a call only after you have filed a forecast on that call**. Three more rules come from the same place:

- Only the author of a call can resolve it, and only through the four columns that record the outcome. The statement, category and resolve-by date are not updatable at all — a call cannot be rewritten after the fact.
- A forecast can only be filed on a call you own or were invited to, while the call is open and not past its resolve-by date.
- A forecaster's display name is filled in by SQL from the session, so a client cannot write it.

The policies read each other's tables through `SECURITY DEFINER` helpers in a `private` schema, which is how a policy on `calls` can consult `call_members` without recursing into that table's own policies.

## Architecture

| Layer | Choice |
|---|---|
| Frontend | Vite + React 19 + TypeScript, hand-written CSS, no chart library |
| Hosting | AWS Amplify Gen 3 (`amplify.jsonc`, `aws amplifygen3 deploy`) |
| Backend | Amplify Gen 3 managed Postgres + Better Auth sign-in + PostgREST-compatible Data API |
| Access control | Postgres row level security, one policy per operation per table |
| Client SDK | `@aws-amplifygen3/backend-client-js` (one client for auth and data) |

```
amplify.jsonc                 app + backend config (auth appName, deploy commands)
migrations/                   the schema: tables, grants, RLS policies, private helpers
src/lib/scoring.ts            Brier score, calibration buckets, overconfidence (pure, tested)
src/lib/backend.ts            Amplify store + auth (the only place the SDK is touched)
src/lib/demo.ts               self-contained demo dataset that mirrors the same rules
src/components/               AuthPanel, NewCallForm, CallCard, Scoreboard
tests/                        node --test unit tests for scoring and the demo store
```

There is no server code: every read and write goes through the Data API as the signed-in user, and Postgres decides what that user may see. The publishable key in the browser bundle only grants the `anon` role.

## Run it locally

Requires Node 22.12+, Docker (or Finch) and the AWS CLI v2 with `aws amplifygen3`.

```bash
npm install
npm test                        # 8 unit tests, no backend needed
npm run build                   # type-check + production build

# Full stack: starts the backend in Docker, applies migrations, then the dev server
aws amplifygen3 local run
```

`local run` prints the page origin it started; open it. Sign up with any email and password (email verification is off by default, so there is no confirmation step).

Without Docker or an AWS account, the app still runs in **demo mode** with nine seeded calls:

```bash
npm run dev                     # then open the printed URL
```

Demo mode is an in-memory store that follows the same rules as the database, so the blind-second-opinion behaviour can be tried without signing up. Nothing is saved.

### Checking the access rules

`scripts/check-access.mjs` signs up two throwaway users against a deployed stack and asserts the rules that matter: A's rows are invisible to B, a signed-out read sees nothing, B cannot resolve A's call, and B cannot see A's probability on a shared call until B files their own.

```bash
AMPLIFY_BACKEND_URL=$(jq -r .local.endpoint amplify.local.json) \
AMPLIFY_BACKEND_PUBLISHABLE_KEY=hsk_v1.local \
CHECK_PASSWORD="$(openssl rand -base64 18)" \
node scripts/check-access.mjs
```

It deletes the rows and users it creates (the two sign-in users are removed with `aws amplifygen3 backend user delete --email <address> --app calledit --env production --yes`). It has been run against both the preview and production backends of the live app: 13 checks, all ok.

## Deploy

```bash
aws amplifygen3 deploy            # preview environment, creates the backend on first run
aws amplifygen3 deploy -e production
```

The first deployment with a backend waits while the branch database is created (up to an hour). Every deployment applies `migrations/` and injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`, which `vite.config.ts` inlines into the bundle.

## Cost

Amplify Basic plan: **$0 per month**, no time limit, within the plan's allowances for hosting, environments, and the managed Postgres backend. No paid API is called — there is no LLM in the request path, so the bill does not grow with usage. Flat-rate plans start at $20/month if the app outgrows the free allowances; overages are capped at a limit the account owner sets.

## Known limits

- Invites are matched by email address, and email verification is off for this demo, so "who can read a shared call" is only as strong as the address someone signs up with. Turn on `requireEmailVerification` in `amplify.jsonc` before real use.
- A call's resolve-by date is not enforced by a scheduler: an overdue call stays open until its author resolves it.
- Scores are computed in the browser from the rows the signed-in user can read. That is enough for a team ledger; a leaderboard across users who never shared a call would need a server-side aggregate.

## License

MIT — see [LICENSE](LICENSE).
