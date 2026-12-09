import * as vscode from 'vscode';
import * as path from 'path';
import { Matcher, Rule } from './matcher';
import {
  AREA_NAMES,
  AreaName,
  AreaSpec,
  BASE_LIGHTNESS,
  DEFAULT_AREAS,
  MANAGED_KEYS,
  SHADE_CONSTANTS,
  TINT_CONSTANTS,
  buildColorCustomizations,
  resolveColor,
} from './colors';

const SNAPSHOT_KEY = 'folderColors.originalColors';

interface FolderConfig {
  matcher: Matcher;
  areas: AreaSpec[];
  whenNoMatch: 'reset' | 'keep';
  tint: number;
  colors: Record<string, string>;
  source: string;
}

let ctx: vscode.ExtensionContext;
let statusItem: vscode.StatusBarItem;
let output: vscode.OutputChannel;
const configs = new Map<string, FolderConfig>(); // key: workspace folder uri
let watchers: vscode.Disposable[] = [];
let lastAppliedSignature: string | undefined;
let pending: NodeJS.Timeout | undefined;
let writeQueue: Promise<void> = Promise.resolve();

export function activate(context: vscode.ExtensionContext) {
  ctx = context;
  output = vscode.window.createOutputChannel('Folder Colors');
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1000);
  statusItem.command = 'folderColors.openConfig';
  context.subscriptions.push(output, statusItem);

  context.subscriptions.push(
    vscode.commands.registerCommand('folderColors.reload', async () => {
      await loadAll();
      schedule(true);
      vscode.window.setStatusBarMessage('Folder Colors: configuration reloaded', 2000);
    }),
    vscode.commands.registerCommand('folderColors.reset', async () => {
      await restoreOriginal();
      vscode.window.setStatusBarMessage('Folder Colors: original colors restored', 2000);
    }),
    vscode.commands.registerCommand('folderColors.openConfig', openConfig),
    vscode.commands.registerCommand('folderColors.toggle', async () => {
      const cfg = vscode.workspace.getConfiguration('folderColors');
      const enabled = cfg.get<boolean>('enabled', true);
      await cfg.update('enabled', !enabled, vscode.ConfigurationTarget.Global);
    }),
    vscode.window.onDidChangeActiveTextEditor(() => schedule(false)),
    // The gray used by "tint" depends on whether the theme is light or dark.
    vscode.window.onDidChangeActiveColorTheme(() => schedule(false)),
    vscode.workspace.onDidChangeWorkspaceFolders(async () => {
      await loadAll();
      schedule(true);
    }),
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (e.affectsConfiguration('folderColors.enabled')) {
        if (!isEnabled()) {
          await restoreOriginal();
          return;
        }
      }
      if (e.affectsConfiguration('folderColors')) {
        await loadAll();
        schedule(true);
      }
    }),
    { dispose: () => watchers.forEach((w) => w.dispose()) }
  );

  log(`Extension activated. Open folders: ${(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath).join(', ') || 'none'}`);
  loadAll().then(() => {
    if (vscode.workspace.workspaceFolders?.length && configs.size === 0) {
      statusItem.text = '$(symbol-color) Folder Colors: no config';
      statusItem.tooltip = `No ${configFileRelPath()} file found at the root of the open folder.\nClick to create it.`;
      statusItem.show();
    }
    schedule(true);
  });
}

export function deactivate() {
  // Colors are intentionally left in place: restoring them on every close would cause
  // flicker and needless writes to settings.json.
  // Use the "Folder Colors: Restore Original Colors" command instead.
}

function isEnabled(): boolean {
  return vscode.workspace.getConfiguration('folderColors').get<boolean>('enabled', true);
}

function log(msg: string) {
  output.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
}

// ---------------------------------------------------------------------------
// Loading the configuration
// ---------------------------------------------------------------------------

function configFileRelPath(folder?: vscode.WorkspaceFolder): string {
  return vscode.workspace.getConfiguration('folderColors', folder?.uri).get<string>('configFile', '.vscode/folder-colors.json');
}

