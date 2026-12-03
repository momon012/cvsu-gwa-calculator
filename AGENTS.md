# AGENTS.md

## Scope and workflow

- Place this file at the project root alongside index.html. Read .github/copilot-instructions.md for existing project conventions and use the owner's current request to set task scope.
- Review the relevant pages, shared scripts, and persisted data before editing. During an audit-only task, wait for the owner's implementation approval before changing application code.
- Keep changes small and preserve the existing layout, styles, URLs, and working flows except where the approved change calls for different behavior.
- Report verified behavior separately from policy decisions, suspected issues, and optional improvements. Obtain the grading policy and rounding requirements before changing eligibility thresholds, exclusions, or precision rules.
- The Copilot instructions describe a generated-file provenance and reviewer header. Use truthful attribution and record human review only after it occurs.

## Architecture

| Path | Responsibility |
| --- | --- |
| index.html and js/calculator.js | Subject entry, live GWA, draft restore, semester saves |
| planner.html and js/planner.js | Manual or saved totals and target GWA projections |
| history.html and js/history.js | Saved semester details, cumulative GWA, confirmed deletion |
| honors.html and js/honors.js | GWA band and regular/transferee condition checks |
| js/rules.js | Grade and unit validation, honors configuration, weighted GWA and display rounding |
| js/storage.js | JSON persistence and access to browser localStorage |
| css/style.css | Shared mobile-first layout, design tokens, components and focus states |
| images/logo.png | Shared brand image |
| .github/copilot-instructions.md | Existing project conventions |

The current site uses static HTML, CSS, and classic JavaScript. Each page loads rules.js, storage.js, then its own page script. Page scripts use the shared CVSU_RULE_FUNCTIONS and CVSU_STORAGE objects, and some rules constants are referenced directly on window. About appears in the navigation and has no file in the audited snapshot.

## Data and calculations

- Keep persistence behind js/storage.js. gwaData contains a semesters array with objects shaped as { id, name, subjects }. Saved subjects use { name, units, grade, countsTowardGWA } with numeric units and grade and a Boolean count flag.
- gwaDraft contains { subjects, semesterName }. Draft rows retain raw text for units and grade so unfinished edits can be restored.
- Treat persisted records as untrusted input. Preserve valid records across changes, handle unavailable storage and invalid records explicitly, and test old data before changing keys or schema.
- Use weighted grade points divided by counted units. A counted row requires countsTowardGWA to be true and valid units and grade. The configured grade scale is 1.00 through 5.00, with 3.00 as the passing boundary.
- Keep calculation and formatting separate. Preserve precision for arithmetic and test boundaries against the approved rounding behavior. js/rules.js currently contains orientation-derived honors values and an unset regular lowest-grade rule.

## Implementation conventions

- Use plain HTML, CSS and JavaScript. Keep CSS external in css/style.css and scripts external in js/. The project has no package manifest, build step, linter, or test runner. Add tooling or dependencies only when the project requirements call for them.
- Use addEventListener, classList and semantic HTML. Render user-entered text through textContent or DOM creation. Avoid innerHTML, inline event handlers, inline styles, and element.style.
- Keep the shared page shell and page-specific aria-current navigation state consistent. Preserve meaningful image alternatives, programmatic field names, error associations, and visible keyboard focus.
- Reuse the shared stylesheet tokens and system font. Keep the green and sand shell, flat square cards with a green border, current spacing scale, and purple focus, active navigation and large results. Preserve usability at 360px and on desktop.

## Verification for future changes

- Serve the repository root over local HTTP and use one origin for all pages so saved data is shared. No existing build, lint, or automated test command is configured. If Node.js is available, use node --check on changed scripts as a syntax check.
- Smoke-test navigation and page initialization. Use a fresh browser profile or isolated test origin for storage checks.
- Verify calculator add/remove, exclusion overrides, validation, draft reload, and saved semester creation. Verify weighted GWA, excluded rows, no counted rows, fractional units, and boundary cases relevant to the change.
- Verify history totals and subject details, delete/cancel, stale tabs, rejected storage writes, and malformed data recovery. Check that valid existing data survives.
- Verify Planner manual and saved-data flows, stale output and target boundaries. Verify Honors no-data, saved GWA, 4.00 grades, configured cutoffs and transferee inputs. Record policy-dependent expectations as pending until confirmed.
- For UI changes, compare the affected pages at 360px and desktop and check keyboard use, focus, and status announcements. Record which checks ran and which remain unverified.
# Phase 1 storage conventions

Use CVSU_STORAGE.read(key) when the operation depends on the read state. Only missing or fully valid storage permits academic writes. A partially readable snapshot is for display only. Keep raw text available for export. The current envelope stays unversioned and accepts explicit version 1. Other declared versions are protected.

All semester mutations reload the current collection under the gwaData Web Lock when available. Use changeSemester with the original displayed record for deletion. Compare its ID and complete validated snapshot before writing. Draft writers must provide the exact previously observed raw text. Keep the per-tab draft queue ordered. Browsers without Web Locks use immediate compare-before-write and read-back verification. These checks cannot guarantee atomicity with other tabs or older code.

Identifier migration saves one verified raw copy at gwaData.phase1.original before replacing gwaData. A different existing backup blocks another migration. Preserve unknown JSON properties. A free-form draft field may contain incomplete input. Recovery notices offer an original-text download. Review the exported file offline before undertaking any manual repair. A migration backup can also be saved from the browser storage inspector. Keep originals until restored data has been verified.

Run the storage and isolated browser checks described in README.md for persistence and navigation changes.
