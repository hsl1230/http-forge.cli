# HTTP Forge Capture — Browser Traffic to API Tests

`http-forge capture` records real browser traffic into a HAR 1.2 archive and can turn that
traffic into HTTP Forge requests, assertions, and runnable collections. This guide explains
what the feature provides, how to set it up, and how to troubleshoot the common Playwright
issues.

## What `capture` provides

- **Record real browser traffic** into a HAR 1.2 file (`capture.har`) using Playwright.
- **API-only by default**: static/page requests (images, scripts, stylesheets, fonts,
  documents, media) are pruned from the HAR. Pass `--all` to keep everything.
- **URL filtering** via `--filter <text>` (case-insensitive substring match on the URL,
  like Chrome DevTools Network filtering).
- **Extract API calls** from the recorded traffic (method, URL, headers, query, cookies,
  request body, and observed response status/content-type/body).
- **Match existing requests on HAR import**: captured requests that match an existing
  defined request are recorded as request history under the environment whose configured
  host matches the captured host (a new environment is created when none matches).
  Unmatched captures are created as requests in a new collection, grouped by hostname.
- **Generate HTTP Forge requests** from unmatched recorded calls, grouped by hostname into folders.
- **Generate assertions** from observed responses (status code, content type, JSON body
  shape) via `--assertions` or the combined `--generate` flow.
- **Combined flow** (`--generate` / `--run`) that captures, records matched requests as
  history, creates a collection for unmatched captures, and optionally executes the
  generated collection against a live server.
- **Optional interactivity** (`--interactive`) to log in, click through flows, and then
  stop capture manually.

The resulting collection can be run headlessly (`http-forge run collection`), imported
into the VS Code extension, or consumed by `http-forge inventory build --har`.

## Prerequisites

- **Node.js 20+** (Node 24 recommended). Playwright’s CLI does not run on Node 18.
- **Playwright** as an optional peer dependency:
  ```bash
  npm install --save-dev playwright
  ```
- **System libraries** for the browser. On Debian/Ubuntu:
  ```bash
  sudo apt-get install -y libavif13
  ```
  Or use Playwright’s helper (run it under Node 24):
  ```bash
  export PATH=/home/henry/.nvm/versions/node/v24.19.0/bin:$PATH
  npx playwright install-deps
  ```

## Install browsers

Install the Chromium build that matches your Playwright package:

```bash
export PATH=/home/henry/.nvm/versions/node/v24.19.0/bin:$PATH
cd /path/to/your/project
npx playwright install chromium
```

If you already have a browser installed (Chrome/Chromium), you can skip this and pass
`--executable-path` instead (see below).

## Basic usage

```bash
# Record API traffic to capture.har (non-API resources are filtered out)
http-forge capture --url https://app.example.com --out capture.har

# Keep only requests whose URL contains a text (case-insensitive, like DevTools)
http-forge capture --url https://app.example.com \
  --filter "telus.prod.g.telustvplus.com" --out capture.har

# Keep every request including images/scripts/CSS/documents
http-forge capture --url https://app.example.com --all --out everything.har

# Keep the browser open while you interact, then press Enter to stop
http-forge capture --url https://app.example.com --interactive --out login.har

# Wait 3s after page load before closing
http-forge capture --url https://app.example.com --wait 3000 --out capture.har
```

After capture, HTTP Forge prints a summary:

```
Captured 42 request(s) to capture.har
Filtered out 318 non-API request(s) (use --all to keep them)
Hosts: api.example.com, cdn.example.com

Next steps:
  http-forge inventory build --har "capture.har"
  http-forge import collection --har "capture.har" --name "Captured API" --assertions
```

`--filter` and `--all` can be combined (`--all --filter "api.example.com"`) to keep
static resources too while still restricting the capture to matching URLs.

## HAR import behavior

Both `http-forge import collection --har <file>` / `capture --generate` and the VS Code
**Import HAR Archive** command match each captured request against requests already
defined in the workspace (method + URL path template, including `:param` / `{{var}}`
segments and path parameter constraints):

- **Matched capture** → recorded as request history under the existing request. The
  history environment is selected by matching the captured URL host against URL-valued
  environment variables (for example `baseUrl`); if no environment matches the host,
  a new environment named after the host is created with `baseUrl` set to that origin.
- **Unmatched capture** → created in a new collection (grouped into hostname folders), as
  before. If every capture matched, no new collection is created.

