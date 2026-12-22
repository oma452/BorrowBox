# BorrowBox — Quality evidence

- [`test-run.txt`](test-run.txt): full output of `npm test`, 19 passed and
  0 failed (22 December 2026, commit `146b395`, Node.js v22.24.0, Linux).
  The tests cover positive, negative and business-rule cases; they are listed
  in [`../../testing-evidence.md`](../../testing-evidence.md).
- [`regression-runs.md`](regression-runs.md): the full suite re-run on every
  code commit on `main`, the two changes that broke a test, and the commits
  that fixed them.
- Accessibility and compatibility: the responsive layouts at 1280, 700 and
  390 px and the keyboard-only check done by hand in Chrome are recorded in
  [`../ui/manual-checks.md`](../ui/manual-checks.md).
