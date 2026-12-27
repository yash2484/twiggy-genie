---

name: verify-genie
description: Drives the built Twiggy Genie app over HTTP and in a real browser, and returns pass or fail. Use before calling a feature or fix finished, before asking for a review, and before anything is merged, because main deploys to the live site.
---

# Verify Twiggy Genie

## Run it

1. `npm ci`, and once per machine `npx playwright install chromium`.
2. `npm run db:up`, then `npm run db:setup`. Docker must be running. Set `DATABASE_URL` first if `.env.local` names a hosted database.
3. `npm run lint && npm run typecheck && npm test`
4. `npm run build && npm run verify`

`npm run verify` starts the build on port 3105 with the local database and no model key, whatever `.env.local` says. It runs the browser journey in `tests/e2e/order.ts` and the conformance suite, and stops the app. `npm run verify -- --journey` runs only the journey. Pictures are in `test-results/e2e/`.

The journey is one guest who finds a dish, orders it once, comes back to it after a reload, sees it on a phone and cancels it. Extend it when you change that path. Break the feature once and see it fail.

## What it does not cover

- **Genie's replies.** `npm run eval -- --only 1,5,8` plays real requests and costs money, so ask first. All 40 cost about $0.60.
- **The live site.** Never run the journey or the seed against it.

## Look for what the checks miss

Each of these blocked an earlier pull request after its own checks had passed:

- **Coming back.** Reload and Back while Genie writes, after Stop, and after an order. Stamps and warnings must still be right.
- **Two ways to order.** The ticket's button and a yes in the chat. After either one, "No thanks" must know about the order.
- **The ticket changed in between.** Change it after a quote, then order.
- **A held connection.** The order must keep reporting when the stream is cut or held open without data.
- **Messages in sight.** A refusal must not lie under the message box or below the edge of a phone.

After a failed review, search for the same fault nearby before asking for the next one.

## Report

Record the revision, the commands and results, and what you did not check in `PROGRESS.md`. A phase gate needs a reviewer who did not write the change.
