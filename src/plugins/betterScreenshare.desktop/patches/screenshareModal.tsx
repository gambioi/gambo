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

import ErrorBoundary from "@components/ErrorBoundary";
import { Flex } from "@components/Flex";
import { AudioSourceSelect, OpenScreenshareSettingsButton } from "@plugins/betterScreenshare.desktop/components";
import { screenshareStore } from "@plugins/betterScreenshare.desktop/stores";
import { SettingsModalCard, SettingsModalCardItem } from "@plugins/philsPluginLibrary";
import { React } from "@webpack/common";

import Plugin from "..";

const StreamSettingsCards = ErrorBoundary.wrap(() => {
    const { use } = screenshareStore;

    const { audioSourceEnabled, setAudioSourceEnabled } = use();

    const cardProps = { style: { border: "1px solid var(--primary-800)", flex: 1 } };

    return (
        <div style={{ margin: "1em", display: "flex", gap: "1em" }}>
            <SettingsModalCard cardProps={cardProps} title="Stream Settings">
                <SettingsModalCardItem>
                    <Flex flexDirection="column">
                        <OpenScreenshareSettingsButton title="Advanced Settings" />
                    </Flex>
                </SettingsModalCardItem>
            </SettingsModalCard>
            <SettingsModalCard
                cardProps={cardProps}
                switchEnabled
                switchProps={{
                    checked: audioSourceEnabled ?? false,
                    onChange: status => setAudioSourceEnabled(status)
                }}
                title="Audio Source">
                <SettingsModalCardItem>
                    <AudioSourceSelect isDisabled={!audioSourceEnabled} />
                </SettingsModalCardItem>
            </SettingsModalCard>
        </div>
    );
}, { noop: true });

export const StreamSettings = () => <StreamSettingsCards />;

export function onStreamSubmit() {
    // Patchers only do anything on real Discord desktop (native conn). On Vesktop they
    // no-op; never let them block the actual submit.
    try {
        const { screensharePatcher, screenshareAudioPatcher } = Plugin;
        if (screensharePatcher) {
            screensharePatcher.forceUpdateTransportationOptions();
            if (screensharePatcher.connection?.connectionState === "CONNECTED")
                screensharePatcher.forceUpdateDesktopSourceOptions();
        }
        if (screenshareAudioPatcher)
            screenshareAudioPatcher.forceUpdateTransportationOptions();
    } catch { /* don't break Go Live */ }
}
