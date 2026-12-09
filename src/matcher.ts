/**
 * Matches a file path against "folder -> color" rules.
 * No dependencies: globs are converted to regular expressions.
 */

export interface Rule {
  folder: string;
  color: string;
  label?: string;
  /** Overrides the config-level "tint" for this rule (0 = gray, 1 = pure color). */
  tint?: number;
  /** Lightness offset for every area of this rule (-1..1), added to each area's own shade. */
  shade?: number;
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

/** Converts a glob (`*`, `**`, `?`, `{a,b}`) into an anchored RegExp. */
export function globToRegExp(glob: string): RegExp {
  const g = normalizePath(glob);
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        // "**/" => zero or more segments; a lone "**" => anything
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
   * Finds the most specific rule for a file.
   * `relativePaths`: the file's paths relative to the root (one or more candidates,
   * e.g. "apps/web/src/a.ts" and "myWorkspace/apps/web/src/a.ts" in multi-root).
   * A rule matches if one of the file's parent folders matches its pattern.
   * The deepest matching folder wins; on a tie, the first rule in the file wins.
   */
  match(relativePaths: string[]): Rule | undefined {
    let best: { depth: number; index: number; rule: Rule } | undefined;
    for (const relPath of relativePaths) {
      const segments = normalizePath(relPath).split('/');
      segments.pop(); // drop the file name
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
