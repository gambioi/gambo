/*
 * Gambcord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PluginNative } from "@utils/types";
import { wreq } from "@webpack";

const Native = GamboNative.pluginHelpers.LysTheme as PluginNative<typeof import("./native")>;

/** Class names from the element under a point up through its ancestors. */
function chainAt(x: number, y: number, depth = 7) {
    const el = document.elementFromPoint(x, y);
    const out: string[] = [];
    for (let n: Element | null = el, i = 0; n && i < depth; n = n.parentElement, i++) {
        const cls = typeof n.className === "string" ? n.className : String((n as any).className?.baseVal ?? "");
        out.push(`${n.tagName.toLowerCase()}${cls ? "." + cls.trim().split(/\s+/).join(".") : ""}`);
    }
    return out;
}

function backgroundVars() {
    const cs = getComputedStyle(document.body);
    const rows: string[] = [];
    for (let i = 0; i < cs.length; i++) {
        const name = cs[i];
        if (!name.startsWith("--") || !/bg|background|surface/i.test(name)) continue;
        rows.push(`${name} = ${cs.getPropertyValue(name).trim()}`);
    }
    return rows;
}

/**
 * Discord's class names carry a per-build hash and its palette variables have
 * been renamed across redesigns. When an update breaks the theme, this records
 * what the client actually has, readable without DevTools.
 */
export function dumpDiagnostics() {
    const canvas = document.querySelector<HTMLCanvasElement>(".vc-lys-canvas");
    const w = window.innerWidth;
    const h = window.innerHeight;

    const probes: Array<[string, number, number]> = [
        ["server rail", 36, Math.round(h * 0.4)],
        ["channel sidebar", 200, Math.round(h * 0.4)],
        ["chat area", Math.round(w * 0.5), Math.round(h * 0.5)],
        ["member list", w - 110, Math.round(h * 0.3)],
        ["title bar", Math.round(w * 0.5), 14],
        ["composer", Math.round(w * 0.5), h - 40]
    ];

    const vars = backgroundVars();
    const appMount = document.getElementById("app-mount");

    const text = [
        `viewport: ${w}x${h}`,
        `html.class: ${document.documentElement.className}`,
        `body.class: ${document.body.className}`,
        `canvas: ${canvas ? `${canvas.width}x${canvas.height} z=${getComputedStyle(canvas).zIndex}` : "ABSENT"}`,
        `app-mount bg: ${appMount ? getComputedStyle(appMount).backgroundColor : "no #app-mount"}`,
        "",
        `--- background/surface custom properties (${vars.length}) ---`,
        ...vars,
        "",
        "--- element chains ---",
        ...probes.flatMap(([label, x, y]) => [`[${label}] @${x},${y}`, ...chainAt(x, y).map(s => "    " + s)])
    ].join("\n");

    Native.writeDiagnostics(text);
}

/**
 * TEMPORARY, remove once the Modal finder fix in webpack/common/modals.ts is
 * confirmed on this client.
 *
 * Discord's sectioned list computer was being constructed with no `sections`
 * and `compute()` then read `.length` off undefined, taking the whole client
 * down whenever a plugin's settings were opened. The root cause was the wrong
 * Modal component being matched; this only stops a recurrence from crashing
 * the client while that fix goes untested.
 */
export function guardListComputer() {
    let Cls: any;

    for (const id of Object.keys(wreq.c)) {
        let exports: any;
        try { exports = (wreq.c as any)[id]?.exports; } catch { continue; }
        if (!exports || typeof exports !== "object") continue;

        for (const key of Object.keys(exports)) {
            let v: any;
            try { v = exports[key]; } catch { continue; }
            if (typeof v === "function" && v.prototype?.compute && v.prototype?.mergeProps) { Cls = v; break; }
        }
        if (Cls) break;
    }

    if (!Cls) return;

    const original = Cls.prototype.compute;
    Cls.prototype.compute = function (this: any, ...args: unknown[]) {
        if (this.sections == null) this.sections = [];
        return original.apply(this, args);
    };
}

