# Open bugs

- [Harness, e2e server reuse race] An e2e run started seconds after the previous one ended can attach to the Foundry
  that is still shutting down: `playwright.config.mjs` sets `reuseExistingServer: true`, so Playwright sees the old
  server's port answer, starts no server of its own (no "[WebServer] starting" line), and login then fails with
  `ERR_CONNECTION_REFUSED` once the old server exits. Seen twice in back-to-back runs of `commit.spec.js` and
  `tools.spec.js`. Workaround: wait until ports 30000 and 31416-31419 have stayed free for 15 s before the next run.
