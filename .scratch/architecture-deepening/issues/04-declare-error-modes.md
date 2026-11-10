# Declare error modes at each interface

Status: needs-triage
Strength: Speculative
Dependency category: in-process
Blocked by: 01, 02, 03

## Problem

Errors arrive in mixed shapes, and each caller has to know which convention applies.

- `open_decl` in `src/lib/db.ts` throws a plain string, while `get_decl` throws an `Error`.
- The catch in `src/routes/+page.svelte` only reads `Error` messages, so an invalid Article on import shows "Unknown exception thrown".
- Cancelling the file dialog is treated as a failure, because that page throws when `open` returns no path.
- `Sentence.svelte` passes whatever it caught straight to `message`.

## Approach

Treat failure as part of each module's interface while 01, 02 and 03 land, then see what's left. This issue may dissolve entirely, so re-triage it once those are resolved.

## Acceptance criteria

- Cancelling the file dialog shows no error.
- Importing an invalid Article shows a message that says what went wrong.
- Each deepened module's error modes are covered by tests through its interface.