async function loadAll() {
  watchers.forEach((w) => w.dispose());
  watchers = [];
  configs.clear();
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const rel = configFileRelPath(folder);
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, rel));
    const onChange = async () => {
      await loadFolder(folder);
      schedule(true);
    };
    watcher.onDidChange(onChange);
    watcher.onDidCreate(onChange);
    watcher.onDidDelete(onChange);
    watchers.push(watcher);
    await loadFolder(folder);
  }
}

async function loadFolder(folder: vscode.WorkspaceFolder) {
  const key = folder.uri.toString();
  const rel = configFileRelPath(folder);
  const fileUri = vscode.Uri.joinPath(folder.uri, rel);
  let raw: any;
  let source = fileUri.fsPath;
  try {
    const bytes = await vscode.workspace.fs.readFile(fileUri);
    raw = JSON.parse(stripJsonComments(Buffer.from(bytes).toString('utf8')));
  } catch (err: any) {
    if (err?.code !== 'FileNotFound' && !(err instanceof vscode.FileSystemError)) {
      vscode.window.showWarningMessage(`Folder Colors: could not read ${rel} (${err?.message ?? err})`);
      log(`Error reading ${source}: ${err?.message ?? err}`);
    }
    const fromSettings = vscode.workspace.getConfiguration('folderColors', folder.uri).get<Rule[]>('rules', []);
    if (!fromSettings.length) {
      configs.delete(key);
      log(`No configuration for ${folder.name}`);
      return;
    }
    raw = { rules: fromSettings };
    source = 'folderColors.rules setting';
  }

  const rules = normalizeRules(raw?.rules ?? raw);
  const areas = Array.isArray(raw?.areas) ? parseAreas(raw.areas) : DEFAULT_AREAS;
  const whenNoMatch = raw?.whenNoMatch === 'keep' ? 'keep' : 'reset';
  const tint = parseTint(raw?.tint, 'tint') ?? 1;
  if (raw?.shade !== undefined) log('"shade" goes on an area or a rule, not at the top level: ignored');
  const colors = parseUserColors(raw?.colors);
  configs.set(key, { matcher: new Matcher(rules), areas, whenNoMatch, tint, colors, source });
  log(`${folder.name}: ${rules.length} rule(s) loaded from ${source}`);
}

/**
 * Accepts area names and/or objects with a shade, e.g.
 * ["statusBar", { "area": "titleBar", "shade": "darker" }, { "area": "activityBar", "shade": 0.05 }].
 */
function parseAreas(input: any[]): AreaSpec[] {
  const list: AreaSpec[] = [];
  for (const item of input) {
    const name = typeof item === 'string' ? item : item?.area;
    if (!AREA_NAMES.includes(name)) {
      log(`Unknown area ignored: ${JSON.stringify(item)}`);
      continue;
    }
    const shade = item && typeof item === 'object' ? parseShade(item.shade, `shade for ${name}`) ?? 0 : 0;
    list.push({ area: name as AreaName, shade });
  }
  return list;
}

/**
 * Color intensity: a constant from TINT_CONSTANTS ("muted", "subtle", "vivid")
 * or a number from 0 (gray) to 1 (pure color).
 */
function parseTint(value: any, where: string): number | undefined {
  if (value === undefined) return undefined;
  const n = typeof value === 'string' ? TINT_CONSTANTS[value.toLowerCase()] : value;
  if (typeof n === 'number' && isFinite(n)) return Math.max(0, Math.min(1, n));
  log(`Invalid ${where} ignored: ${JSON.stringify(value)} (expected ${Object.keys(TINT_CONSTANTS).map((k) => `"${k}"`).join(', ')} or a number between 0 and 1)`);
  return undefined;
}

/** Lightness offset: a number from -1 to 1 (0.1 = 10 points lighter), "lighter" or "darker". */
function parseShade(value: any, where: string): number | undefined {
  if (value === undefined) return undefined;
  const n = typeof value === 'string' ? SHADE_CONSTANTS[value.toLowerCase()] : value;
  if (typeof n === 'number' && isFinite(n)) return Math.max(-1, Math.min(1, n));
  log(`Invalid ${where} ignored: ${JSON.stringify(value)} (expected ${Object.keys(SHADE_CONSTANTS).map((k) => `"${k}"`).join(', ')} or a number between -1 and 1)`);
  return undefined;
}

