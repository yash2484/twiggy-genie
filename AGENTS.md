# Twiggy Genie

- **`main` deploys to the live site, which must stay up until 31 January 2027.** Merge only when Yash says so.
- Start: `npm run db:up`, `npm run db:setup`, `npm run dev`, then http://localhost:3000. Sign-in works only on the address in `APP_URL`.
- Check: `npm run lint && npm run typecheck && npm test`, then `npm run build && npm run verify`. Before you call a change finished or ask for a review, follow [verify-genie](.claude/skills/verify-genie/SKILL.md).
- `.env.local` can point at the hosted database. Pass `DATABASE_URL` yourself before any `db:` command.
- `npm run eval` and chatting with Genie cost real credit. Ask first.
- Allergies, diets, limits, the second yes and placing an order are decided in code, never by the model. [ARCHITECTURE.md](ARCHITECTURE.md) lists what enforces each.
- After a schema change run `npm run db:generate` and commit the migration. CI fails without it.
