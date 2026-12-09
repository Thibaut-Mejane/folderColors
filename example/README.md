# Example monorepo

A fake monorepo to try Monorepo Folder Colors and take screenshots.

| Folder | Rule in the showcase config |
|---|---|
| `apps/web` | `brand` color (own constant), `vivid` |
| `apps/admin` | `deepOrange`, `vivid` |
| `apps/mobile` | `purple`, `subtle` |
| `services/api` | `red`, `muted` |
| `services/worker` | `teal`, `muted`, rule `shade: "lighter"` |
| `packages/*` | `green`, `subtle` |

Open a file at the root (like `package.json`) to see the original colors come back.

## Configs

- `.vscode/folder-colors.json`: the showcase, one effect per project.
- `configs/vivid.jsonc`: every project in its pure color.
- `configs/muted.jsonc`: mostly gray UI with a hint of each color.
- `configs/shade.jsonc`: darker title bar and lighter activity bar.

To use a variant, copy it over `.vscode/folder-colors.json`. It is reloaded on save.

`tsconfig.json` and `types/shims.d.ts` stand in for the dependencies, so the TypeScript files show no errors without `npm install`.