/** The config's own named colors: { "front": "#1e88e5", "back": "teal" }. */
function parseUserColors(input: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [name, value] of Object.entries(input)) {
    if (typeof value === 'string') out[name] = value;
    else log(`Invalid color constant ignored: ${name}`);
  }
  return out;
}

const RESERVED_KEYS = ['areas', 'whenNoMatch', 'tint', 'shade', 'colors', '$schema'];

/** Accepts an array of rules or a { "folder": "#color" } object. */
function normalizeRules(input: any): Rule[] {
  const list: Rule[] = [];
  if (Array.isArray(input)) {
    for (const r of input) {
      if (r && typeof r.folder === 'string' && typeof r.color === 'string') {
        list.push({
          folder: r.folder,
          color: r.color,
          label: typeof r.label === 'string' ? r.label : undefined,
          tint: parseTint(r.tint, `tint for "${r.folder}"`),
          shade: parseShade(r.shade, `shade for "${r.folder}"`),
        });
      } else {
        log(`Invalid rule ignored: ${JSON.stringify(r)}`);
      }
    }
  } else if (input && typeof input === 'object') {
    for (const [folder, value] of Object.entries(input)) {
      if (RESERVED_KEYS.includes(folder)) continue;
      if (typeof value === 'string') list.push({ folder, color: value });
      else if (value && typeof (value as any).color === 'string') {
        const v = value as any;
        list.push({
          folder,
          color: v.color,
          label: v.label,
          tint: parseTint(v.tint, `tint for "${folder}"`),
          shade: parseShade(v.shade, `shade for "${folder}"`),
        });
      }
    }
  }
  return list;
}

/** Strips // and /* *\/ comments and trailing commas, leaving strings untouched. */
function stripJsonComments(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (inString) {
      out += c;
      if (c === '\\') { out += n ?? ''; i++; }
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && n === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else {
      out += c;
    }
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

// ---------------------------------------------------------------------------
// Applying the colors
// ---------------------------------------------------------------------------

function schedule(force: boolean) {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = undefined;
    if (force) lastAppliedSignature = undefined;
    update().catch((e) => log(`Error: ${e?.message ?? e}`));
  }, 120);
}

function baseLightness(): number {
  const kind = vscode.window.activeColorTheme.kind;
  const light = kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight;
  return light ? BASE_LIGHTNESS.light : BASE_LIGHTNESS.dark;
}

async function update() {
  if (!isEnabled() || !vscode.workspace.workspaceFolders?.length) {
    statusItem.hide();
    return;
  }
  const editor = vscode.window.activeTextEditor;
  if (!editor) return; // Output panel, settings page...: keep the current state
  const uri = editor.document.uri;
  if (uri.scheme === 'untitled' || uri.scheme === 'output') return;

  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (!folder) return; // file outside the workspace: keep the current state
  const config = configs.get(folder.uri.toString());
  if (!config) {
    log(`No configuration for ${folder.name} (${configFileRelPath(folder)} not found)`);
    return;
  }

  const rel = path.relative(folder.uri.fsPath, uri.fsPath);
  const candidates = [rel];
  if ((vscode.workspace.workspaceFolders?.length ?? 0) > 1) candidates.push(`${folder.name}/${rel}`);
  const rule = config.matcher.match(candidates);
  log(`Active file: ${rel} → ${rule ? rule.folder + ' ' + rule.color : 'no rule'}`);

  if (!rule) {
    statusItem.hide();
    if (config.whenNoMatch === 'reset') await apply(undefined, 'none');
    return;
  }

  const rgb = resolveColor(rule.color, config.colors);
  if (!rgb) {
    vscode.window.showWarningMessage(
      `Folder Colors: invalid color "${rule.color}" for "${rule.folder}" (expected #RRGGBB, a built-in color name, or a name from "colors").`
    );
    return;
  }
  const tint = rule.tint ?? config.tint;
  const shade = rule.shade ?? 0;
  const base = baseLightness();
  const colors = buildColorCustomizations(rgb, config.areas, { tint, shade, baseLightness: base });
  const label = rule.label ?? rule.folder;
  statusItem.text = `$(symbol-color) ${label}`;
  statusItem.tooltip = `Folder Colors: ${rule.folder} → ${rule.color}\nClick to open the configuration`;
  statusItem.show();
  const areasSig = config.areas.map((a) => `${a.area}${a.shade}`).join(',');
  await apply(colors, `${rule.folder}|${rgb.join(',')}|${areasSig}|${tint}|${shade}|${base}`);
}

