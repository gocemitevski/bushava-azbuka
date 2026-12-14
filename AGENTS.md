# AGENTS.md - Guidelines for Agentic Coding in Bushava Azbuka

## Project Overview

This is a digitized version of the Macedonian children's alphabet book "Бушава азбука" (Bushava Azbuka) by Goran Stefanovski, illustrated by Dušan Petričić. The project is a Jekyll-based static website with Bootstrap 5, SCSS, and PWA support.

## Build Commands

### Node.js/npm Commands

```bash
npm install           # Install dependencies (run after cloning)
npm run build         # Build optimized CSS from SCSS (compressed)
npm run watch         # Watch mode for SCSS (generates source maps)
npm run copy-js       # Copy Bootstrap JS to assets/js
```

### Jekyll Commands

```bash
bundle install        # Install Ruby dependencies
bundle exec jekyll serve --incremental   # Start local server
jekyll build          # Build for production
```

Note: `jekyll serve` overrides `site.url` to `http://localhost:4000` when `Jekyll.env` is `development` (the default), so local pages link to localhost. `jekyll build` always uses the production `site.url` from `_config.yml`; exporting `JEKYLL_ENV=production` makes `serve` keep the production URL too.

### Running a Single Test

There are no test frameworks configured. The `npm test` command exits with error:

```bash
npm test  # Outputs: "Error: no test specified" && exit 1
```

To add tests, consider adding a framework like Jest for JavaScript or a Ruby testing gem.

## Code Style Guidelines

### General Structure

- Jekyll templates in `_layouts/` and `_includes/`
- SCSS partials in `assets/scss/` (prefixed with `_`)
- Main entry: `assets/scss/main.scss`
- Service worker: `sw.js` (PWA caching logic)

### SCSS Guidelines

1. **File Organization**: Partial files start with underscore (`_variables.scss`, `_mixins.scss`)
2. **Import Order**: Mixins first, then Bootstrap, then custom components (see `main.scss`)
3. **Variables**: Follow Bootstrap's `$component-state-property-size` formula
4. **Naming**: Use kebab-case for variables and CSS classes (e.g., `$primary-bg-subtle`)
5. **Defaults**: Use `!default` for overridable variables
6. **Color System**: Follow Bootstrap's color scale (100-900)
7. **Comments**: Use `//` for single-line, `/* */` for multi-line; use scss-docs markers for variables

### JavaScript

1. **sw.js**: Service worker using ES6+ (const, arrow functions), camelCase, cache-first strategy for static assets. Liquid-processed (front matter + `site.*` variables) — validate the built output (`node --check _site/sw.js`), not the source, which contains `{{ }}` tags and won't parse as JS
2. **content.js**: Vanilla JavaScript (no jQuery), ES6+, camelCase, DOM manipulation via native APIs; loaded via `<script defer>`. SPA navigation for letters and the home brand (`switchLetter`) with `currentRequestId` race protection and unified nav highlighting via `setActiveNavItem(url)`. Background audio preference persists in `localStorage` (`isUnmuted`) and is applied on the first pointer or keyboard activation (the audio toggle and video opener are excluded). The background video does not autoplay when reduced motion is requested or the connection reports Save-Data, 2G or 3G. The video modal restores only the pre-modal audible state; opening or closing it never applies a pending preference

### HTML (Jekyll/Liquid)

1. **Syntax**: Liquid tags for templating: `{{ variable }}`, `{% tag %}`
2. **Includes**: Use `_includes/` for reusable components (navbar, footer, scripts)
3. **Layouts**: Use `_layouts/` for page templates (default.html, bukva.html)

### File Naming Conventions

- SCSS partials: `_filename.scss`
- Jekyll layouts: `layout-name.html`
- Includes: `component-name.html`
- Service worker: `sw.js`

### Formatting

- Indentation: 2 spaces for SCSS and JavaScript
- No trailing whitespace
- Maximum line length: 120 characters (soft limit)
- Use semicolons in JavaScript

### Asset Management

- CSS: Generated from SCSS via `npm run build`
- JS: Vanilla JS (`content.js`) and Bootstrap JS (minified copy from node_modules)
- Fonts: FreeSerif WOFF/WOFF2 in `assets/free-serif/`
- Images: Optimized PNGs and SVGs in `assets/`
- Video: H.264 and WebM formats for compatibility

## Project Structure

```
├── _includes/        # Reusable HTML partials
├── _layouts/         # Page templates (default.html, bukva.html)
├── _data/            # Jekyll data files
├── _bukvi/           # Letter pages (generated content)
├── assets/
│   ├── scss/         # SCSS source files (_*.scss, main.scss)
│   ├── js/           # JavaScript (bootstrap.min.js, content.js)
│   ├── sliki/        # Images
│   ├── video/        # Video files
│   └── free-serif/  # Web fonts
├── manifest.json     # PWA manifest
├── _config.yml       # Jekyll configuration
├── sw.js             # Service worker (PWA)
├── Gemfile           # Ruby dependencies (Jekyll)
└── package.json      # Node.js dependencies
```

## Common Tasks

### Adding a New Letter Page

1. Create Markdown file in `_bukvi/` (e.g., `32-ѥ.html`)
2. Set `layout: bukva` and define letter info in front matter
3. Letters are auto-generated based on content

### Modifying Styles

1. Edit SCSS partial in `assets/scss/`
2. Run `npm run watch` to see changes live
3. Run `npm run build` to generate production CSS

