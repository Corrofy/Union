# Notes for `tools/`

- The vault test is areas in `tools/test/vault/` on one in-process app: `node tools/test_vault.ts <area>...` runs some,
  `--list` names them. A new check goes in its area; a new area in `index.ts`. Many areas run in parallel shards, each
  with its deps (`--jobs 1`: in one process): an area leaves the vault as it found it, and waits on events, not the clock.
- A test or QA entry point imports `tools/test/isolate.ts` first (`test/lib.ts` and `web/qa/lib/qa.mjs` do): the run
  gets its own TMPDIR, removed at its end, and fails if anything in it reached the user's own vaults (`core/testrun.ts`
  makes a test's server or app refuse one, and the user's server refuse its `vau`). Make temp folders with
  `os.tmpdir()`, never a fixed `/tmp` path; what must outlast a run (built helpers) goes in `sharedTmp()`.
- Union is Linux/Wayland only, and CI runs every test on Ubuntu. Paths and file clocks follow Linux; tests make their
  temp folders with `os.tmpdir()` and use `fs` rather than relying on platform-specific shell tools.
- `node tools/try.ts` pushes HEAD to a `try/` branch, where ci.yml runs only the tests, and returns; `--wait` (any
  number of times, from any process) follows it, runs a failure again once, and deletes the branch at its end. Its
  bounds are in its head.
- An idle machine of the Machines runs it instead (`try_machines.ts: -skip-linux` on the branch): CI's test job in a
  fresh worktree (`~/.union-try`), one at a time, only with 5 GB free (the user's app runs there too:
  `UNION_TRY_FREE_GB`), else on GitHub's runners. Off: `UNION_TRY_MACHINES=off`.
- The desktop main process's launch budget (`tools/perf/startup.ts --main`, from the sources) runs in pre-push: over
  it, import the new code lazily; raise its limit in `startup.json` (in the same commit) only for growth you meant.
- A QA script's sandbox is a copy of a template (`tools/qa_template.ts`: the sample, Union's own plugins installed
  and allowed from the bundles' plugin files), made once in `sharedTmp()` under a hash of what makes it (the app's
  code, the sample, the bundles, the day): a change makes another. Never put one script's state in it.
- Tests use made-up data only: homes are `tools/fixtures/<id>`, pointed at by env vars
  (`tools/test/vault/harness.ts`), never this machine's.
- Terminal tests prove the shell's own behavior on a sandbox server.
- Performance: `tools/perf/` (moving around the app, step by step: `motion.mjs`) and `web/qa/perf.mjs`; compare before
  and after on servers run alternately. A real vault (one brought from Obsidian): `node tools/perf/bigvault.ts --vault
  <dir> --root <before checkout>`, on a copy; never commit one.
- Transfer (bytes, requests and round trips over an emulated phone network): `tools/perf/transfer.ts`, through
  `netem.ts` (a TLS, HTTP/2 proxy as Tailscale Serve is, behind a link with its round trip and bandwidth); CI's transfer
  job runs it on each push and pull request against the base and fails over `transfer.json`'s ceilings (lower them
  after a win: `transfer_report.ts <result> --ratchet`, commit it). What a deploy costs a phone's cache over main's last
  commits, and another way of splitting the app tried on them: `churn.ts`.
- `build_helpers.ts --cache <dir>` (the root store's) reuses a native helper by its name, its sources' hash: anything
  a helper is built from goes into that hash (a `salt`), or a root gets a stale one from the cache.
