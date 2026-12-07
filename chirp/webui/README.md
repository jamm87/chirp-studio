# CHIRP Studio (`chirp-web`)

A web front end for CHIRP that lives next to the wxPython UI and
reuses the same drivers, image formats, CSV import/export and validation.

## Run it

```
pip install -e ".[web]"
chirp-web                 # desktop window (pywebview / WebView2 on Windows)
chirp-web --browser       # serve to your normal browser instead
chirp-web file.img        # open files at start
```

Useful flags: `--port N`, `--config-dir DIR`, `--fakes` (fake radios and
serial ports for testing), `--lang es`.

The server only listens on 127.0.0.1 and every request needs the per-launch
token that is passed to the window in the URL fragment.

## What is where

| Area | Files |
|------|-------|
| HTTP server, token, SSE events | `server.py`, `app.py` |
| RPC methods | `api.py` |
| Open radios, undo history | `document.py`, `session.py` |
| Memory operations (insert, delete/shift, drag-move, sort, cluster, copy/paste, export) | `memops.py` (ported from `wxui/memedit.py`) |
| Filter query language | `memquery.py` (ported from `wxui/memquery.py`) |
| Ports, models, download/upload jobs, backups | `radio_io.py` (ported from `wxui/clone.py`) |
| Frequency library (files and links; Radio España lists by default) | `library.py`, `tables.py` |
| List template (CSV and Excel) | `templates.py` |
| Online sources (RepeaterBook, przemienniki, DMR-MARC, satellites, RadioReference): field schemas and params | `sources.py` (forms from `wxui/query_sources.py`) |
| Printable memory list | `printing.py` |
| Bug report zip (log, redacted config, image) | `bugreport.py` |
| Preferences | `webui_prefs.json` next to `chirp.config` |
| Frontend (vanilla ES modules, no build step) | `static/` |

## Frequency library

New users start with the open lists of the Radio España project
(github.com/jamm87/radio-repo). Anyone can add their own lists: a CSV or
Excel file on this computer, or a link to a CSV, Excel or JSON file. Columns
are recognised by their names in English or Spanish (`tables.py`); the
template in `templates.py` (also in `docs/webui/`) has them all. See
`docs/webui/LISTAS.md` for the template and AI assistant prompts.

Rows are cached in the CHIRP config folder (`webui_library.json`) so the
library works offline. Compatibility with the session radio uses
`import_logic.import_mem` and `validate_memory`, like pasting does.

## Tests

```
pytest tests/unit/test_webui_*.py
```
