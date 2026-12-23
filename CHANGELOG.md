# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/).

## [0.3.0] - 2026-12-23

### Added

- `addAreas`: tabs above the form that split a page into areas, on the same page or on another one.

### Changed

- Every group without `main` is folded into a line of its own instead of all of them into "More settings". A line says
  "changed" while one of its settings differs from the default, and stays open when another preset or kind is chosen.
- The heading "Make" is gone, and four or more kinds are shown in pairs.
- A group can have main and folded settings.

## [0.2.0] - 2026-12-22

### Added

- Setting type `text`, and `select` columns in lists.
- Settings of an own type can keep text: a string as default is enough.
- `form.open(kind, values)` shows another kind from code, `form.valuesOf(kind)` reads its settings.

## [0.1.0] - 2026-12-22

First version, taken out of the Skadis Generator: page, settings form, 3D view, build loop, downloads,
worker calls, STL writer, stylesheet and Vite config.
