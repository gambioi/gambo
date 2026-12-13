/*
 * Gambo, a modification for Discord's desktop app
 * Copyright (c) 2026 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import "./styles.css";

import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

// Discord stopped marking its own title bar as a draggable region: WM_NCHITTEST
// returns HTCLIENT across the whole bar instead of HTCAPTION, so Windows never
// starts a move loop and the window cannot be dragged.
//
// Chromium only collects -webkit-app-region from real elements, never from
// pseudo-elements, so this cannot be done from QuickCSS alone. Hence a real
// strip laid over the empty middle of the bar.

let strip: HTMLDivElement | undefined;

export default definePlugin({
    name: "WindowDragFix",
    description: "Lets you drag the window by its title bar again, which Discord's own title bar no longer allows",
    authors: [Devs.o0],

    start() {
        strip = document.createElement("div");
        strip.className = "vc-wdf-strip";
        document.body.append(strip);
    },

    stop() {
        strip?.remove();
        strip = undefined;
    }
});
