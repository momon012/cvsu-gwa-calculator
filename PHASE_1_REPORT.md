# Phase 1 implementation report

## Executive summary

History now binds a confirmation to the selected semester and its displayed contents. Storage operations preserve unreadable originals, report failures and guard writes against intervening edits. A separate development copy retains the archive's Git history and configuration. The 13 working files were checked against the audited archive copy before editing. The archive contained uncommitted branding changes, which the baseline captures in 09ec542 after adding the project conventions in 63e7ef2.

## Problems and changes

| Original problem | Implementation and affected files |
| --- | --- |
| Array indexes change between confirmation and deletion | js/history.js captures the record ID and snapshot, reloads storage, verifies the match and successful write, and refreshes across tabs. The named inline confirmation focuses its confirm button. Cancel returns focus to Delete. history.html provides a focusable heading after successful deletion. |
| Read and write failures masquerade as empty history | js/storage.js classifies missing, valid, legacy, partial, invalid JSON, unexpected structure, different version, denied access, quota and write failures. Shared status regions explain failures and offer a raw export when readable. |
| Legacy, duplicate or invalid identifiers | Under a shared lock, migration reserves existing IDs and assigns cryptographically random 128-bit identifiers where needed. It keeps the first valid occurrence of a duplicate and preserves other JSON properties. |
| Draft writes fail silently or overwrite concurrent edits | js/calculator.js validates restored rows, keeps incomplete text, serializes saves, compares the last observed payload and retains the editor on errors. A successful write clears the warning. Pending or failed edits request the browser's navigation warning. |
| Other pages assume storage is usable | js/planner.js and js/honors.js consume validated views, report storage status and respond to external changes. Guards handle non-finite saved averages before formatting. Grading configuration stays in js/rules.js. |

## Storage, migration and recovery

The existing gwaData and gwaDraft keys and shape remain compatible. No new version property is required. The reader recognizes explicit version or schemaVersion equal to numeric 1. Other declared values block writes. Existing date and extension properties are opaque metadata. The audited project has no defined date schema.

A migration first copies exact source text to gwaData.phase1.original and checks it by reading it back. It verifies the current source before replacement and checks the written result. A different retained backup blocks replacement. Repeated reads of migrated records preserve IDs. Partial records yield a readable subset and block writes to the affected key. Parse, permission, or format failures also prevent replacement. Use the notice's export button to preserve readable raw text. Permission failures can prevent even a raw export until access is restored.

## Cross-tab behavior and known risks

Web Locks serialize cooperating tabs per key where supported. The fallback compares the observed string immediately before writing and verifies it afterward. A simultaneous writer in an unsupported browser or older application can still race. Semester and draft keys have independent writes. A saved semester can coexist with an uncleared draft if the second write fails. Check History before retrying that save. Conflicting draft text stays in the editor; copy wanted local edits before reloading. Browser shutdown and suppressed navigation warnings can still lose unpersisted input.

## Verification

- All six application scripts and both test scripts passed Node syntax checks. The 24 automated storage cases passed, covering validation, nested errors, migration stability and backup failures, stale and reordered deletes, read/write failures, incomplete drafts and conflicts.
- The isolated headless Edge suite passed Calculator add/remove, weighted result through saved History, semester save, Planner fill, Honors fill, History cancel, focus and two-tab deletion with an earlier record removed. It verified draft reload, quota failure with retained input, successful retry and conflict preservation. Malformed semester data stayed intact across all four pages.
- All four existing page destinations were reached using the navigation links. A keyboard Tab moved focus to an interactive element. No uncaught JavaScript exceptions were recorded. Console-level network diagnostics and screen-reader announcements were not exhaustively assessed.
- All 20 initial-page comparisons were byte-identical between baseline and implementation at 360, 390, 768, 1024 and 1440 CSS pixels, with no document-level horizontal overflow. The 40 PNGs are in tests/screenshots. These comparisons cover initial layouts. Failure and confirmation states were checked functionally. Firefox, Safari, physical mobile devices and assistive technology were not tested.
- Storage tests exercise the fallback and injected failures. The browser tests exercise cooperating same-origin Edge tabs. Neither suite proves atomicity with non-cooperating writers.

## Files and next phase

Application changes are limited to history.html and js/storage.js, js/calculator.js, js/history.js, js/planner.js and js/honors.js. Project deliverables include AGENTS.md, README.md, CHANGELOG.md, ROADMAP.md and tests/. See ROADMAP.md for the remaining calculation consistency work, About destination, policy confirmation and measured cleanup.
