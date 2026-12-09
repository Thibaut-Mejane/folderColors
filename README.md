# Monorepo Folder Colors

Color VS Code's title bar, status bar and activity bar based on the **folder of the active file**. In a monorepo, one glance tells you which project you are working in.

![apps/admin in vivid deepOrange](images/screenshots/admin-vivid.png)

<p align="center"><code>apps/admin</code>: deepOrange, <code>vivid</code></p>

| `apps/mobile`: purple, `subtle` | `services/api`: red, `muted` | `packages/ui`: green, `subtle` |
|---|---|---|
| ![apps/mobile in subtle purple](images/screenshots/mobile-subtle.png) | ![services/api in muted red](images/screenshots/api-muted.png) | ![packages/ui in subtle green](images/screenshots/packages-subtle.png) |

<sub>Screenshots taken with the showcase config of the [example monorepo](example/). The title bar is `darker` and the activity bar `lighter`.</sub>

## Features

- One color per folder, with globs (`apps/*`, `**/backend`) and the most specific rule winning.
- Built-in color names (`"blue"`, `"teal"`, `"deepOrange"`…) and your own named colors.
- A `tint` option (`"muted"`, `"subtle"`, `"vivid"` or a number) for a mostly gray UI with a hint of the color instead of a full-color one.
- A `shade` (`"lighter"`, `"darker"` or a number) per area or per rule, to make the title bar a bit darker or the activity bar a bit lighter.
- Only touches the workspace settings: your user settings and theme are left alone, and the original colors can be restored at any time.

## Installation

From the Marketplace, or from a `.vsix` file:

```bash
code --install-extension monorepo-folder-colors-0.3.0.vsix
```

Or in VS Code: Extensions view → `…` menu → **Install from VSIX…**

## Configuration

Create `.vscode/folder-colors.json` at the root of your monorepo, or run **Folder Colors: Open or Create Configuration File**, which generates a template:

```jsonc
{
  "areas": [
    { "area": "titleBar", "shade": "darker" },
    "statusBar",
    { "area": "activityBar", "shade": 0.05 }
  ],
  "tint": "vivid",
  "whenNoMatch": "reset",
  "colors": {
    "brand": "#1e88e5"
  },
  "rules": [
    { "folder": "apps/web",     "color": "brand",  "label": "Web" },
    { "folder": "apps/mobile",  "color": "purple", "label": "Mobile" },
    { "folder": "services/api", "color": "red",    "label": "API", "tint": "muted" },
    { "folder": "packages/*",   "color": "green",  "label": "Packages" }
  ]
}
```

