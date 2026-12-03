# CvSU GWA & Grade Calculator

Serve this directory locally. For example, from a terminal in this folder run:

    py -m http.server 8000 --bind 127.0.0.1

Open http://127.0.0.1:8000/index.html. Use the same browser and origin to see the same saved data. The application runs as static files and has no package installation step.

## Tests

Run from the project root using Node.js 22 or newer:

    node --test tests/storage.test.cjs
    node tests/browser.cjs

The second command launches headless Edge, starts a loopback-only test server and creates a disposable browser profile. Set BROWSER_EXE to a Chromium-family browser executable if Edge is elsewhere. Git must be available to serve the original baseline commit for comparison. Screenshots are written under tests/screenshots. The tests use synthetic records.

## Recovering records

When a storage notice offers an export, download it before attempting repairs. It contains the original stored text, including unreadable or invalid rows. Save a separate copy before editing it. For a draft conflict, keep the tab with your local edits open and copy any wanted text before reloading. Browser permission or quota problems can be retried after resolving the cause. Avoid clearing site data as a troubleshooting step.
