/** Maps A2UI design tokens to host styles. */
import type { A2UiComponentJson, A2UiHostTheme, A2UiHostThemeOverrides, A2UiMessageJson, A2UiRgbTuple } from "./a2ui-types.js";
import { isJsonObject } from "./a2ui-json-object.js";
import type { A2UiJsonObject } from "./a2ui-json-object.js";

/**
 * Turns the style tokens of an AI-generated interface into real colors, names the theme files that
 * go with each theme,
 * and bridges any host application's CSS custom properties and computed DOM styles into Syncfusion
 * EJ2/Blazor `--color-sf-*`
 * variables and Chart/Scheduler palettes.
 *
 * @example
 * ```js
 * A2UiTokenMapper.resolveColorToken("danger", "dark"); // "#f87171"
 * const hostTheme = A2UiTokenMapper.detectHostTheme(containerEl);
 * const cssVars = A2UiTokenMapper.buildHostBridgeVariables(hostTheme);
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiTokenMapper {
  /**
   * The style sheet file for each supported theme: `tailwind`, `bootstrap5.3`, `fluent2`,
   * `material3`, `shadcn`, `highcontrast` and `fluent`.
   *
   * @type {Readonly<Record<string, string>>}
   * @see {@link SfRunner}
   */
  static readonly THEME_CSS_FILES = Object.freeze({
    tailwind: "tailwind.css",
    "bootstrap5.3": "bootstrap5.3.css",
    fluent2: "fluent2.css",
    material3: "material3.css",
    shadcn: "shadcn.css",
    highcontrast: "highcontrast.css",
    fluent: "fluent.css",
  });

  static #DEFAULT_LIGHT_TOKENS = Object.freeze({
    mode: "light",
    primaryColor: "#4f46e5",
    primaryHoverColor: "#4338ca",
    surfaceBackground: "#ffffff",
    pageBackground: "#f8fafc",
    textColor: "#0f172a",
    mutedTextColor: "#64748b",
    borderColor: "#e2e8f0",
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    borderRadius: "10px",
    chartPalette: Object.freeze(["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"]),
  });

  static #DEFAULT_DARK_TOKENS = Object.freeze({
    mode: "dark",
    primaryColor: "#6366f1",
    primaryHoverColor: "#818cf8",
    surfaceBackground: "#1e293b",
    pageBackground: "#0f172a",
    textColor: "#f8fafc",
    mutedTextColor: "#94a3b8",
    borderColor: "#334155",
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    borderRadius: "10px",
    chartPalette: Object.freeze(["#818cf8", "#38bdf8", "#34d399", "#fbbf24", "#f472b6", "#a78bfa"]),
  });

  /**
   * Converts a color token to a color value.
   *
   * The tokens `primary`, `success`, `warning` and `danger` (or `error`) give a color for the light
   * or the dark theme. A hex,
   * `rgb()` or `hsl()` color is kept as it is. A value with `;`, `url(` or `expression(` is
   * refused, so a style cannot be injected.
   *
   * @param {string} value The token or color.
   * @param {"light" | "dark"} [themeMode="light"] The theme.
   * @returns {string | null} The color, or `null` when the value is empty or unsafe.
   * @see {@link SfRunner}
   */
  static resolveColorToken(value: string | null | undefined, themeMode: "light" | "dark" | string = "light"): string | null {
    if (!value || !String(value).trim()) return null;
    const v = String(value).trim();
    if (v.includes(";") || /url\(|expression\(/i.test(v)) return null;
    if (v.startsWith("#") || /^(rgb|hsl)\(/i.test(v)) return v;

    const isDark = String(themeMode).toLowerCase() === "dark";
    switch (v.toLowerCase()) {
      case "primary":
        return isDark ? "#60a5fa" : "#2563eb";
      case "success":
        return isDark ? "#34d399" : "#16a34a";
      case "warning":
        return isDark ? "#fbbf24" : "#d97706";
      case "danger":
      case "error":
        return isDark ? "#f87171" : "#dc2626";
      default:
        return v;
    }
  }

  /**
   * Parses a CSS color (`#rgb`, `#rrggbb`, `rgb(r, g, b)`, or `r, g, b`) into `[r, g, b]` integers
   * (`0..255`).
   *
   * @param {string} color The color string.
   * @returns {[number, number, number] | null} The RGB tuple, or `null` when unparseable.
   * @see {@link SfRunner}
   */
  static parseRgbTuple(color: string | null | undefined): A2UiRgbTuple | null {
    if (!color || typeof color !== "string") return null;
    const s = color.trim();
    const hex6 = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
    if (hex6) {
      return [
        Number.parseInt(hex6[1], 16),
        Number.parseInt(hex6[2], 16),
        Number.parseInt(hex6[3], 16),
      ];
    }
    const hex3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (hex3) {
      return [
        Number.parseInt(hex3[1] + hex3[1], 16),
        Number.parseInt(hex3[2] + hex3[2], 16),
        Number.parseInt(hex3[3] + hex3[3], 16),
      ];
    }
    const rgbMatch = /^rgba?\(\s*(\d{1,3})\s*[\s,]+\s*(\d{1,3})\s*[\s,]+\s*(\d{1,3})/i.exec(s);
    if (rgbMatch) {
      return [
        Math.min(255, Number.parseInt(rgbMatch[1], 10)),
        Math.min(255, Number.parseInt(rgbMatch[2], 10)),
        Math.min(255, Number.parseInt(rgbMatch[3], 10)),
      ];
    }
    const tupleMatch = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(s);
    if (tupleMatch) {
      return [
        Math.min(255, Number.parseInt(tupleMatch[1], 10)),
        Math.min(255, Number.parseInt(tupleMatch[2], 10)),
        Math.min(255, Number.parseInt(tupleMatch[3], 10)),
      ];
    }
    return null;
  }

  static #rgbToHex([r, g, b]: A2UiRgbTuple) {
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
  }

  static #mixRgb(rgbA: A2UiRgbTuple, rgbB: A2UiRgbTuple, weightB: number): A2UiRgbTuple {
    const w = Math.max(0, Math.min(1, weightB));
    return [
      Math.round(rgbA[0] * (1 - w) + rgbB[0] * w),
      Math.round(rgbA[1] * (1 - w) + rgbB[1] * w),
      Math.round(rgbA[2] * (1 - w) + rgbB[2] * w),
    ];
  }

  static #relativeLuminance([r, g, b]: A2UiRgbTuple) {
    const chan = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
  }

  static #sanitizeCssValue(raw: string | null | undefined, fallback: string): string {
    if (!raw || typeof raw !== "string") return fallback;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.includes(";") || /url\(|expression\(|<\s*script/i.test(trimmed)) {
      return fallback;
    }
    return trimmed;
  }

  static #deriveHarmoniousChartPalette(primaryHex: string, isDark: boolean): string[] {
    const baseRgb: A2UiRgbTuple = A2UiTokenMapper.parseRgbTuple(primaryHex) ?? (isDark ? [99, 102, 241] : [79, 70, 229]);
    const secondary = A2UiTokenMapper.#rgbToHex(
      A2UiTokenMapper.#mixRgb(baseRgb, isDark ? [56, 189, 248] : [14, 165, 233], 0.65),
    );
    const emerald = isDark ? "#34d399" : "#10b981";
    const amber = isDark ? "#fbbf24" : "#f59e0b";
    const rose = isDark ? "#f472b6" : "#ec4899";
    const violet = A2UiTokenMapper.#rgbToHex(
      A2UiTokenMapper.#mixRgb(baseRgb, isDark ? [192, 132, 252] : [139, 92, 246], 0.55),
    );
    return [A2UiTokenMapper.#rgbToHex(baseRgb), secondary, emerald, amber, rose, violet];
  }

  /**
   * Resolves a normalized host theme token set from optional overrides or detected CSS custom
   * properties.
   *
   * @param {object} [overrides] Host theme overrides or detected values (`mode`, `primaryColor`,
   * `surfaceBackground`, `pageBackground`, `textColor`, `mutedTextColor`, `borderColor`,
   * `fontFamily`, `borderRadius`, `chartPalette`).
   * @returns {{mode: "light" | "dark", primaryColor: string, primaryHoverColor: string,
   * surfaceBackground: string, pageBackground: string, textColor: string, mutedTextColor: string,
   * borderColor: string, fontFamily: string, borderRadius: string, chartPalette: string[]}}
   * @see {@link SfRunner}
   */
  static resolveHostTheme(overrides: A2UiHostThemeOverrides = {}): A2UiHostTheme {
    const surfaceCandidate = overrides?.surfaceBackground ?? overrides?.pageBackground ?? null;
    const surfaceRgb = surfaceCandidate ? A2UiTokenMapper.parseRgbTuple(surfaceCandidate) : null;
    const inferredDark =
      overrides?.mode === "dark" ||
      (overrides?.mode !== "light" && surfaceRgb !== null && A2UiTokenMapper.#relativeLuminance(surfaceRgb) < 0.25);

    const defaults = inferredDark ? A2UiTokenMapper.#DEFAULT_DARK_TOKENS : A2UiTokenMapper.#DEFAULT_LIGHT_TOKENS;
    const primaryColor =
      A2UiTokenMapper.resolveColorToken(overrides?.primaryColor, defaults.mode) ?? defaults.primaryColor;
    const primaryRgb = A2UiTokenMapper.parseRgbTuple(primaryColor) ?? [79, 70, 229];
    const autoHoverHex = A2UiTokenMapper.#rgbToHex(
      A2UiTokenMapper.#mixRgb(primaryRgb, inferredDark ? [255, 255, 255] : [0, 0, 0], 0.16),
    );

    const primaryHoverColor =
      A2UiTokenMapper.resolveColorToken(overrides?.primaryHoverColor, defaults.mode) ?? autoHoverHex;
    const surfaceBackground =
      A2UiTokenMapper.resolveColorToken(overrides?.surfaceBackground, defaults.mode) ?? defaults.surfaceBackground;
    const pageBackground =
      A2UiTokenMapper.resolveColorToken(overrides?.pageBackground, defaults.mode) ?? defaults.pageBackground;
    const textColor =
      A2UiTokenMapper.resolveColorToken(overrides?.textColor, defaults.mode) ?? defaults.textColor;
    const mutedTextColor =
      A2UiTokenMapper.resolveColorToken(overrides?.mutedTextColor, defaults.mode) ?? defaults.mutedTextColor;
    const borderColor =
      A2UiTokenMapper.resolveColorToken(overrides?.borderColor, defaults.mode) ?? defaults.borderColor;
    const fontFamily = A2UiTokenMapper.#sanitizeCssValue(overrides?.fontFamily, defaults.fontFamily);
    const borderRadius = A2UiTokenMapper.#sanitizeCssValue(overrides?.borderRadius, defaults.borderRadius);

    const chartPalette =
      Array.isArray(overrides?.chartPaletteColors) && overrides.chartPaletteColors.length > 0
        ? overrides.chartPaletteColors
            .map((c) => A2UiTokenMapper.resolveColorToken(c, defaults.mode))
            .filter((c): c is string => Boolean(c))
        : A2UiTokenMapper.#deriveHarmoniousChartPalette(primaryColor, inferredDark);

    return {
      mode: inferredDark ? "dark" : "light",
      primaryColor,
      primaryHoverColor,
      surfaceBackground,
      pageBackground,
      textColor,
      mutedTextColor,
      borderColor,
      fontFamily,
      borderRadius,
      chartPaletteColors: chartPalette,
    };
  }

  /**
   * Probes a host DOM element (and `document.documentElement` / `document.body`) to automatically
   * detect the host
   * application's active design tokens (primary brand color, surface background, text color, border
   * color, font family,
   * border radius, and light/dark mode). Safe to call in SSR / Node.js (falls back to
   * `resolveHostTheme(overrides)`).
   *
   * @param {Element | null} [element] The DOM container hosting the A2UI surface.
   * @param {object} [overrides] Explicit overrides that take precedence over DOM-detected values.
   * @returns {{mode: "light" | "dark", primaryColor: string, primaryHoverColor: string,
   * surfaceBackground: string, pageBackground: string, textColor: string, mutedTextColor: string,
   * borderColor: string, fontFamily: string, borderRadius: string, chartPalette: string[]}}
   * @see {@link SfRunner}
   */
  static detectHostTheme(element: Element | null = null, overrides: A2UiHostThemeOverrides = {}): A2UiHostTheme {
    if (typeof globalThis.window === "undefined" || typeof globalThis.getComputedStyle !== "function") {
      return A2UiTokenMapper.resolveHostTheme(overrides);
    }

    const docEl = globalThis.document?.documentElement ?? null;
    const bodyEl = globalThis.document?.body ?? null;
    const targetEl = element ?? bodyEl ?? docEl;
    if (!targetEl) {
      return A2UiTokenMapper.resolveHostTheme(overrides);
    }

    const targetStyle = globalThis.getComputedStyle(targetEl);
    const rootStyle = docEl ? globalThis.getComputedStyle(docEl) : targetStyle;
    const bodyStyle = bodyEl ? globalThis.getComputedStyle(bodyEl) : targetStyle;

    const readCssVar = (...names: string[]) => {
      for (const name of names) {
        const fromTarget = targetStyle?.getPropertyValue?.(name)?.trim();
        if (fromTarget) return fromTarget;
        const fromBody = bodyStyle?.getPropertyValue?.(name)?.trim();
        if (fromBody) return fromBody;
        const fromRoot = rootStyle?.getPropertyValue?.(name)?.trim();
        if (fromRoot) return fromRoot;
      }
      return null;
    };

    const rawPrimary = readCssVar(
      "--sf-a2ui-primary",
      "--brand",
      "--accent",
      "--primary",
      "--color-primary",
      "--bs-primary",
      "--mui-palette-primary-main",
      "--color-sf-primary",
    );
    const rawPrimaryHover = readCssVar("--sf-a2ui-primary-hover", "--brand-hover", "--primary-hover");
    const rawSurface = readCssVar(
      "--sf-a2ui-surface",
      "--surface",
      "--panel",
      "--card",
      "--bs-body-bg",
      "--background",
    );
    const rawPageBg = readCssVar("--bg", "--page-bg", "--background") ?? bodyStyle?.backgroundColor ?? null;
    const rawText =
      readCssVar("--sf-a2ui-text", "--ink", "--text", "--foreground", "--bs-body-color") ??
      targetStyle?.color ??
      bodyStyle?.color ??
      null;
    const rawMuted = readCssVar("--sf-a2ui-muted", "--muted", "--muted-foreground", "--bs-secondary-color");
    const rawBorder = readCssVar("--sf-a2ui-border", "--border", "--bs-border-color");
    const rawRadius = readCssVar("--sf-a2ui-radius", "--radius", "--bs-border-radius");
    const rawFont =
      readCssVar("--sf-a2ui-font", "--font-sans") ??
      targetStyle?.fontFamily ??
      bodyStyle?.fontFamily ??
      null;

    const explicitDarkAttr =
      docEl?.classList?.contains?.("dark") ||
      bodyEl?.classList?.contains?.("dark") ||
      docEl?.getAttribute?.("data-theme") === "dark" ||
      bodyEl?.getAttribute?.("data-theme") === "dark";

    const detectedBg = rawSurface ?? rawPageBg;
    const bgTuple = detectedBg ? A2UiTokenMapper.parseRgbTuple(detectedBg) : null;
    const isDark =
      overrides?.mode === "dark" ||
      (overrides?.mode !== "light" &&
        (explicitDarkAttr || (bgTuple !== null && A2UiTokenMapper.#relativeLuminance(bgTuple) < 0.25)));

    return A2UiTokenMapper.resolveHostTheme({
      mode: isDark ? "dark" : "light",
      primaryColor: overrides?.primaryColor ?? rawPrimary ?? undefined,
      primaryHoverColor: overrides?.primaryHoverColor ?? rawPrimaryHover ?? undefined,
      surfaceBackground: overrides?.surfaceBackground ?? rawSurface ?? undefined,
      pageBackground: overrides?.pageBackground ?? rawPageBg ?? undefined,
      textColor: overrides?.textColor ?? rawText ?? undefined,
      mutedTextColor: overrides?.mutedTextColor ?? rawMuted ?? undefined,
      borderColor: overrides?.borderColor ?? rawBorder ?? undefined,
      fontFamily: overrides?.fontFamily ?? rawFont ?? undefined,
      borderRadius: overrides?.borderRadius ?? rawRadius ?? undefined,
      chartPaletteColors: overrides?.chartPaletteColors,
    });
  }

  /**
   * Builds a map of CSS custom properties that bridge the host application's design tokens onto
   * Syncfusion EJ2 & Blazor
   * theme variables (`--color-sf-*`, `--sf-a2ui-*`).
   *
   * Note: Syncfusion's `fluent2.css` and `tailwind.css` themes use comma-separated RGB channel
   * triplets (e.g. `79, 70, 229`)
   * inside `rgba(var(--color-sf-primary), 1)` for `--color-sf-*` variables, alongside hex/color
   * variables for layout.
   *
   * @param {object} [themeOrOverrides] A resolved host theme or partial overrides.
   * @returns {Record<string, string>} A dictionary of CSS custom property names to values.
   * @see {@link SfRunner}
   */
  static buildHostBridgeVariables(themeOrOverrides: A2UiHostThemeOverrides = {}): Record<string, string> {
    const theme =
      themeOrOverrides?.primaryColor && themeOrOverrides?.surfaceBackground && themeOrOverrides?.chartPaletteColors
        ? (themeOrOverrides as A2UiHostTheme)
        : A2UiTokenMapper.resolveHostTheme(themeOrOverrides);

    const isDark = theme.mode === "dark";
    const primaryRgb = A2UiTokenMapper.parseRgbTuple(theme.primaryColor) ?? [79, 70, 229];
    const hoverRgb = A2UiTokenMapper.parseRgbTuple(theme.primaryHoverColor) ?? [67, 56, 202];
    const surfaceRgb =
      A2UiTokenMapper.parseRgbTuple(theme.surfaceBackground) ?? (isDark ? [30, 41, 59] : [255, 255, 255]);
    const pageRgb =
      A2UiTokenMapper.parseRgbTuple(theme.pageBackground) ?? (isDark ? [15, 23, 42] : [248, 250, 252]);
    const textRgb =
      A2UiTokenMapper.parseRgbTuple(theme.textColor) ?? (isDark ? [248, 250, 252] : [15, 23, 42]);
    const mutedRgb =
      A2UiTokenMapper.parseRgbTuple(theme.mutedTextColor) ?? (isDark ? [148, 163, 184] : [100, 116, 139]);
    const borderRgb =
      A2UiTokenMapper.parseRgbTuple(theme.borderColor) ?? (isDark ? [51, 65, 85] : [226, 232, 240]);

    const tintBgRgb = A2UiTokenMapper.#mixRgb(surfaceRgb, primaryRgb, isDark ? 0.22 : 0.09);
    const tintBorderRgb = A2UiTokenMapper.#mixRgb(borderRgb, primaryRgb, isDark ? 0.45 : 0.32);
    const altRowRgb = A2UiTokenMapper.#mixRgb(surfaceRgb, pageRgb, 0.55);
    const hoverRowRgb = A2UiTokenMapper.#mixRgb(surfaceRgb, primaryRgb, isDark ? 0.16 : 0.06);

    const fmtRgb = (tuple: A2UiRgbTuple) => `${tuple[0]}, ${tuple[1]}, ${tuple[2]}`;

    return {
      // Host-level semantic A2UI variables
      "--sf-a2ui-mode": theme.mode,
      "--sf-a2ui-primary": theme.primaryColor,
      "--sf-a2ui-primary-hover": theme.primaryHoverColor,
      "--sf-a2ui-primary-rgb": fmtRgb(primaryRgb),
      "--sf-a2ui-primary-tint": A2UiTokenMapper.#rgbToHex(tintBgRgb),
      "--sf-a2ui-primary-border": A2UiTokenMapper.#rgbToHex(tintBorderRgb),
      "--sf-a2ui-surface": theme.surfaceBackground,
      "--sf-a2ui-page-bg": theme.pageBackground,
      "--sf-a2ui-alt-row": A2UiTokenMapper.#rgbToHex(altRowRgb),
      "--sf-a2ui-hover-row": A2UiTokenMapper.#rgbToHex(hoverRowRgb),
      "--sf-a2ui-text": theme.textColor,
      "--sf-a2ui-muted": theme.mutedTextColor,
      "--sf-a2ui-border": theme.borderColor,
      "--sf-a2ui-font": theme.fontFamily,
      "--sf-a2ui-radius": theme.borderRadius,

      // Syncfusion EJ2 & Blazor Fluent2 / Tailwind / Material3 RGB triplet & color variables
      "--color-sf-primary": fmtRgb(primaryRgb),
      "--color-sf-primary-bg-color-hover": fmtRgb(hoverRgb),
      "--color-sf-primary-bg-color-pressed": fmtRgb(hoverRgb),
      "--color-sf-primary-text-color": "255, 255, 255",
      "--color-sf-content-bg-color": fmtRgb(surfaceRgb),
      "--color-sf-content-bg-color-alt1": fmtRgb(altRowRgb),
      "--color-sf-content-bg-color-alt2": fmtRgb(pageRgb),
      "--color-sf-content-bg-color-hover": fmtRgb(hoverRowRgb),
      "--color-sf-content-text-color": fmtRgb(textRgb),
      "--color-sf-content-text-color-alt1": fmtRgb(mutedRgb),
      "--color-sf-content-text-color-alt2": fmtRgb(mutedRgb),
      "--color-sf-border-light": fmtRgb(borderRgb),
      "--color-sf-border": fmtRgb(borderRgb),
      "--font-family": theme.fontFamily,
    };
  }

  /**
   * Generates a scoped CSS stylesheet that normalizes Syncfusion EJ2 & Blazor controls
   * (`.e-control`, `.e-card`, `.e-grid`,
   * `.e-tab`, `.e-stepper`, `.e-btn`, `.e-input-group`, `.e-chip-list`, `.e-listview`,
   * `.e-schedule`, `.e-gantt`) and A2UI
   * layout primitives so they seamlessly inherit the host container's `--sf-a2ui-*` variables.
   *
   * @param {string} [scopeSelector=".sf-a2ui-theme-scope"] The CSS selector scoping the A2UI
   * surface container.
   * @returns {string} The scoped CSS text.
   * @see {@link SfRunner}
   */
  static buildHostBridgeStylesheet(scopeSelector = ".sf-a2ui-theme-scope") {
    const s = A2UiTokenMapper.#sanitizeCssValue(scopeSelector, ".sf-a2ui-theme-scope");
    return `
${s}, ${s} .e-control, ${s} .e-widget {
  font-family: var(--sf-a2ui-font, inherit) !important;
  color: var(--sf-a2ui-text, inherit);
}
${s} .e-card {
  background: var(--sf-a2ui-surface) !important;
  color: var(--sf-a2ui-text) !important;
  border: 1px solid var(--sf-a2ui-border) !important;
  border-radius: var(--sf-a2ui-radius, 10px) !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04) !important;
  padding: 16px !important;
  margin-bottom: 14px !important;
}
${s} .e-card .e-card-header .e-card-header-caption .e-card-header-title,
${s} .e-card .e-card-title {
  color: var(--sf-a2ui-text) !important;
  font-weight: 700 !important;
}
${s} .e-card .e-card-header .e-card-header-caption .e-card-sub-title {
  color: var(--sf-a2ui-muted) !important;
}
${s} .e-btn.e-primary, ${s} button.e-primary {
  background-color: var(--sf-a2ui-primary) !important;
  border-color: var(--sf-a2ui-primary) !important;
  color: #ffffff !important;
  border-radius: calc(var(--sf-a2ui-radius, 10px) - 2px) !important;
  font-weight: 600 !important;
}
${s} .e-btn.e-primary:hover, ${s} button.e-primary:hover {
  background-color: var(--sf-a2ui-primary-hover) !important;
  border-color: var(--sf-a2ui-primary-hover) !important;
}
${s} .e-btn:not(.e-primary) {
  background-color: var(--sf-a2ui-surface) !important;
  color: var(--sf-a2ui-text) !important;
  border-color: var(--sf-a2ui-border) !important;
  border-radius: calc(var(--sf-a2ui-radius, 10px) - 2px) !important;
}
${s} .e-grid {
  border-color: var(--sf-a2ui-border) !important;
  border-radius: var(--sf-a2ui-radius, 10px) !important;
  overflow: hidden !important;
  background: var(--sf-a2ui-surface) !important;
}
${s} .e-grid .e-gridheader, ${s} .e-grid .e-headercell {
  background-color: var(--sf-a2ui-page-bg) !important;
  color: var(--sf-a2ui-muted) !important;
  border-color: var(--sf-a2ui-border) !important;
  font-weight: 600 !important;
}
${s} .e-grid .e-rowcell {
  background-color: var(--sf-a2ui-surface) !important;
  color: var(--sf-a2ui-text) !important;
  border-color: var(--sf-a2ui-border) !important;
}
${s} .e-grid .e-altrow .e-rowcell {
  background-color: var(--sf-a2ui-alt-row) !important;
}
${s} .e-grid .e-row:hover .e-rowcell {
  background-color: var(--sf-a2ui-hover-row) !important;
}
${s} .e-tab .e-tab-header {
  background: transparent !important;
  border-bottom: 1px solid var(--sf-a2ui-border) !important;
}
${s} .e-tab .e-tab-header .e-toolbar-item .e-tab-text {
  color: var(--sf-a2ui-muted) !important;
  font-weight: 600 !important;
}
${s} .e-tab .e-tab-header .e-toolbar-item.e-active .e-tab-text {
  color: var(--sf-a2ui-primary) !important;
}
${s} .e-tab .e-tab-header .e-indicator {
  background: var(--sf-a2ui-primary) !important;
}
${s} .e-input-group, ${s} .e-float-input {
  background: var(--sf-a2ui-surface) !important;
  color: var(--sf-a2ui-text) !important;
  border-color: var(--sf-a2ui-border) !important;
  border-radius: calc(var(--sf-a2ui-radius, 10px) - 3px) !important;
}
${s} .e-input-group.e-input-focus {
  border-color: var(--sf-a2ui-primary) !important;
}
${s} .e-chip-list .e-chip {
  background-color: var(--sf-a2ui-primary-tint) !important;
  color: var(--sf-a2ui-primary) !important;
  border: 1px solid var(--sf-a2ui-primary-border) !important;
  border-radius: 999px !important;
  font-weight: 600 !important;
}
${s} .e-stepper .e-step-Valid .e-step-indicator,
${s} .e-stepper .e-step-inprogress .e-step-indicator {
  background-color: var(--sf-a2ui-primary) !important;
  border-color: var(--sf-a2ui-primary) !important;
  color: #ffffff !important;
}
${s} .e-slider-container .e-slider .e-range {
  background-color: var(--sf-a2ui-primary) !important;
}
${s} .e-slider-container .e-slider .e-handle {
  background-color: var(--sf-a2ui-primary) !important;
  border-color: var(--sf-a2ui-primary) !important;
}
${s} .e-listview {
  border: 1px solid var(--sf-a2ui-border) !important;
  border-radius: var(--sf-a2ui-radius, 10px) !important;
  background: var(--sf-a2ui-surface) !important;
}
${s} .e-listview .e-list-header {
  background: var(--sf-a2ui-page-bg) !important;
  color: var(--sf-a2ui-text) !important;
  border-bottom: 1px solid var(--sf-a2ui-border) !important;
  font-weight: 700 !important;
}
${s} .e-listview .e-list-item {
  background: var(--sf-a2ui-surface) !important;
  color: var(--sf-a2ui-text) !important;
  border-bottom: 1px solid var(--sf-a2ui-border) !important;
}
`.trim();
  }

  /**
   * Adapts an A2UI surface definition's non-CSS canvas/SVG properties (such as `SyncfusionChart`
   * series `fill` and `theme`,
   * and `SyncfusionScheduler` event `CategoryColor`) so they automatically match the host
   * application's resolved theme palette
   * and light/dark mode.
   *
   * @param {object} surfaceDef The A2UI surface definition (`messages[]`, `components[]`).
   * @param {object} [themeOrOverrides] A resolved host theme or partial overrides.
   * @returns {object} A cloned surface definition with host-adapted chart and scheduler colors.
   * @see {@link SfRunner}
   */
  static applyHostThemeToSurface<T extends A2UiJsonObject>(surfaceDef: T, themeOrOverrides: A2UiHostThemeOverrides = {}): T {
    if (!surfaceDef || typeof surfaceDef !== "object") return surfaceDef;
    const theme =
      themeOrOverrides?.primaryColor && Array.isArray(themeOrOverrides?.chartPaletteColors)
        ? (themeOrOverrides as A2UiHostTheme)
        : A2UiTokenMapper.resolveHostTheme(themeOrOverrides);

    const palette = theme.chartPaletteColors;
    const chartThemeName = theme.mode === "dark" ? "Fluent2Dark" : "Fluent2";
    const cloned = JSON.parse(JSON.stringify(surfaceDef)) as T & {
      components?: A2UiComponentJson[];
      messages?: A2UiMessageJson[];
    };

    const adaptComponentNode = (comp: A2UiComponentJson): A2UiComponentJson => {
      if (!comp || typeof comp !== "object") return comp;
      const compType = comp.component ?? comp.componentType ?? "";
      if (compType === "SyncfusionChart" || compType === "SyncfusionAccumulationChart") {
        comp.theme = chartThemeName;
        comp.palettes = [...palette];
        if (Array.isArray(comp.series)) {
          comp.series = comp.series.map((s: A2UiJsonObject, idx: number) => ({
            ...s,
            fill: palette[idx % palette.length],
          }));
        }
      } else if (compType === "SyncfusionScheduler" && Array.isArray(comp.events)) {
        comp.events = comp.events.map((ev: A2UiJsonObject, idx: number) => ({
          ...ev,
          CategoryColor: palette[idx % palette.length],
        }));
      }
      if (isJsonObject(comp.rawNode)) {
        adaptComponentNode(comp.rawNode as A2UiComponentJson);
      }
      return comp;
    };

    if (Array.isArray(cloned.components)) {
      cloned.components = cloned.components.map(adaptComponentNode);
    }
    if (Array.isArray(cloned.messages)) {
      for (const msg of cloned.messages) {
        if (Array.isArray(msg?.updateComponents?.components)) {
          msg.updateComponents.components = msg.updateComponents.components.map(adaptComponentNode);
        }
      }
    }
    return cloned;
  }
}