/** Writes the colors to workbench.colorCustomizations (workspace level). */
function apply(colors: Record<string, string> | undefined, signature: string): Promise<void> {
  if (signature === lastAppliedSignature) return writeQueue;
  lastAppliedSignature = signature;
  writeQueue = writeQueue.then(async () => {
    const wb = vscode.workspace.getConfiguration('workbench');
    const current = { ...(wb.inspect<Record<string, string>>('colorCustomizations')?.workspaceValue ?? {}) };

    // First write: remember the original values of the keys we are going to manage.
    let snapshot = ctx.workspaceState.get<Record<string, string | null>>(SNAPSHOT_KEY);
    if (!snapshot) {
      if (!colors) return; // nothing to restore, nothing to apply
      snapshot = {};
      for (const k of MANAGED_KEYS) snapshot[k] = k in current ? current[k] : null;
      await ctx.workspaceState.update(SNAPSHOT_KEY, snapshot);
    }

    const next: Record<string, string> = { ...current };
    for (const k of MANAGED_KEYS) {
      const orig = snapshot[k];
      if (orig === null || orig === undefined) delete next[k];
      else next[k] = orig;
    }
    if (colors) Object.assign(next, colors);

    await wb.update('colorCustomizations', Object.keys(next).length ? next : undefined, vscode.ConfigurationTarget.Workspace);
    log(colors ? `Colors applied (${signature})` : 'Original colors restored');
  });
  return writeQueue;
}

async function restoreOriginal() {
  statusItem.hide();
  await apply(undefined, 'reset-' + Date.now());
  await writeQueue;
  await ctx.workspaceState.update(SNAPSHOT_KEY, undefined);
  lastAppliedSignature = undefined;
}

// ---------------------------------------------------------------------------
// Opening / creating the configuration file
// ---------------------------------------------------------------------------

const TEMPLATE = `{
  // Areas to color: titleBar, statusBar, activityBar, tabs, panelBorder.
  // An area can also be an object with a shade (lightness): "lighter", "darker",
  // or a number from -1 to 1 (0.1 = 10 points lighter), e.g. { "area": "titleBar", "shade": "darker" }
  "areas": ["titleBar", "statusBar", "activityBar"],

  // Color intensity: "muted" (mostly gray with a hint of the color), "subtle", "vivid" (pure color),
  // or a number from 0 (gray) to 1 (pure color). Can also be set per rule.
  "tint": "vivid",

  // File outside every listed folder: "reset" (original colors) or "keep" (keep the last one)
  "whenNoMatch": "reset",

  // Your own color names, usable in "color" below.
  "colors": {
    "brand": "#1e88e5"
  },

  // "folder": path relative to the workspace root, or a glob (*, **, ?, {a,b})
  // "color": #RRGGBB, a built-in name (blue, red, green, purple, orange, teal...) or a name from "colors"
  "rules": [
    { "folder": "apps/web", "color": "brand", "label": "Web" },
    { "folder": "apps/mobile", "color": "purple", "label": "Mobile" },
    { "folder": "services/api", "color": "red", "label": "API" },
    { "folder": "packages/*", "color": "green", "label": "Packages" }
  ]
}
`;

async function openConfig() {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    vscode.window.showInformationMessage('Folder Colors: open a folder first.');
    return;
  }
  const folder = folders.length === 1
    ? folders[0]
    : await vscode.window.showWorkspaceFolderPick({ placeHolder: 'Workspace folder' });
  if (!folder) return;
  const uri = vscode.Uri.joinPath(folder.uri, configFileRelPath(folder));
  try {
    await vscode.workspace.fs.stat(uri);
  } catch {
    await vscode.workspace.fs.writeFile(uri, Buffer.from(TEMPLATE, 'utf8'));
  }
  await vscode.window.showTextDocument(uri);
}
