# Changelog

All notable changes to this extension are listed here.

## 0.3.0 — 2026-12-09

### Changed
- `tint` now sets the color intensity while keeping the hue: it accepts `"muted"` (mostly gray with a hint of the color), `"subtle"`, `"vivid"` (pure color, default) or a number from 0 (gray) to 1. The gray follows the light or dark theme.
- `shade` now shifts the lightness while keeping hue and saturation: it accepts `"lighter"`, `"darker"` or a number from -1 to 1 (0.1 = 10 points).

### Added
- `shade` can also be set on a rule; it is added to each area's own shade.
- `folder-colors.json` is recognized as JSON with comments, so comments and trailing commas no longer show errors.
- A JSON schema for `folder-colors.json`: autocompletion and validation for areas, built-in color names, `tint`, `shade` and `whenNoMatch`.
- Color swatches in the README tables (built-in colors, tint and shade examples).
- A realistic example monorepo, with a showcase config and `vivid`, `muted` and `shade` variants, for trying the extension and taking screenshots.
- Screenshots in the README.

## 0.2.0

### Added
- Built-in named colors usable in `"color"` (`"blue"`, `"teal"`, `"deepOrange"`…).
- `"colors"` in `folder-colors.json` to define your own color names.
- `tint` option to pull the colors toward VS Code's gray.
- `areas` entries can be objects with a `shade`, to make an area darker or lighter.
- Extension icon and Marketplace metadata.

### Changed
- README, messages, commands and code comments are now in English.

## 0.1.1

### Added
- A "no config" status bar item, when the open folder has no configuration file.
- More logging in the "Folder Colors" output channel.
- Support for untrusted and virtual workspaces.

## 0.1.0

- First version: colors the title bar, status bar and activity bar based on the folder of the active file, configured in `.vscode/folder-colors.json`.
