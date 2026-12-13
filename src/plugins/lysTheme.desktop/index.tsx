/*
 * Gambcord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import { Devs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";

import { LysBackground } from "./background";
import { dumpDiagnostics, guardListComputer } from "./diagnostics";
import { applyPalette, removePalette } from "./palette";

const settings = definePluginSettings({
    blur: {
        type: OptionType.SLIDER,
        description: "Glass blur on the sidebars and member list",
        markers: [0, 15, 30, 45, 60],
        default: 30,
        stickToMarkers: false,
        onChange: applyCss
    },
    panelOpacity: {
        type: OptionType.SLIDER,
        description: "Panel opacity — lower shows more of the wallpaper",
        markers: [0, 0.25, 0.5, 0.75, 1],
        default: 0.55,
        stickToMarkers: false,
        onChange: applyAll
    },
    popoutOpacity: {
        type: OptionType.SLIDER,
        description: "Opacity of menus, tooltips, popouts and the settings panes — keep this high or their text collides with what is behind them",
        markers: [0.5, 0.7, 0.85, 0.95, 1],
        default: 0.95,
        stickToMarkers: false,
        onChange: applyAll
    },
    chatScrim: {
        type: OptionType.SLIDER,
        description: "Veil over the chat — the trade between photo and legibility",
        markers: [0, 0.25, 0.5, 0.75, 1],
        default: 0.4,
        stickToMarkers: false,
        onChange: applyCss
    },
    chatBlur: {
        type: OptionType.SLIDER,
        description: "Blur behind the chat — 0 keeps the photo sharp",
        markers: [0, 10, 20, 30, 40],
        default: 0,
        stickToMarkers: false,
        onChange: applyCss
    },
    brightness: {
        type: OptionType.SLIDER,
        description: "Wallpaper brightness",
        markers: [0.2, 0.6, 1, 1.3, 1.6],
        default: 1,
        stickToMarkers: false,
        onChange: applyBackground
    },
    zoom: {
        type: OptionType.SLIDER,
        description: "Wallpaper zoom",
        markers: [1, 1.25, 1.5, 1.75, 2],
        default: 1,
        stickToMarkers: false,
        onChange: applyBackground
    },
    fps: {
        type: OptionType.SLIDER,
        description: "Frame cap — the motion has 9-15 s periods, so 30 looks the same as 60 for half the cost",
        markers: [10, 20, 30, 45, 60],
        default: 30,
        stickToMarkers: true,
        onChange: applyBackground
    },
    dprCap: {
        type: OptionType.SLIDER,
        description: "Resolution cap — the wallpaper sits behind glass, so full device pixel ratio is wasted",
        markers: [0.75, 1, 1.25, 1.5, 2],
        default: 1.25,
        stickToMarkers: false,
        onChange: applyBackground
    },
    squircles: {
        type: OptionType.BOOLEAN,
        description: "iOS squircle server icons and avatars",
        default: true,
        onChange: applyCss
    },
    writeDiagnostics: {
        type: OptionType.BOOLEAN,
        description: "Write lys-diagnostics.txt to the Gambo folder — turn on if a Discord update breaks the theme",
        default: false
    }
});

let background: LysBackground | undefined;

/**
 * iOS app icons are a superellipse: |x|^n + |y|^n = 1 with n around 4.3. A
 * border-radius is visibly tighter at the corners, so the shape is emitted as
 * a clip path in objectBoundingBox units and reused by the stylesheet.
 */
function squirclePath(n = 4.3, steps = 96) {
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const x = Math.sign(ca) * Math.abs(ca) ** (2 / n);
        const y = Math.sign(sa) * Math.abs(sa) ** (2 / n);
        pts.push(`${(0.5 + x * 0.5).toFixed(5)},${(0.5 + y * 0.5).toFixed(5)}`);
    }
    return `M${pts.join("L")}Z`;
}

function mountSquircleDef() {
    if (document.getElementById("vc-lys-defs")) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "vc-lys-defs";
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    svg.innerHTML = `<defs><clipPath id="vc-lys-squircle" clipPathUnits="objectBoundingBox"><path d="${squirclePath()}"/></clipPath></defs>`;
    document.body.append(svg);
}

function applyCss() {
    const s = settings.store;
    const root = document.documentElement.style;
    root.setProperty("--lys-blur", `${s.blur}px`);
    root.setProperty("--lys-scrim", String(s.chatScrim));
    root.setProperty("--lys-chatblur", `${s.chatBlur}px`);
    root.setProperty("--lys-popout", String(s.popoutOpacity));
    document.body.classList.toggle("vc-lys-squircle", s.squircles);
}

function applyBackground() {
    const s = settings.store;
    background?.update({ brightness: s.brightness, zoom: s.zoom, fps: s.fps, dprCap: s.dprCap });
}

function applyAll() {
    applyCss();
    applyPalette(settings.store.panelOpacity, settings.store.popoutOpacity);
}

export default definePlugin({
    name: "LysTheme",
    description: "Animated lily wallpaper behind Discord, with iOS squircle icons and frosted glass surfaces",
    tags: ["Appearance", "Customisation"],
    authors: [Devs.o0],
    settings,

    async start() {
        guardListComputer();
        const s = settings.store;
        document.body.classList.add("vc-lys");
        mountSquircleDef();
        applyAll();

        background = new LysBackground({ brightness: s.brightness, zoom: s.zoom, fps: s.fps, dprCap: s.dprCap });
        await background.start();

        // Discord's class hashes and palette names change between builds. When
        // this theme breaks after an update, this is how to see what changed.
        if (s.writeDiagnostics) setTimeout(dumpDiagnostics, 25000);
    },

    stop() {
        background?.stop();
        background = undefined;
        removePalette();
        document.getElementById("vc-lys-defs")?.remove();
        document.body.classList.remove("vc-lys", "vc-lys-squircle");
    }
});