Example: if an existing request is `GET {{baseUrl}}/:tenant/.../MEDIAROOM/RECORDING` and
the capture contains that URL against `telus.prod.g.telustvplus.com`, the capture becomes
history on that existing request under a `telus.prod.g.telustvplus.com` environment.

## Combined capture → generate flow

Turn the captured traffic into a collection (with assertions derived from observed
responses) in one command:

```bash
# Create "Captured API" collection from the capture
http-forge capture --url https://app.example.com --generate --name "Captured API"

# Create and immediately run the collection
http-forge capture --url https://app.example.com --run

# Run against a different base URL
http-forge capture --url https://app.example.com --run --name "Checkout API"
```

The `--generate` flow captures, records matched requests as history (creating an
environment if the captured host has no matching environment), and creates a collection
only for unmatched captures. If every captured request matched an existing request, no
new collection is created and `--run` does nothing.

Equivalent two-step flow:

```bash
http-forge capture --url https://app.example.com --out capture.har
http-forge import collection --har capture.har --name "Captured API" --assertions
http-forge run collection "Captured API" --env dev
```

## Command options

| Option | Description |
|---|---|
| `--url, -u <url>` | Page URL to open (required) |
| `--out, -o <file>` | Output HAR file (default: `capture.har`) |
| `--workspace <path>` | Workspace folder used to resolve Playwright (default: cwd or `$HTTP_FORGE_WORKSPACE`) |
| `--playwright-path <dir>` | Explicit `node_modules` directory containing Playwright |
| `--executable-path <file>` | Explicit Chromium/Chrome executable (skips Playwright browser resolution) |
| `--headed` / `--headless` | Show or hide the browser (headless by default) |
| `--interactive` | Keep the browser open until Enter is pressed (implies headed) |
| `--wait <ms>` | Wait after page load before closing (default: `1000`) |
| `--timeout <ms>` | Navigation timeout (default: `30000`) |
| `--all` | Keep all requests instead of only API requests (`xhr`/`fetch`) |
| `--filter <text>` | Keep only requests whose URL contains `<text>` (case-insensitive) |
| `--generate` | Import the capture (matched requests → history; unmatched → collection) and derive post-response assertions from observed responses |
| `--run` | Run the generated collection after import (implies `--generate`) |
| `--name, -n <name>` | Collection name for `--generate` (default: `Captured API`) |

## Troubleshooting

### `Executable doesn't exist at .../chromium-XXXX/chrome-linux64/chrome`

The Playwright package resolved by `http-forge capture` does not match the installed
browsers. This usually happens when multiple Playwright versions are installed.

**Fix 1 — point at the node_modules that owns the installed browsers:**

```bash
http-forge capture \
  --url https://app.example.com --out capture.har --interactive \
  --playwright-path /path/to/project/node_modules
```

**Fix 2 — use an already-installed browser:**

```bash
http-forge capture \
  --url https://app.example.com --out capture.har --interactive \
  --executable-path /home/henry/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome
```

(Use the path printed by `npx playwright install`.)

**Fix 3 — run Playwright under Node 24:**

```bash
export PATH=/home/henry/.nvm/versions/node/v24.19.0/bin:$PATH
cd /path/to/project
npx playwright install chromium
```

### `Playwright is required for HAR capture`

Playwright is not installed or not resolvable from the workspace. Install it:

```bash
npm install --save-dev playwright
```

Or pass an explicit module directory:

```bash
http-forge capture --url https://app.example.com --out capture.har \
  --playwright-path /path/to/node_modules
```

### Host system is missing dependencies (`libavif13`, etc.)

Install the system libraries Playwright needs:

```bash
sudo apt-get install -y libavif13
```

Or run Playwright’s helper under Node 24:

```bash
export PATH=/home/henry/.nvm/versions/node/v24.19.0/bin:$PATH
npx playwright install-deps
```

### Capture completed but no requests were recorded

- The page may have used cached responses. Try `--interactive` and interact with the
  page before pressing Enter.
- Increase `--wait` to allow late XHR/fetch calls to finish.
- Check the `--timeout` value if navigation failed.

## Related commands

- `http-forge inventory build --har capture.har` — build a source-agnostic inventory from the capture.
- `http-forge import collection --har capture.har --name "Captured API" --assertions` — match existing requests as history and import unmatched captures into a collection with assertions.
- `http-forge generate-from-har --har capture.har --collection "Captured API" --assertions` — same HAR import matching/history behavior, with `method + URL` deduplication.
- `http-forge run collection "Captured API" --env dev` — run the generated collection.
