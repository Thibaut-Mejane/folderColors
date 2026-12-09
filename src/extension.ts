import * as vscode from 'vscode';
import * as path from 'path';
import { Matcher, Rule } from './matcher';
import { Area, DEFAULT_AREAS, MANAGED_KEYS, buildColorCustomizations } from './colors';

const SNAPSHOT_KEY = 'folderColors.originalColors';
const VALID_AREAS: Area[] = ['titleBar', 'statusBar', 'activityBar', 'tabs', 'panelBorder'];

interface FolderConfig {
  matcher: Matcher;
  areas: Area[];
  whenNoMatch: 'reset' | 'keep';
  source: string;
}

let ctx: vscode.ExtensionContext;
let statusItem: vscode.StatusBarItem;
let output: vscode.OutputChannel;
const configs = new Map<string, FolderConfig>(); // clé : uri du dossier de workspace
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
      vscode.window.setStatusBarMessage('Folder Colors : configuration rechargée', 2000);
    }),
    vscode.commands.registerCommand('folderColors.reset', async () => {
      await restoreOriginal();
      vscode.window.setStatusBarMessage('Folder Colors : couleurs d\'origine restaurées', 2000);
    }),
    vscode.commands.registerCommand('folderColors.openConfig', openConfig),
    vscode.commands.registerCommand('folderColors.toggle', async () => {
      const cfg = vscode.workspace.getConfiguration('folderColors');
      const enabled = cfg.get<boolean>('enabled', true);
      await cfg.update('enabled', !enabled, vscode.ConfigurationTarget.Global);
    }),
    vscode.window.onDidChangeActiveTextEditor(() => schedule(false)),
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

  loadAll().then(() => schedule(true));
}

export function deactivate() {
  // On laisse volontairement les couleurs en place : les restaurer à chaque fermeture
  // provoquerait un clignotement et des écritures inutiles dans settings.json.
  // Utiliser la commande "Folder Colors: Restaurer les couleurs d'origine".
}

function isEnabled(): boolean {
  return vscode.workspace.getConfiguration('folderColors').get<boolean>('enabled', true);
}

function log(msg: string) {
  output.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
}

// ---------------------------------------------------------------------------
// Chargement de la configuration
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
      vscode.window.showWarningMessage(`Folder Colors : impossible de lire ${rel} (${err?.message ?? err})`);
      log(`Erreur de lecture ${source} : ${err?.message ?? err}`);
    }
    const fromSettings = vscode.workspace.getConfiguration('folderColors', folder.uri).get<Rule[]>('rules', []);
    if (!fromSettings.length) {
      configs.delete(key);
      log(`Aucune configuration pour ${folder.name}`);
      return;
    }
    raw = { rules: fromSettings };
    source = 'réglage folderColors.rules';
  }

  const rules = normalizeRules(raw?.rules ?? raw);
  const areas: Area[] = Array.isArray(raw?.areas)
    ? raw.areas.filter((a: string) => {
        const ok = VALID_AREAS.includes(a as Area);
        if (!ok) log(`Zone inconnue ignorée : ${a}`);
        return ok;
      })
    : DEFAULT_AREAS;
  const whenNoMatch = raw?.whenNoMatch === 'keep' ? 'keep' : 'reset';
  configs.set(key, { matcher: new Matcher(rules), areas, whenNoMatch, source });
  log(`${folder.name} : ${rules.length} règle(s) chargée(s) depuis ${source}`);
}

/** Accepte un tableau de règles ou un objet { "dossier": "#couleur" }. */
function normalizeRules(input: any): Rule[] {
  const list: Rule[] = [];
  if (Array.isArray(input)) {
    for (const r of input) {
      if (r && typeof r.folder === 'string' && typeof r.color === 'string') {
        list.push({ folder: r.folder, color: r.color, label: typeof r.label === 'string' ? r.label : undefined });
      } else {
        log(`Règle invalide ignorée : ${JSON.stringify(r)}`);
      }
    }
  } else if (input && typeof input === 'object') {
    for (const [folder, value] of Object.entries(input)) {
      if (folder === 'areas' || folder === 'whenNoMatch' || folder === '$schema') continue;
      if (typeof value === 'string') list.push({ folder, color: value });
      else if (value && typeof (value as any).color === 'string') list.push({ folder, color: (value as any).color, label: (value as any).label });
    }
  }
  return list;
}

