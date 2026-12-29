// Every theme must define the same tokens, for light and for dark, chart colors
// that color-blind readers can tell apart, and every theme but classic must be
// readable by someone with weaker eyesight.
import fs from "node:fs";
import path from "node:path";

const DIR = path.join(import.meta.dirname, "../src/themes");
const BASE = "classic";

const SERIES = [1, 2, 3, 4, 5, 6].map((n) => `chart-${n}`);
const SERIES_APART = 15;
const SERIES_APART_COLOR_BLIND = 8;
const SERIES_FROM_STATUS = 10;

const TEXT = 4.5;
const BODY_TEXT = 7;
const OUTLINE = 3;

const PAIRS = [
  ["foreground", "background", BODY_TEXT],
  ["foreground", "card", BODY_TEXT],
  ["foreground", "muted", BODY_TEXT],
  ["popover-foreground", "popover", BODY_TEXT],
  ["card-foreground", "card", BODY_TEXT],
  ["accent-foreground", "accent", BODY_TEXT],
  ["secondary-foreground", "secondary", BODY_TEXT],
  ["muted-foreground", "secondary", TEXT],
  ["tonal-foreground", "secondary", TEXT],
  ["primary", "secondary", OUTLINE],
  ["sidebar-foreground", "sidebar", BODY_TEXT],
  ["sidebar-accent-foreground", "sidebar-accent", BODY_TEXT],
  ["foreground", "chat-in", BODY_TEXT],
  ["foreground", "chat-out", BODY_TEXT],
  ["muted-foreground", "background", BODY_TEXT],
  ["muted-foreground", "card", BODY_TEXT],
  ["muted-foreground", "muted", BODY_TEXT],
  ["muted-foreground", "accent", TEXT],
  ["muted-foreground", "chat-out", TEXT],
  ["primary-foreground", "primary", TEXT],
  ["primary", "background", TEXT],
  ["primary", "accent", TEXT],
  ["primary", "muted", TEXT],
  ["tonal-foreground", "tonal", TEXT],
  ["tonal-foreground", "accent", TEXT],
  ["foreground", "tonal", BODY_TEXT],
  ["muted-foreground", "tonal", TEXT],
  ["destructive", "background", TEXT],
  ["success-strong", "background", TEXT],
  ["warning-strong", "background", TEXT],
  ["destructive-strong", "background", TEXT],
  ["on-color", "destructive", TEXT],
  ["on-color", "step-messaging", OUTLINE],
  ["on-color", "step-timing", OUTLINE],
  ["on-color", "step-logic", OUTLINE],
  ["on-color", "step-crm", OUTLINE],
  ["on-color", "step-extra-1", OUTLINE],
  ["on-color", "step-extra-2", OUTLINE],
  ["input", "background", OUTLINE],
  ["ring", "background", OUTLINE],
  ["success", "background", OUTLINE],
  ["warning", "background", OUTLINE],
  ["menu-foreground", "menu-background", BODY_TEXT],
  ["menu-foreground", "menu-hover", BODY_TEXT],
  ["menu-title", "menu-background", BODY_TEXT],
  ["menu-muted-foreground", "menu-background", BODY_TEXT],
  ["menu-active-foreground", "menu-active", TEXT],
  ["menu-badge-foreground", "menu-badge", TEXT],
];

function toLinearRgb([L, C, H]) {
  const hue = (H * Math.PI) / 180;
  const a = C * Math.cos(hue);
  const b = C * Math.sin(hue);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((channel) => Math.min(1, Math.max(0, channel)));
}

function luminance(color) {
  const [r, g, b] = toLinearRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

// Machado, Oliveira and Fernandes 2009, full severity, on linear RGB.
const COLOR_BLINDNESS = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
};

function toOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How different two colors look, as 100 x the distance in OKLab. */
function distance(a, b, blindness) {
  const [p, q] = [a, b].map((color) => {
    const rgb = toLinearRgb(color);
    const seen = blindness
      ? COLOR_BLINDNESS[blindness].map((row) =>
          Math.min(
            1,
            Math.max(
              0,
              row.reduce((sum, x, i) => sum + x * rgb[i], 0),
            ),
          ),
        )
      : rgb;
    return toOklab(seen);
  });
  return 100 * Math.hypot(...p.map((x, i) => x - q[i]));
}

