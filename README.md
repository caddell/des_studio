# DES Studio

A browser-based discrete event simulation studio for teaching. Models are drawn on a canvas,
compiled to a readable SimPy script, and run in the browser with Pyodide. The code a cadet sees
for each block is the code that runs.

## Use

Open `dist/DES_Studio.html` in Chrome, Edge or Firefox. The first load needs internet to fetch
Pyodide from jsDelivr; SimPy 4.1.2 is embedded. No install, no server.

## Build

```
python3 build.py      # writes dist/DES_Studio.html
```

Sources are in `src/`: `shell.html` (layout and CSS), `runtime.py` (shared SimPy library),
`codegen.js` (model JSON to SimPy), and the UI modules `a_core.js` through `h_boot.js`.

## Tests

```
python3 tests/test_engine.py              # engine acceptance tests (needs node and simpy)
node tests/browser_tests.js <puppeteer dir> <pyodide URL>   # headless Chrome UI tests
```

## Versioning

`VERSION` holds the semantic version shown in the app. Each release is tagged `vX.Y.Z`.
See `CHANGELOG.md`.
