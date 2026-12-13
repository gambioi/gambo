/*
 * Gambo, a modification for Discord's desktop app
 * Copyright (c) 2023 Vendicated and contributors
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

import { PluginInfo } from "@plugins/betterScreenshare.desktop/constants";
import { openScreenshareModal } from "@plugins/betterScreenshare.desktop/modals";
import { ScreenshareAudioPatcher, ScreensharePatcher } from "@plugins/betterScreenshare.desktop/patchers";
import { onStreamSubmit, StreamSettings } from "@plugins/betterScreenshare.desktop/patches";
import { initScreenshareAudioStore, initScreenshareStore } from "@plugins/betterScreenshare.desktop/stores";
import { addSettingsPanelButton, Emitter, removeSettingsPanelButton, ScreenshareSettingsIcon } from "@plugins/philsPluginLibrary";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

export default definePlugin({
    name: "BetterScreenshare",
    description: "This plugin allows you to further customize your screenshare.",
    authors: [Devs.o0],
    dependencies: ["PhilsPluginLibrary"],
    patches: [
        {
            find: "Using uninitialized GoLiveModalContextDispatch",
            replacement: [
                {
                    // Add our settings below the footer that holds the stream settings and the start button
                    match: /\{align:"right"\}\)\]\}\)\]\}\),\i&&\(0,\i\.jsx\)\("div",\{className:\i\.\i,children:\(0,\i\.jsx\)\(\i,\{onClose:\i\}\)\}\)/,
                    replace: "$&,$self.StreamSettings()"
                },
                {
                    match: /(?<=useCallback\(async \i=>\{)(?=\i\.\i\.updateSetting\(\i\.notifyFriends\))/,
                    replace: "$self.onStreamSubmit();"
                }
            ]
        }
    ],
    start(): void {
        initScreenshareStore();
        initScreenshareAudioStore();

        this.screensharePatcher = new ScreensharePatcher().patch();
        this.screenshareAudioPatcher = new ScreenshareAudioPatcher().patch();

        addSettingsPanelButton({
            name: PluginInfo.PLUGIN_NAME,
            icon: ScreenshareSettingsIcon,
            tooltipText: "Screenshare Settings",
            onClick: openScreenshareModal
        });
    },
    stop(): void {
        this.screensharePatcher?.unpatch();
        this.screenshareAudioPatcher?.unpatch();

        Emitter.removeAllListeners(PluginInfo.PLUGIN_NAME);

        removeSettingsPanelButton(PluginInfo.PLUGIN_NAME);
    },
    toolboxActions: {
        "Open Screenshare Settings": openScreenshareModal
    },
    StreamSettings,
    onStreamSubmit
});