function seriesProblems(tokens) {
  const found = [];
  const require = (what, value, least) => {
    if (value < least) {
      found.push(`${what} is ${value.toFixed(2)}, needs ${least}`);
    }
  };
  const color = (name) => readColor(tokens, name);

  SERIES.forEach((name, i) => {
    require(`${name} on popover`, contrast(
      color(name),
      color("popover"),
    ), OUTLINE);
    for (const other of SERIES.slice(i + 1)) {
      const pair = [color(name), color(other)];
      require(`${name} from ${other}`, distance(...pair), SERIES_APART);
      for (const blindness of Object.keys(COLOR_BLINDNESS)) {
        require(`${name} from ${other} with ${blindness}`, distance(
          ...pair,
          blindness,
        ), SERIES_APART_COLOR_BLIND);
      }
    }
    for (const status of ["destructive", "warning"]) {
      require(`${name} from ${status}`, distance(
        color(name),
        color(status),
      ), SERIES_FROM_STATUS);
    }
  });
  return found;
}

const toHex = (color) =>
  "#" +
  toLinearRgb(color)
    .map((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

function readBlocks(theme) {
  const css = fs
    .readFileSync(path.join(DIR, `${theme}.css`), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = { light: {}, dark: {} };
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const mode = selector.includes(".dark") ? "dark" : "light";
    for (const [, name, value] of body.matchAll(/--([\w-]+):([^;]+);/g)) {
      blocks[mode][name] = value.trim();
    }
  }
  return blocks;
}

function readColor(tokens, name) {
  const value = tokens[name] ?? "";
  const alias = value.match(/^var\(--([\w-]+)\)$/);
  if (alias) return readColor(tokens, alias[1]);

  const parts = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  if (!parts) throw new Error(`--${name} is not a plain oklch color: ${value}`);
  return parts.slice(1).map(Number);
}

/** The colors `.stage-tone` and `.avatar-tint` in global.css make of a hue. */
function huePairs(tokens, hue) {
  const n = (name) => Number(tokens[name]);
  const isWarm = Math.cos(((hue - 82) * Math.PI) / 180) > 0.74 ? 1 : 0;
  const lift = n("warm-lift") * isWarm;
  const drop = n("warm-ink-drop") * isWarm;
  return {
    "stage text on its fill": [
      [n("stage-on-l") - drop, 0, 0],
      [n("stage-dot-l") + lift, n("stage-dot-c"), hue],
    ],
    "stage text on its tint": [
      [n("stage-fg-l"), n("stage-fg-c"), hue],
      [n("stage-bg-l"), n("stage-bg-c"), hue],
    ],
    "avatar initials": [
      [n("avatar-fg-l") - drop, n("avatar-fg-c"), hue],
      [n("avatar-bg-l") + lift, n("avatar-bg-c"), hue],
    ],
  };
}

const problems = [];
const registry = fs.readFileSync(path.join(DIR, "registry.ts"), "utf8");
const themes = [...registry.matchAll(/^\s+id: "(\w+)",$/gm)].map((m) => m[1]);
const expected = Object.keys(readBlocks(BASE).light);

for (const theme of themes) {
  const blocks = readBlocks(theme);

  const [, light, dark] = registry
    .slice(registry.indexOf(`id: "${theme}",`))
    .match(/antdPrimary: \{ light: "(#\w*)", dark: "(#\w*)" \}/);
  for (const [mode, hex] of Object.entries({ light, dark })) {
    const primary = toHex(readColor(blocks[mode], "primary"));
    if (primary !== hex) {
      problems.push(`${theme} ${mode}: antdPrimary is ${hex}, not ${primary}`);
    }

    for (const name of expected) {
      if (!(name in blocks[mode])) {
        problems.push(`${theme} ${mode}: --${name} is missing`);
      }
    }
    for (const name of Object.keys(blocks[mode])) {
      if (!expected.includes(name)) {
        problems.push(`${theme} ${mode}: --${name} is not in ${BASE}`);
      }
    }
  }

  for (const [mode, tokens] of Object.entries(blocks)) {
    for (const problem of seriesProblems(tokens)) {
      problems.push(`${theme} ${mode}: ${problem}`);
    }
  }

  if (theme === BASE) continue;

  for (const [mode, tokens] of Object.entries(blocks)) {
    for (const [front, back, least] of PAIRS) {
      const ratio = contrast(readColor(tokens, front), readColor(tokens, back));
      if (ratio < least) {
        problems.push(
          `${theme} ${mode}: ${front} on ${back} is ${ratio.toFixed(2)}, needs ${least}`,
        );
      }
    }
    for (let hue = 0; hue < 360; hue += 5) {
      for (const [name, colors] of Object.entries(huePairs(tokens, hue))) {
        const ratio = contrast(...colors);
        if (ratio < TEXT) {
          problems.push(
            `${theme} ${mode}: ${name} at hue ${hue} is ${ratio.toFixed(2)}, needs ${TEXT}`,
          );
        }
      }
    }
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${themes.length} themes OK`);
