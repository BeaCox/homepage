# Homepage

Astro-powered bilingual personal homepage for [BeaCox](https://beacox.space).
Content is written in Markdown, then rendered into a profile introduction,
sticky chapter navigation, project cards, timeline sections, CVE lists,
dark/light themes, and responsive layouts.

**Live:** [beacox.space](https://beacox.space)

## Features

- Chinese and English routes: `/` and `/en/`
- Content-driven sections from `src/content/{zh,en}`
- Profile introduction with research interests and responsive chapter navigation
- Markdown layouts for about, prose, timeline, CVEs, and projects
- Shared CDN cache for GitHub stars, languages, and topics
- Dark/light theme toggle with local preference persistence
- Footer source link configured from shared profile data

## Content Model

Page chapters live in paired Markdown files:

```text
src/content/zh/*.md
src/content/en/*.md
```

Each file starts with frontmatter:

```md
---
title: Projects
order: 45
kind: projects
draft: false
---
```

Frontmatter fields:

- `title` — section heading and navigation label
- `shortTitle` — optional shorter navigation label for narrow screens
- `order` — numeric section order; it does not need to be consecutive
- `kind` — section layout; one of `about`, `prose`, `timeline`, `cves`, `projects`
- `draft` — optional; set to `true` to hide the section
- `subsections` — optional nested navigation items with stable `id` and localized `title`
- `projects` — required only for `kind: projects`

Use the same filename and similar `order` values in both language directories.
The filename becomes the section anchor: `projects.md` becomes `#projects`.

Shared profile and interface text lives in `src/i18n/locales.ts`.

## Layouts

### About

Each language must contain exactly one `kind: about` section. Its Markdown contains the introduction
and a short line of research interests displayed alongside the avatar.

### Prose

Use `kind: prose` for ordinary Markdown content. Headings, paragraphs, links,
lists, emphasis, and blockquotes are supported.

### Timeline

Use `kind: timeline`. Each level-three heading starts a dated entry. Any
paragraphs, lists, and blockquotes that follow belong to it until the next
level-three heading:

```md
### 2025–2028

Shanghai Jiao Tong University  
**M.Eng.** in Cyberspace Security
```

### CVEs

Use `kind: cves`. Level-three headings start disclosure groups, and level-four
headings name projects or vendors. Links labeled with a CVE or GHSA ID become
badges and contribute to the disclosure count once per ID.

```md
### IoT Devices

#### D-Link

- [CVE-2024-7357](https://www.cve.org/CVERecord?id=CVE-2024-7357)
- [CVE-2025-4841](https://www.cve.org/CVERecord?id=CVE-2025-4841)
```

### Projects

Use `kind: projects` and define cards in frontmatter:

```yaml
---
title: Projects
order: 45
kind: projects
projects:
  - repo: BeaCox/PastePilot
    logo: pastepilot.png
    logoStyle: framed
    description: A lightweight macOS clipboard manager built for developers.
    language: Swift
    topics:
      - clipboard
      - macos-app
      - swift
---
```

Project logos live under `src/assets/projects/` and use their filename in
frontmatter, so `pastepilot.png` maps to
`src/assets/projects/pastepilot.png`. Astro optimizes these images at build
time. Set `logoStyle` to `framed` for a background and border or to `padded`
to compensate for extra whitespace in the logo. Each card links to its GitHub
repository and renders its localized description and initial metadata from Markdown.

Keep the project metadata and disclosure links in the same order in both
languages. `npm test` checks that these fields and links match.

## Performance Notes

- The site serves Spectral and LXGW WenKai Lite as hashed Astro assets. The
  Chinese homepage uses a small WenKai subset for the introduction and headings,
  then loads additional Unicode ranges as the text requires. Editing these
  sections does not require rebuilding the font files.
- When the cards approach the viewport, the browser requests
  `/api/projects.json` once for all projects. On Vercel this endpoint fetches
  the public GitHub REST API for the repositories listed in published project
  sections. Both languages share the response. Vercel caches a successful
  response for 12 hours and can serve it for a further day while a visit
  triggers revalidation. An upstream error can use a previously cached response
  for up to seven additional days.
- If some repositories fail, the endpoint returns the successful entries with
  a one-minute cache. A complete outage returns a 503. Cards without a result
  keep their Markdown metadata.
- Vercel caches hashed `/_astro/` assets for one year. Unversioned files such as
  favicons use Vercel's default cache behavior.

## Development

Use Node.js 22 to match the current Vercel adapter runtime.

```bash
npm ci
npm run dev
```

Useful scripts:

```bash
npm run dev      # start Astro dev server
npm test         # run the layout and bilingual content tests
npm run check    # check Astro and TypeScript files
npm run build    # build static output into dist/
npm run preview  # preview the production build locally
```

GitHub Actions runs the tests, type checks, and build on pull requests and pushes to `main`.

## Deployment

The repository is configured for Vercel in `vercel.json`:

- Framework: Astro
- Build command: `npm run build`
- The Vercel build (`VERCEL=1`) generates pre-rendered pages and a metadata
  function in `.vercel/output/`. Local static builds write `dist/` with a
  build-time metadata snapshot for `npm run preview`.

The GitHub API works without credentials. To increase the available quota, set
`GITHUB_TOKEN` in the Vercel project's environment variables. A fine-grained
token with read-only repository metadata access is sufficient for the public
repositories. The token is used by the server and stays out of client assets.

The deployed sharing image is `public/og-image.png`. To regenerate it after
editing `src/assets/og-image.svg`, open the SVG in Firefox and capture it at
1200 × 630. From the repository root, Firefox can also export it headlessly.

```bash
og_profile=$(mktemp -d)
firefox --headless --profile "$og_profile" --window-size 1200,630 \
  --screenshot "$PWD/public/og-image.png" "file://$PWD/src/assets/og-image.svg"
```

On macOS, use `/Applications/Firefox.app/Contents/MacOS/firefox` if `firefox`
is unavailable on your `PATH`.

## Project Structure

```text
src/assets/            Images and fonts processed by Astro
src/components/        Page, section, and project renderers
src/config/sections.ts Markdown discovery and section sorting
src/content/           Bilingual Markdown content collections
src/i18n/              Shared locale and profile data
src/layouts/           Base HTML layout
src/pages/             Chinese and English routes, 404 page, and metadata API
src/styles/global.css  Theme, layout, and responsive styles
public/                Static assets served as-is
vercel.json            Vercel build and output settings
```

## License

[MIT](LICENSE)