| Key | Purpose |
|---|---|
| `rules[].folder` | Path relative to the workspace root, or a glob: `*` (one segment), `**` (any number of segments), `?`, `{a,b}`. |
| `rules[].color` | A hex color (`#RRGGBB` or `#RGB`), a [built-in color name](#built-in-colors), or a name defined in `colors`. The text color (white or dark) is picked automatically for readability. |
| `rules[].label` | Optional: name shown in the status bar (defaults to the folder). |
| `rules[].tint` | Optional: overrides `tint` for this rule. |
| `rules[].shade` | Optional: lightness offset for every area of this rule, added to each area's own `shade`. |
| `areas` | Optional: areas to color among `titleBar`, `statusBar`, `activityBar`, `tabs` (active tab border), `panelBorder`. Defaults to the first three. Each entry is a name or an object `{ "area": "titleBar", "shade": "darker" }`. |
| `areas[].shade` | Lightness of the area: `"lighter"` (+10 points), `"darker"` (−10 points), or a number from `-1` to `1` (`0.05` = 5 points lighter). Hue and saturation are kept, so the parts of the UI stand apart while staying in the same color. |
| `tint` | Optional: color intensity. `"vivid"` (default) is the pure color, `"subtle"` a soft accent, `"muted"` a mostly gray UI with a hint of the color. A number from `0` (gray) to `1` (pure color) works too. The hue is kept; the gray is dark or light depending on your theme. The activity bar badge and active border keep the pure color so the accent stays visible. |
| `colors` | Optional: your own color names, e.g. `{ "front": "#1e88e5", "back": "teal" }`. They take precedence over built-in names and can refer to them. |
| `whenNoMatch` | Optional: `reset` (default) restores the original colors when the file is in no listed folder (e.g. the root `package.json`); `keep` keeps the last color. |

The file accepts comments and trailing commas, and is reloaded automatically on save. VS Code offers autocompletion and validation for it (areas, built-in color names, `tint` and `shade` values), as long as it is at `.vscode/folder-colors.json`.

A short form is accepted too:

```json
{ "apps/web": "blue", "apps/mobile": "#8e24aa" }
```

**The most specific rule wins**: with `apps/web` and `apps/web/legacy`, a file in `apps/web/legacy/…` gets the color of `apps/web/legacy`. At equal depth, the first rule in the file wins.

**Without a JSON file**, rules can also go in the `folderColors.rules` setting (same format as `rules`).

**Multi-root** (`.code-workspace`): each root folder reads its own file, and a pattern can also start with the root folder's name (e.g. `front/src`).

### Built-in colors

| Name | | Color | Name | | Color |
|---|---|---|---|---|---|
| `red` | ![#e53935](images/swatches/e53935.png) | `#e53935` | `lightGreen` | ![#7cb342](images/swatches/7cb342.png) | `#7cb342` |
| `pink` | ![#d81b60](images/swatches/d81b60.png) | `#d81b60` | `lime` | ![#c0ca33](images/swatches/c0ca33.png) | `#c0ca33` |
| `purple` | ![#8e24aa](images/swatches/8e24aa.png) | `#8e24aa` | `yellow` | ![#fdd835](images/swatches/fdd835.png) | `#fdd835` |
| `deepPurple` | ![#5e35b1](images/swatches/5e35b1.png) | `#5e35b1` | `amber` | ![#ffb300](images/swatches/ffb300.png) | `#ffb300` |
| `indigo` | ![#3949ab](images/swatches/3949ab.png) | `#3949ab` | `orange` | ![#fb8c00](images/swatches/fb8c00.png) | `#fb8c00` |
| `blue` | ![#1e88e5](images/swatches/1e88e5.png) | `#1e88e5` | `deepOrange` | ![#f4511e](images/swatches/f4511e.png) | `#f4511e` |
| `lightBlue` | ![#039be5](images/swatches/039be5.png) | `#039be5` | `brown` | ![#6d4c41](images/swatches/6d4c41.png) | `#6d4c41` |
| `cyan` | ![#00acc1](images/swatches/00acc1.png) | `#00acc1` | `gray` / `grey` | ![#757575](images/swatches/757575.png) | `#757575` |
| `teal` | ![#00897b](images/swatches/00897b.png) | `#00897b` | `blueGray` | ![#546e7a](images/swatches/546e7a.png) | `#546e7a` |
| `green` | ![#43a047](images/swatches/43a047.png) | `#43a047` | | | |

Names are case-insensitive and ignore spaces, dashes and underscores: `deepPurple`, `deep-purple` and `Deep Purple` are the same.

### Tint and shade

For `#ebeb34` ![#ebeb34](images/swatches/ebeb34.png) (yellow) on a dark theme:

| Setting | | Result |
|---|---|---|
| `"tint": "vivid"` | ![#ebeb34](images/swatches/ebeb34.png) | `#ebeb34` |
| `"tint": "subtle"` | ![#656543](images/swatches/656543.png) | `#656543` |
| `"tint": "muted"` | ![#4b4b42](images/swatches/4b4b42.png) | `#4b4b42` |
| `"tint": "muted"` + `"shade": "lighter"` | ![#666659](images/swatches/666659.png) | `#666659` |
| `"tint": "muted"` + `"shade": "darker"` | ![#30302a](images/swatches/30302a.png) | `#30302a` |

## Commands

- **Folder Colors: Open or Create Configuration File** (also by clicking the label in the status bar)
- **Folder Colors: Reload Configuration**
- **Folder Colors: Restore Original Colors**
- **Folder Colors: Toggle On/Off** (turning it off restores the original colors)

## How it works

The extension writes to `workbench.colorCustomizations` at the **workspace** level, that is in `.vscode/settings.json` (or in the `.code-workspace` file). Your user settings and theme are not touched.

- Before the first write, the existing values of the managed keys are saved; the *Restore* command (or turning the extension off) puts them back. Other `colorCustomizations` keys are kept.
- Panels without a file (Output, settings, terminal) and files outside the workspace do not change the color.
- Colors stay in place when VS Code closes, so there is no flicker on startup.

> ⚠️ `.vscode/settings.json` is modified each time you switch folders. If it is under version control, add it to `.gitignore` or only commit your other changes, so you don't impose your colors on your team. The `folder-colors.json` file, on the other hand, can be shared.

## Development

```bash
npm install
npm run compile   # compiles src/ into out/
npm run package   # builds the .vsix
```

To try it: open this folder in VS Code and press **F5** (Extension Development Host), then open the `example/` folder.

## License

MIT
