/** Builds workbench.colorCustomizations entries from a rule's color. */

export type RGB = [number, number, number];

export type AreaName = 'titleBar' | 'statusBar' | 'activityBar' | 'tabs' | 'panelBorder';

export const AREA_NAMES: AreaName[] = ['titleBar', 'statusBar', 'activityBar', 'tabs', 'panelBorder'];

/** An area to color, optionally darker (shade < 0) or lighter (shade > 0) than the rule's color. */
export interface AreaSpec {
  area: AreaName;
  shade: number; // lightness offset: -1 .. 0 (unchanged) .. 1, e.g. 0.1 = 10 points lighter
}

export const DEFAULT_AREAS: AreaSpec[] = [
  { area: 'titleBar', shade: 0 },
  { area: 'statusBar', shade: 0 },
  { area: 'activityBar', shade: 0 },
];

/** Every key the extension may write (used to back up and restore the original values). */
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

/**
 * Built-in named colors, usable as a rule's "color" (e.g. "color": "blue").
 * Keep schemas/folder-colors.schema.json in sync when changing this list.
 * Names are matched case-insensitively, ignoring spaces, dashes and underscores,
 * so "deepPurple", "deep-purple" and "Deep Purple" are the same color.
 */
export const NAMED_COLORS: Record<string, string> = {
  red: '#e53935',
  pink: '#d81b60',
  purple: '#8e24aa',
  deepPurple: '#5e35b1',
  indigo: '#3949ab',
  blue: '#1e88e5',
  lightBlue: '#039be5',
  cyan: '#00acc1',
  teal: '#00897b',
  green: '#43a047',
  lightGreen: '#7cb342',
  lime: '#c0ca33',
  yellow: '#fdd835',
  amber: '#ffb300',
  orange: '#fb8c00',
  deepOrange: '#f4511e',
  brown: '#6d4c41',
  gray: '#757575',
  grey: '#757575',
  blueGray: '#546e7a',
};

/**
 * Lightness of the gray that "tint" pulls toward: dark for dark themes, light for light themes.
 * Tinting keeps the hue, lowers the saturation and moves the lightness toward this value.
 */
export const BASE_LIGHTNESS = {
  dark: 0.25,
  light: 0.85,
};

/** Named values accepted by "tint" (color intensity, 0 = gray, 1 = pure color). */
export const TINT_CONSTANTS: Record<string, number> = {
  muted: 0.08, // mostly gray with a hint of the color
  subtle: 0.25, // a clear but soft accent
  vivid: 1, // the pure color (default)
};

/** Named values accepted by "shade" (lightness offset, -1..1). */
export const SHADE_CONSTANTS: Record<string, number> = {
  darker: -0.1,
  lighter: 0.1,
};

export function normalizeColorName(name: string): string {
  return name.toLowerCase().replace(/[\s_-]/g, '');
}

const NAMED_LOOKUP = new Map(Object.entries(NAMED_COLORS).map(([k, v]) => [normalizeColorName(k), v]));

export function parseHex(color: string): RGB | undefined {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return undefined;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * Resolves a color value: a hex code, a name defined in the config's "colors" object,
 * or a built-in name. User names take precedence over built-in ones, and may themselves
 * refer to another user name or to a built-in name.
 */
export function resolveColor(value: string, userColors: Record<string, string> = {}): RGB | undefined {
  const user = new Map(Object.entries(userColors).map(([k, v]) => [normalizeColorName(k), v]));
  let current = value;
  for (let hops = 0; hops < 10; hops++) {
    const rgb = parseHex(current);
    if (rgb) return rgb;
    const key = normalizeColorName(current);
    const next = user.get(key) ?? NAMED_LOOKUP.get(key);
    if (next === undefined || next === current) return undefined;
    current = next;
  }
  return undefined; // reference loop
}

export function toHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

type HSL = [number, number, number]; // h in [0, 360), s and l in [0, 1]

export function rgbToHsl([r, g, b]: RGB): HSL {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

export function hslToRgb([h, s, l]: HSL): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Lowers a color's intensity: keeps the hue, scales the saturation by `tint`
 * and moves the lightness toward `baseLightness`. tint = 1 leaves the color unchanged.
 */
export function applyTint(rgb: RGB, tint: number, baseLightness: number): RGB {
  const t = clamp01(tint);
  if (t >= 1) return rgb;
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb([h, s * t, baseLightness + (l - baseLightness) * t]);
}

/** Shifts a color's lightness by `shade` (0.1 = 10 points lighter), keeping hue and saturation. */
export function applyShade(rgb: RGB, shade: number): RGB {
  if (!shade) return rgb;
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb([h, s, clamp01(l + shade)]);
}

export interface BuildOptions {
  /** Color intensity: 0 = gray, 1 = the pure color. */
  tint: number;
  /** Lightness offset applied to every area (from the rule), added to each area's own shade. */
  shade: number;
  /** Lightness of the gray that tint pulls toward (depends on the light/dark theme). */
  baseLightness: number;
}

/** Returns the colors to write for the given base color and areas. */
export function buildColorCustomizations(rgb: RGB, areas: AreaSpec[], options: BuildOptions): Record<string, string> {
  const tint = clamp01(options.tint);
  const tinted = applyTint(rgb, tint, options.baseLightness);
  const out: Record<string, string> = {};

  for (const { area, shade: areaShade } of areas) {
    const shade = options.shade + areaShade;
    const c = applyShade(tinted, shade);
    const bg = toHex(c);
    const light = luminance(c) > 0.4;
    const fg = light ? '#15202b' : '#ffffff';
    const toward: RGB = light ? [0, 0, 0] : [255, 255, 255];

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
        out['statusBarItem.hoverBackground'] = toHex(mix(c, toward, 0.15));
        break;
      case 'activityBar': {
        // Badge keeps the pure color so the accent stays visible even with a low tint.
        const badge = tint >= 1 ? mix(c, toward, 0.6) : rgb;
        out['activityBar.background'] = bg;
        out['activityBar.foreground'] = fg;
        out['activityBar.inactiveForeground'] = fg + '99';
        out['activityBar.activeBorder'] = tint >= 1 ? fg : toHex(rgb);
        out['activityBarBadge.background'] = toHex(badge);
        out['activityBarBadge.foreground'] = luminance(badge) > 0.4 ? '#15202b' : '#ffffff';
        break;
      }
      case 'tabs':
        // A thin border: use the pure color so it stays visible.
        out['tab.activeBorderTop'] = toHex(applyShade(rgb, shade));
        break;
      case 'panelBorder':
        out['panel.border'] = toHex(applyShade(rgb, shade));
        break;
    }
  }
  return out;
}