### PWA Updates

- Edit `sw.js` source to change cache strategy, precache filters, or handlers
- The cache name and precache list are auto-generated from Jekyll data at build time (`site.time` for the cache version; `site.bukvi` + `site.static_files` for resources)
- Rebuild with `jekyll build` (or `serve`) after editing so the Liquid output regenerates
- Service worker picks up on the next page load via `skipWaiting`, creating a new `cache-*` cache and pruning old ones

## Important Notes

- AGENTS.md excluded from Jekyll build (in `_config.yml`) to avoid Liquid syntax errors
- No automated tests
- Dark mode disabled (`$enable-dark-mode: false`)
- Use `bundle exec` for Jekyll commands to ensure correct gem versions
- Video compression: Use H.264 (CRF 30) and VP9 (CRF 50) for compatibility

## Editor Settings (if applicable)

- Use 2-space indentation
- Set encoding to UTF-8
- Line endings: LF (Unix)

## Technical Details

### Dependencies

- **Ruby**: github-pages (pins Jekyll 3.10.0), jekyll-feed, webrick
- **Node.js**: sass, bootstrap
- **CSS Framework**: Bootstrap 5 (customized, dark mode disabled)

### Jekyll Configuration

- Markdown processor: kramdown
- Collections: `bukvi` (letter pages)
- Sass directory: `assets/scss`
- Output style: compressed

### PWA Configuration

- Service worker: `sw.js` (Liquid-processed; has `---` front matter)
- Cache strategy: Cache-first for static assets
- Precache list: Auto-generated from `site.bukvi` and `site.static_files` (asset extension whitelist, `assets/` path filter)
- Only the WebM background intro is precached for offline playback; the MP4 fallback is fetched online and is not cached (media range/206 responses are skipped by the fetch handler). Precaching both formats would add ~3 MB
- Cache invalidation: New cache name from `site.time` on each build; old `cache-*` caches deleted on activate
- Non-GET requests bypass the fetch handler (default network behavior)
- Install uses `Promise.allSettled` so individual resource failures don't block installation
- Offline fallback: cached `/` is served for navigation requests when the network fails
- Manifest link in `_includes/head.html` uses an absolute `{{ site.url }}/manifest.json` URL (relative URLs break on subpages)

### Bootstrap Customization

All Bootstrap variables are customized in `assets/scss/_variables.scss`. Note this file is a
vendored copy of Bootstrap's own `_variables.scss` (plus `_variables-dark.scss`), not a thin
override layer. When bumping the `bootstrap` dependency, diff the new
`node_modules/bootstrap/scss/_variables*.scss` against these copies and port any added variables
(e.g. `$modal-xxl` in 5.3.9) — otherwise the SCSS build fails with "Undefined variable".

- Custom color: `$banana` (#ffffba)
- Rounded corners disabled: `$enable-rounded: false`
- Shadows disabled: `$enable-shadows: false`
- Dark mode disabled: `$enable-dark-mode: false`

### Font Configuration

- Primary font: FreeSerif (WOFF/WOFF2)
- Fallback: Times New Roman, serif
- Custom fonts in `assets/free-serif/`
- The WOFF/WOFF2 files are **subset** to Basic Latin, Latin-1/Latin Extended-A,
  Cyrillic (U+0400–U+052F), general punctuation, currency and `№`; this cuts the
  download from ~1.8 MB to ~360 KB for all four faces. If content introduces
  characters outside those ranges, regenerate the subsets from the full `.otf`
  originals with `fontTools` (the WOFF/WOFF2 files are already subset and cannot
  add glyphs back). `MATH` is dropped on purpose: the site uses no math layout, and
  subsetting leaves stale glyph IDs in that table (Firefox reports and discards it):

```bash
# pip install fonttools  (or use an environment that has it)
RANGES='U+0000-024F,U+0300-036F,U+0400-052F,U+1E00-1EFF,U+2000-206F,U+20A0-20BF,U+2116,U+2122,U+2190-2193'
for face in FreeSerif FreeSerifBold FreeSerifItalic FreeSerifBoldItalic; do
  for ext in woff2 woff; do
    python3 -m fontTools.subset "assets/free-serif/$face.otf" \
      --output-file="assets/free-serif/$face.$ext" \
      --unicodes="$RANGES" --layout-features='*' --flavor="$ext" \
      --drop-tables+=MATH
  done
done
```

Do not preload the fonts ahead of `main.css`: on slow connections a large
font preload delays the render-blocking stylesheet and pushes FCP back.

### Video Requirements

- Intro video in `assets/video/`
- H.264 format for broad compatibility
- WebM format for modern browsers
- Poster image for video placeholder

## Best Practices

### Before Committing

1. Run `npm run build` to generate production CSS
2. Verify no JavaScript errors in browser console
3. Test PWA functionality (service worker registration)
4. Check all letter pages render correctly

### Performance Considerations

- Minified Bootstrap JS (do not modify)
- Compressed CSS output
- Fonts are subset (see Font Configuration) and use `font-display: swap`
- Lazily loaded illustrations reserve their aspect ratio so the footer does not jump
- Video poster images for perceived performance

### Accessibility

- Use semantic HTML elements
- Ensure sufficient color contrast (WCAG 2.2, ratio 4.5:1)
- Include alt text for images
- Support keyboard navigation
