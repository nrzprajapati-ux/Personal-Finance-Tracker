# Tests

- **Server** tests live in `server/tests/` and use Node's built-in `node:test` runner (no extra dependency). Run them with `npm test` from the project root.
  - `money.test.js`: decimal-safe arithmetic
  - `finance.test.js`: EMI, amortization, outstanding balance
  - `email.test.js`, `email-unconfigured.test.js`: welcome and reset emails in production mode, with Brevo stubbed (no real email is sent)
  - `app.test.js`: HTTP behaviour (health, 404, malformed JSON, security headers)
- **API** manual and regression checks: import `docs/postman_collection.json` into Postman.
- **Client**: `npm run lint` and `npm run build`. Component tests are planned for Phase 8.
