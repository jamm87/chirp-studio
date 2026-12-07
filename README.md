# CHIRP Studio

**A new interface for [CHIRP](https://www.chirpmyradio.com), the free software for programming amateur radios.** Download your radio, see what it holds, name its channels, add frequencies from your lists and upload it again.

> CHIRP Studio is an unofficial fork. Every radio driver, the memory checks, band plans and file formats come from CHIRP, started by Dan Smith (KK7DS) and written by the CHIRP contributors. Problems with a radio driver belong to the [CHIRP project](https://www.chirpmyradio.com/projects/chirp/issues); problems with this interface belong here.

<p align="center"><img src="docs/webui/social-preview.png" alt="CHIRP Studio" width="720"></p>

## What it adds

- **A clearer editor**: a table you use like a spreadsheet, with undo, drag to reorder, bulk edit, and every problem explained with a one-click fix.
- **Frequency library**: starts with the open lists of [Radio España (radio-repo)](https://github.com/jamm87/radio-repo); add your own lists as CSV, Excel or a link. It shows only what your radio can use and, if you say where you are, what is near you.
- **Your own list from a template**: download it, fill it in by hand or with an AI assistant, and add it. See [docs/webui/LISTAS.md](docs/webui/LISTAS.md).
- **Identify**: suggests names for the frequencies stored in your radio.
- **Safer uploads**: reads and keeps what the radio holds before writing to it.
- **Repeated frequencies**, unnamed memories and memories to fix, each in its own view.
- **Spanish and English**, two interface levels (Simple and Pro), light and dark.

## Run it

Python 3.10 or newer.

```bash
git clone https://github.com/jamm87/chirp-studio.git
cd chirp-studio
python -m venv .venv
.venv/Scripts/activate          # macOS / Linux: source .venv/bin/activate
pip install -e ".[web]"
python -m chirp.webui           # opens a desktop window
python -m chirp.webui --browser # or use it in your browser
```

There are no installers yet. How to build them for Windows and macOS is in [docs/webui/DISTRIBUTION.md](docs/webui/DISTRIBUTION.md).

The original CHIRP interface is still here: `python chirpwx.py`.

## Documents

- [LISTAS.md](docs/webui/LISTAS.md): frequency lists, the template and AI prompts (Spanish).
- [CREDITS.md](docs/webui/CREDITS.md): what comes from CHIRP and what CHIRP Studio adds.
- [SECURITY.md](docs/webui/SECURITY.md): how the local server is protected.
- [DISTRIBUTION.md](docs/webui/DISTRIBUTION.md): building installers.

## Licence

GNU General Public License v3, like CHIRP (see [COPYING](COPYING)). The Radio España lists are fetched from their repository under the MIT licence.

---

*Developer notes from CHIRP: [developer documentation](https://chirpmyradio.com/projects/chirp/wiki/Developers), [driver notes](https://chirpmyradio.com/projects/chirp/wiki/DevelopersDriverNotes).*
