/*
 * Gambcord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";

const logger = new Logger("LysTheme");

// Measured on a visual-refresh build. The two families behave differently:
//
//   --background-base-*     pure black, the app's large backdrops. Making these
//                           translucent is what reveals the wallpaper.
//   --background-surface-*  dark greys, everything raised above the backdrop:
//                           popouts, dropdowns, tooltips, menus, cards, the
//                           settings panes. These sit over content, so at the
//                           backdrop's opacity their text collides with whatever
//                           is behind them.
//
// Both lists are deliberately narrow. A loose "anything with background in the
// name" filter also catches gradients, badges, switches and chips, which are
// decorative or carry meaning and must keep their own colour.
const BASE_NAME = [
    /^--(background|bg)-base-/,
    /^--background-(primary|secondary|secondary-alt|tertiary|accent)$/
];

const ELEVATED_NAME = [
    /^--(background|bg)-surface-/,
    /^--background-floating$/,
    /(modal|popout|tooltip|menu|overlay|elevated|raised)/
];

let styleEl: HTMLStyleElement | undefined;

/**
 * Discord's own values, captured before this module first overrides them.
 *
 * Re-reading the computed value on every apply would read back the override
 * from the previous apply and mix it again, so each slider move compounded the
 * transparency: the live preview drifted away from the number, and a restart —
 * which applies once, cleanly — looked like the settings had been lost.
 */
const originals = new Map<string, "base" | "elevated">();
const originalValues = new Map<string, string>();

function classify(name: string) {
    if (ELEVATED_NAME.some(re => re.test(name))) return "elevated" as const;
    if (BASE_NAME.some(re => re.test(name))) return "base" as const;
    return null;
}

function captureOriginals() {
    // Read from body: the theme class sits on a descendant of <html> in some
    // builds, and computed style on body has inherited whatever it set.
    const cs = getComputedStyle(document.body ?? document.documentElement);

    for (let i = 0; i < cs.length; i++) {
        const name = cs[i];
        if (!name.startsWith("--")) continue;

        const kind = classify(name);
        if (!kind) continue;

        const value = cs.getPropertyValue(name).trim();
        // Values look like color-mix(in oklab, hsl(...) 100%, #000 0%). Rather
        // than parse that zoo, re-mix the original with transparent, which
        // works for whatever colour syntax the client happens to use.
        if (!value || !CSS.supports("color", value)) continue;

        originals.set(name, kind);
        originalValues.set(name, value);
    }
}

export function applyPalette(baseAlpha: number, elevatedAlpha: number) {
    if (!originals.size) captureOriginals();

    const decls: string[] = [];
    let base = 0;
    let elevated = 0;

    for (const [name, kind] of originals) {
        const value = originalValues.get(name)!;
        const alpha = kind === "elevated" ? elevatedAlpha : baseAlpha;
        if (kind === "elevated") elevated++; else base++;

        decls.push(`${name}:color-mix(in srgb,${value} ${(alpha * 100).toFixed(1)}%,transparent) !important;`);
    }

    if (!decls.length) {
        logger.warn("No structural surface variables found; Discord will stay opaque");
        return;
    }

    // Broad selector list because the theme class is not always on :root, and
    // !important so a variable set further down still loses to this.
    const css = `:root,body,.theme-dark,.theme-light,[class*="theme-dark"],[class*="theme-light"]{${decls.join("")}}`;

    styleEl ??= Object.assign(document.createElement("style"), { id: "vc-lys-palette" });
    styleEl.textContent = css;
    if (!styleEl.isConnected) document.head.append(styleEl);

    logger.info(`Palette: ${base} backdrop vars at ${baseAlpha}, ${elevated} raised vars at ${elevatedAlpha}`);
}

export function removePalette() {
    styleEl?.remove();
    styleEl = undefined;
    // Drop the capture too, so a restart reads Discord's values rather than
    // whatever was left behind.
    originals.clear();
    originalValues.clear();
}
