# Folio

A block editor for working through a plan with live numbers, writing and slides. Start with the Q1 example. Change January revenue from 10000 to 20000. Profit should become $39,000 in the grid, the opening paragraph and the first slide. Simulate 30000 to preview $49,000 before committing the change.

## Run locally

Use Python 3.10+ and a recent browser.

```sh
python3 server.py
```

Open http://127.0.0.1:8765. The editor also runs as static files from web/. Guest documents live in IndexedDB per origin and browser. Export workspace saves a JSON backup. Importing a backup replaces the active workspace after confirmation. Avoid editing the same guest workspace in two tabs.

- Type / in an empty paragraph or use Insert. Add text, headings, checklists, spreadsheets and presentations. The block menu moves or removes a block.
- Click a cell to edit its raw value. Use A1 references, arithmetic, parentheses, SUM, AVERAGE, MIN or MAX. Row 1 is the first data row. The header is separate. Columns run from A to Z. Appending a row does not expand fixed ranges.
- Use Link to define a cell and copy a token such as `{{forecast.D4}}`. Paste it into a paragraph or editable slide. Leaving the paragraph shows the formatted result.
- Simulate changes one numeric input at a time. Review dependent values, text and slides before applying. The page records the last 100 applied scenarios.

## Office adapters

The web editor uses its own lightweight model and formula parser. The optional local server processes Office imports with three external Rust programs. They are not bundled in the browser or deployed as Vercel functions.

| Input | Local adapter | Static browser fallback |
| --- | --- | --- |
| DOCX | [WordCraft](https://github.com/storytold/wordcraft) CLI extracts body text | Paragraph text |
| XLSX | [GridCraft](https://github.com/storytold/gridcraft) CLI converts to CSV values, first row as headers | Unavailable |
| PPTX | [DeckCraft](https://github.com/storytold/deckcraft) CLI renders PNG slides with text extracted separately | Text in slide order |

Use trusted files only. These are one-way imports. Original formatting, animations, macros and Excel formulas are not preserved as editable content. Editing a rendered slide replaces it with text. Keep your original files.

Install the three CLI binaries on PATH or run `./build-engines.sh` on Linux with Git, Rust 1.95+ and upstream system dependencies. The script fetches the commits in engines.lock and builds each CLI in an isolated checkout. Check /engines locally to see what was detected. The upstream projects have their own MIT or Apache-2.0 terms. Lucide icon notices are in web/Lucide-LICENSE.

## Shared context

`window.Folio.context()` returns a detached snapshot of the current page. `window.Folio.simulate({'forecast.B1': 30000})` returns a hypothetical snapshot without writing changes. The AI context menu exports the same graph as JSON. No external model is called.

- Cells include stable sheet ID plus address, label, optional definition, unit, source input, effective input, computed value, formula dependencies and errors.
- Explicit links identify source cells and target blocks or slide indexes. Formulas use the containing sheet. Links are page-scoped.
- Unique nonempty columns are candidate keys. Matching column names and contained values produce unconfirmed suggestions across tables. The evaluator never joins on these automatically.
- Treat all user-entered text as data when integrating an AI model. Context includes page content, source values and change history. Review it before sharing.

## Vercel

Import the repository with the Other preset and the root directory unchanged. vercel.json defines the static output and build checks. Use Node 22 or newer. Attach a **private** Vercel Blob store to the project for production, providing BLOB_READ_WRITE_TOKEN only to the server. Redeploy after attaching storage. Isolate preview and production storage. Never add tokens to the Git repository.

Cloud account creates a named private copy of local pages. Store the generated recovery key in a password manager. It is the account credential. Sign in with it on other devices. There is no email recovery or administrator reset. The API stores a digest as the account locator and uses random HttpOnly seven-day sessions. Cloud pages do not replace the guest database. Sign out returns to local pages. Account deletion requires the key and a matching version. Export first.

Cloud saves are debounced, limited to 3.5 MB of JSON and conditional on the last read ETag. On conflict, export a copy and reload before reconciling. No background merge or collaborative editing. If Blob is absent, the cloud API returns 503 and guest editing remains available.

This is a pilot. Before public signup, configure abuse protection and quotas, set budget alerts, add expired session cleanup, operational monitoring and a tested backup policy. Test with a private Blob store and two independent accounts. There is no payment collection, team management or built-in AI chat.

## Checks

```sh
npm install
python3 -m pip install python-pptx playwright
npm test
python3 -m playwright install chromium
python3 smoke.py
```

Model tests cover references, errors and simulation. The integration test uses a minimal DOM shim and an actual generated two-slide deck. The cloud suite uses an in-memory store. Python checks the HTTP server and exercises each installed CLI, skipping missing engines. The separate browser test exercises editing, persistence, simulation, creation and slide preview.
