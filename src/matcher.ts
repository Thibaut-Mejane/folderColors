/**
 * Correspondance entre un chemin de fichier et des règles "dossier -> couleur".
 * Aucune dépendance : les globs sont convertis en expressions régulières.
 */

export interface Rule {
  folder: string;
  color: string;
  label?: string;
}

interface CompiledRule {
  rule: Rule;
  index: number;
  regex: RegExp;
}

const caseInsensitive = process.platform === 'win32' || process.platform === 'darwin';

export function normalizePath(p: string): string {
  return p
    .replace(/\\/g, '/')
    .replace(/^\.\/+/, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

/** Convertit un glob (`*`, `**`, `?`, `{a,b}`) en RegExp ancrée. */
export function globToRegExp(glob: string): RegExp {
  const g = normalizePath(glob);
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        // "**/" => zéro ou plusieurs segments ; "**" seul => n'importe quoi
        if (g[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if (c === '{') {
      const end = g.indexOf('}', i);
      if (end === -1) {
        re += '\\{';
      } else {
        const alts = g.slice(i + 1, end).split(',').map((a) => a.replace(/[.+^$()|[\]\\]/g, '\\$&'));
        re += '(?:' + alts.join('|') + ')';
        i = end;
      }
    } else if ('.+^$()|[]\\}'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  return new RegExp('^' + re + '$', caseInsensitive ? 'i' : '');
}

export class Matcher {
  private compiled: CompiledRule[];

  constructor(rules: Rule[]) {
    this.compiled = rules.map((rule, index) => ({ rule, index, regex: globToRegExp(rule.folder) }));
  }

  get size(): number {
    return this.compiled.length;
  }

  /**
   * Cherche la règle la plus spécifique pour un fichier.
   * `relativePaths` : chemins du fichier relatifs à la racine (un ou plusieurs candidats,
   * ex. "apps/web/src/a.ts" et "monWorkspace/apps/web/src/a.ts" en multi-root).
   * Une règle correspond si l'un des dossiers parents du fichier correspond au motif.
   * Le dossier correspondant le plus profond gagne ; à égalité, la première règle du fichier.
   */
  match(relativePaths: string[]): Rule | undefined {
    let best: { depth: number; index: number; rule: Rule } | undefined;
    for (const relPath of relativePaths) {
      const segments = normalizePath(relPath).split('/');
      segments.pop(); // retire le nom du fichier
      for (let depth = segments.length; depth >= 1; depth--) {
        const dir = segments.slice(0, depth).join('/');
        for (const c of this.compiled) {
          if (!c.regex.test(dir)) continue;
          if (!best || depth > best.depth || (depth === best.depth && c.index < best.index)) {
            best = { depth, index: c.index, rule: c.rule };
          }
        }
      }
    }
    return best?.rule;
  }
}