/** Retire les commentaires // et /* *\/ et les virgules finales, sans toucher aux chaînes. */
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
// Application des couleurs
// ---------------------------------------------------------------------------

function schedule(force: boolean) {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = undefined;
    if (force) lastAppliedSignature = undefined;
    update().catch((e) => log(`Erreur : ${e?.message ?? e}`));
  }, 120);
}

async function update() {
  if (!isEnabled() || !vscode.workspace.workspaceFolders?.length) {
    statusItem.hide();
    return;
  }
  const editor = vscode.window.activeTextEditor;
  if (!editor) return; // panneau Output, page de réglages... on garde l'état courant
  const uri = editor.document.uri;
  if (uri.scheme === 'untitled' || uri.scheme === 'output') return;

  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (!folder) return; // fichier hors workspace : on garde l'état courant
  const config = configs.get(folder.uri.toString());
  if (!config) {
    statusItem.hide();
    return;
  }

  const rel = path.relative(folder.uri.fsPath, uri.fsPath);
  const candidates = [rel];
  if ((vscode.workspace.workspaceFolders?.length ?? 0) > 1) candidates.push(`${folder.name}/${rel}`);
  const rule = config.matcher.match(candidates);

  if (!rule) {
    statusItem.hide();
    if (config.whenNoMatch === 'reset') await apply(undefined, 'none');
    return;
  }

  const colors = buildColorCustomizations(rule.color, config.areas);
  if (!colors) {
    vscode.window.showWarningMessage(`Folder Colors : couleur invalide "${rule.color}" pour "${rule.folder}" (format attendu #RRGGBB).`);
    return;
  }
  const label = rule.label ?? rule.folder;
  statusItem.text = `$(symbol-color) ${label}`;
  statusItem.tooltip = `Folder Colors : ${rule.folder} → ${rule.color}\nCliquer pour ouvrir la configuration`;
  statusItem.show();
  await apply(colors, `${rule.folder}|${rule.color}|${config.areas.join(',')}`);
}

/** Écrit les couleurs dans workbench.colorCustomizations (niveau workspace). */
function apply(colors: Record<string, string> | undefined, signature: string): Promise<void> {
  if (signature === lastAppliedSignature) return writeQueue;
  lastAppliedSignature = signature;
  writeQueue = writeQueue.then(async () => {
    const wb = vscode.workspace.getConfiguration('workbench');
    const current = { ...(wb.inspect<Record<string, string>>('colorCustomizations')?.workspaceValue ?? {}) };

    // Première écriture : on mémorise les valeurs d'origine des clés qu'on va gérer.
    let snapshot = ctx.workspaceState.get<Record<string, string | null>>(SNAPSHOT_KEY);
    if (!snapshot) {
      if (!colors) return; // rien à restaurer, rien à appliquer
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
    log(colors ? `Couleurs appliquées (${signature})` : 'Couleurs d\'origine restaurées');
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
// Ouverture / création du fichier de configuration
// ---------------------------------------------------------------------------

const TEMPLATE = `{
  // Zones colorées : titleBar, statusBar, activityBar, tabs, panelBorder
  "areas": ["titleBar", "statusBar", "activityBar"],

  // Fichier hors de tout dossier listé : "reset" (couleurs d'origine) ou "keep" (garder la dernière)
  "whenNoMatch": "reset",

  // "folder" : chemin relatif à la racine du workspace, ou glob (*, **, ?, {a,b})
  "rules": [
    { "folder": "apps/web", "color": "#1e88e5", "label": "Web" },
    { "folder": "apps/mobile", "color": "#8e24aa", "label": "Mobile" },
    { "folder": "services/api", "color": "#e53935", "label": "API" },
    { "folder": "packages/*", "color": "#43a047", "label": "Packages" }
  ]
}
`;

async function openConfig() {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    vscode.window.showInformationMessage('Folder Colors : ouvrez d\'abord un dossier.');
    return;
  }
  const folder = folders.length === 1
    ? folders[0]
    : await vscode.window.showWorkspaceFolderPick({ placeHolder: 'Dossier du workspace' });
  if (!folder) return;
  const uri = vscode.Uri.joinPath(folder.uri, configFileRelPath(folder));
  try {
    await vscode.workspace.fs.stat(uri);
  } catch {
    await vscode.workspace.fs.writeFile(uri, Buffer.from(TEMPLATE, 'utf8'));
  }
  await vscode.window.showTextDocument(uri);
}
