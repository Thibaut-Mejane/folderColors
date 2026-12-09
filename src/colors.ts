/** Calcul des clés de workbench.colorCustomizations à partir d'une couleur. */

export type Area = 'titleBar' | 'statusBar' | 'activityBar' | 'tabs' | 'panelBorder';

export const DEFAULT_AREAS: Area[] = ['titleBar', 'statusBar', 'activityBar'];

/** Toutes les clés que l'extension peut écrire (servent à la sauvegarde / restauration). */
export const MANAGED_KEYS: string[] = [
  'titleBar.activeBackground',
  'titleBar.activeForeground',
  'titleBar.inactiveBackground',
  'titleBar.inactiveForeground',
  'statusBar.background',
  'statusBar.foreground',
  'statusBarItem.hoverBackground',
  'activityBar.background',
  'activityBar.foreground',
  'activityBar.inactiveForeground',
  'activityBar.activeBorder',
  'activityBarBadge.background',
  'activityBarBadge.foreground',
  'tab.activeBorderTop',
  'panel.border',
];

export function parseHex(color: string): [number, number, number] | undefined {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return undefined;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex([r, g, b]: [number, number, number]): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Retourne les couleurs à appliquer, ou undefined si la couleur est invalide. */
export function buildColorCustomizations(color: string, areas: Area[]): Record<string, string> | undefined {
  const rgb = parseHex(color);
  if (!rgb) return undefined;
  const bg = toHex(rgb);
  const dark = luminance(rgb) > 0.4;
  const fg = dark ? '#15202b' : '#ffffff';
  const hover = toHex(mix(rgb, dark ? [0, 0, 0] : [255, 255, 255], 0.15));
  const badge = toHex(mix(rgb, dark ? [0, 0, 0] : [255, 255, 255], 0.6));
  const badgeFg = luminance(parseHex(badge)!) > 0.4 ? '#15202b' : '#ffffff';
  const out: Record<string, string> = {};

  for (const area of areas) {
    switch (area) {
      case 'titleBar':
        out['titleBar.activeBackground'] = bg;
        out['titleBar.activeForeground'] = fg;
        out['titleBar.inactiveBackground'] = bg + '99';
        out['titleBar.inactiveForeground'] = fg + '99';
        break;
      case 'statusBar':
        out['statusBar.background'] = bg;
        out['statusBar.foreground'] = fg;
        out['statusBarItem.hoverBackground'] = hover;
        break;
      case 'activityBar':
        out['activityBar.background'] = bg;
        out['activityBar.foreground'] = fg;
        out['activityBar.inactiveForeground'] = fg + '99';
        out['activityBar.activeBorder'] = fg;
        out['activityBarBadge.background'] = badge;
        out['activityBarBadge.foreground'] = badgeFg;
        break;
      case 'tabs':
        out['tab.activeBorderTop'] = bg;
        break;
      case 'panelBorder':
        out['panel.border'] = bg;
        break;
    }
  }
  return out;
}
