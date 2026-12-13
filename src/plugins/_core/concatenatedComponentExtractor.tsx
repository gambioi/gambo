/*
 * Gambo, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { setColorPicker, setCreateScroller } from "@webpack/common";

export default definePlugin({
    name: "ConcatenatedComponentExtractor",
    description: "Extract components that have been concatenated by the bundler",
    authors: [Devs.o0],

    required: true,

    patches: [
        {
            find: "#{intl::USER_SETTINGS_PROFILE_COLOR_SELECT_COLOR}),focusProps:",
            replacement: {
                match: /(?=function (\i)\(\i\)\{let\{onChange:\i,onClose:\i,[^}]+?showEyeDropper:)/,
                replace: "$self.setColorPicker($1);"
            }
        },
        {
            find: /="ltr",orientation:\i="vertical"[^}]+?customTheme:/,
            replacement: {
                // React 19 dropped forwardRef here: the factory now returns a plain
                // one-argument component that destructures `ref` out of props. Both
                // shapes are accepted so the patch survives either client.
                match: /(?=function (\i)\(\i,\i,\i\)\{(?:.{0,30}?return \i\.forwardRef\(function\(\i,\i\)|.{0,30}?return function\(\i\))\{let\{[^}]+?="ltr",orientation:)/,
                replace: "$self.setCreateScroller($1);"
            }
        }
    ],

    setCreateScroller,
    setColorPicker,
});
