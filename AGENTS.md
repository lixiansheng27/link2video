# AGENTS.md — link2video

## Project Overview

Python/Flask web app + CLI for downloading videos from Douyin, Bilibili, YouTube, and yt-dlp-supported platforms. Douyin uses a custom Playwright-based parser; other platforms use yt-dlp. The web UI is a single-page HTML served by Flask with inline JS (no build step, no frontend framework).

## Repository Layout

```
web_app.py          # Flask web server — routes, job management, file serving
main_api.py         # CLI download entry point — called as subprocess by web_app.py
main.py             # Standalone CLI entry point (direct usage)
input_parser.py     # URL extraction/normalization from share text
db.py               # SQLite persistence for video records (threading.Lock)
templates/
  index.html        # Main download page (inline CSS + JS, no framework)
  admin.html        # Admin/records management page
process/
  __init__.py       # Shared user-agent constant
  download.py       # Douyin file download with resume, rich progress bars
  douyin.py         # Douyin orchestration: parse → download via Playwright
  douyin_downloader_playwright_v6.py  # Playwright-based Douyin detail fetcher
  result.py         # Data model / JSON-to-dict converter for Douyin responses
  utils.py          # Crypto helpers (X-Bogus, ttwid, filename sanitization)
```

## Build / Run / Test Commands

### Install dependencies

```bash
pip install -r requirements.txt
playwright install          # first time only, for Douyin support
npm install                 # for biome linter (JS/HTML linting only)
```

### Run the web app

```bash
python web_app.py --host 127.0.0.1 --port 8000
# add --debug for Flask debug mode
```

### Run CLI download directly

```bash
python main.py <video-url-or-share-text>
python main_api.py <url> --output-dir ./out --output-json ./out/result.json
```

### Run tests

```bash
# All tests
python -m pytest

# Single test file
python -m pytest test_input_parser.py

# Single test case
python -m pytest test_input_parser.py::InputParserTests::test_direct_url_passthrough

# Alternative: unittest runner
python -m unittest test_input_parser
python -m unittest test_input_parser.InputParserTests.test_direct_url_passthrough
```

### Lint

```bash
# JS/HTML linting (biome)
npm run lint

# JS/HTML formatting
npm run format
```

No Python linter is configured (no ruff, flake8, pylint, or mypy config files exist).

## Code Style Guidelines

### Python

- **Version**: Python 3.10+ (uses `str | None` union syntax, not `Optional[str]`)
- **Encoding header**: Older files use `# -*- coding: utf-8 -*-`; newer files omit it
- **Imports**: stdlib first, then third-party, then local. No blank line enforcement between groups, but generally grouped. Use `from __future__ import annotations` when needed (see `input_parser.py`)
- **String quotes**: Single quotes for dict keys and short strings; double quotes also used — no strict rule
- **Naming**:
  - Functions/variables: `snake_case`
  - Classes: `PascalCase` (e.g., `Download`, `Result`, `Utils`)
  - Constants: `UPPER_SNAKE_CASE` (e.g., `JOBS`, `COOKIE_FILE_PATH`, `WEB_DOWNLOAD_DIR`)
  - Private helpers: `_leading_underscore` (e.g., `_utc_now_iso`, `_extract_douyin_video_id`)
- **Type hints**: Used on public function signatures (return types + params). Internal/private functions may omit them. Use `str | None` (not `Optional[str]`) for unions.
- **Docstrings**: Chinese docstrings are common (e.g., `"""根据链接判断所属平台"""`). English is also used in newer modules. Keep consistent within a file.
- **Error handling**: `try/except Exception` with `pass` for non-critical operations (e.g., db writes). Critical paths re-raise or return error dicts. Never use bare `except:`.
- **Logging**: Use `logging.getLogger("module_name")` for module loggers. `rich.console.Console` for CLI pretty output. Chinese log messages with bracket prefixes: `[  提示  ]:`, `[  错误  ]:`, `[  成功  ]:`.
- **Path handling**: Use `pathlib.Path` throughout. `Path(__file__).resolve().parent` for base dir.
- **Threading**: `threading.Lock` for shared state. Jobs dict protected by `JOBS_LOCK`. DB protected by `_db_lock`.
- **HTTP**: `requests` library for HTTP calls. Always set `timeout`. Use `stream=True` + `iter_content()` for large downloads.

### JavaScript (inline in HTML templates)

- **Formatter**: Biome with tab indentation, double quotes
- **Linter**: Biome with recommended rules
- **Style**: Vanilla JS, no framework. `const`/`let` (no `var`). `async/await` for fetch calls.
- **DOM**: Direct `document.getElementById()` references cached at top of script block.
- **Naming**: `camelCase` for functions and variables.
- **XSS**: Always escape user content via `escapeHtml()` before inserting into DOM.

### HTML/CSS

- **Templates**: Jinja2 via Flask's `render_template()`, but current templates use no Jinja2 syntax (pure HTML)
- **CSS**: Inline `<style>` in templates. CSS custom properties for theming (`--bg`, `--primary`, etc.)
- **Font**: Noto Sans SC (Google Fonts CDN) + system fallbacks

## Architecture Notes

- **Web download flow**: `POST /api/download` → creates job → spawns `threading.Thread` → thread runs `subprocess.run(main_api.py)` → polls via `GET /api/jobs/{id}` (1500ms interval)
- **Job state**: In-memory `JOBS` dict (not persisted across restarts). States: `queued → running → success|failed`
- **DB**: SQLite in `data/videos.db`. Used for persistent record-keeping (admin page), not for job state.
- **Douyin pipeline**: Playwright fetches page → extracts video detail JSON → downloads via `requests` streaming with resume support
- **yt-dlp pipeline**: Direct `yt_dlp.YoutubeDL.extract_info(download=True)`. Cookies from `cookies.txt` if present.

## Key Patterns to Follow

1. **New API routes**: Add to `web_app.py`. Use `@app.get`/`@app.post` decorators. Return `jsonify()` with appropriate HTTP status codes.
2. **New download handlers**: Follow the pattern in `main_api.py` — return a dict with `title`, `author`, `duration`, `cover_url`, `files` keys.
3. **File scanning**: Use `scan_downloaded_files()` in `main_api.py` to list output files.
4. **DB operations**: Add functions to `db.py`. Always use `_db_lock` for writes and `_get_conn()` with try/finally to close connections.
5. **Frontend changes**: Edit `templates/index.html` directly. No build step required.

## Biome Configuration (biome.json)

- Indent: tabs
- JS quote style: double quotes
- Linter: recommended rules enabled
- Ignored paths: `.venv`, `node_modules`, `__pycache__`, `downloads`
