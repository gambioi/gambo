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

import { MicrophoneProfile, MicrophoneStore } from "@plugins/betterMicrophone.desktop/stores";
import { ProfilableStore, types } from "@plugins/philsPluginLibrary";
import { Logger } from "@utils/Logger";
import { lodash } from "@webpack/common";

const audioLogger = new Logger("PhilsPluginLibrary:audio");

export function getReplaceableAudioTransportationOptions(
    connection: types.Connection,
    get: ProfilableStore<MicrophoneStore, MicrophoneProfile>["get"]
) {
    const store = get();
    const { currentProfile } = store;
    const {
        channels, channelsEnabled, freq, freqEnabled, pacsize, pacsizeEnabled,
        rate, rateEnabled, voiceBitrate, voiceBitrateEnabled,
        agcBoost, agcBoostEnabled,
        boostLevel, boostLevelEnabled,
        noiseSuppressionOff, echoCancellationOff, opusAudioMode,
        fec, fecEnabled,
        expectedPacketLoss, expectedPacketLossEnabled,
        complexity, complexityEnabled,
    } = currentProfile as any;

    const { forceBitrate } = (store as any);

    // Chosen encode bitrate, in bits/s. encodingVoiceBitRate is only the transport
    // budget — the Opus encoder reads audioEncoder.rate, so it must be set too or
    // the encoder stays at Discord's 64000 (which stereo then splits in half).
    const targetBitrate = forceBitrate
        ? 320000
        : (voiceBitrateEnabled && voiceBitrate ? voiceBitrate * 1000 : undefined);

    // Boost level 0-4: progressively removes audio processing for louder raw signal.
    // Level ≥ 3 disables noise suppression, level ≥ 4 also disables echo cancellation.
    const activeLevel = (agcBoostEnabled && agcBoost && boostLevelEnabled && boostLevel != null)
        ? (boostLevel as number) : 0;

    // NS/EC can be disabled via boost level OR via independent toggles
    const disableNS = noiseSuppressionOff || activeLevel >= 3;
    const disableEC = echoCancellationOff || activeLevel >= 4;

    // Passthrough — keep Discord-stable audio. Only apply settings the user explicitly
    // toggled. NB: receiving a friend's stereo (L/R) is NOT achievable here — the decoder
    // channel count is set by native SDP negotiation, not exposed to plugins. That's a
    // Discord Canary voice feature; Vesktop's stable base negotiates mono receive.
    const encoderOverrides = {
        ...(opusAudioMode ? { application: "audio" } : {}),
        ...(targetBitrate ? { rate: targetBitrate } : {}),
        // Explicit rate override still wins over the bitrate slider.
        ...(rateEnabled && rate ? { rate } : {}),
        ...(pacsizeEnabled && pacsize ? { pacsize } : {}),
        ...(freqEnabled && freq ? { freq } : {}),
        ...(channelsEnabled && channels ? { channels } : {}),
        // Quality levers: FEC recovers lost packets, pltp plans redundancy for
        // expected loss %, complexity 0-10 sets Opus encode quality.
        ...(fecEnabled && fec != null ? { fec } : {}),
        ...(expectedPacketLossEnabled && expectedPacketLoss != null ? { pltp: expectedPacketLoss } : {}),
        ...(complexityEnabled && complexity != null ? { complexity } : {})
    };

    // The encoder settings are an override of Discord's own, never a replacement.
    // When getCodecOptions is unavailable — it has gone missing across client
    // updates before — sending the overrides alone hands the voice engine an
    // encoder config with no codec, no channel count and no sample rate, and the
    // RTC session never finishes negotiating. Say nothing about the encoder
    // instead, and let Discord use its defaults.
    const baseEncoder = connection.getCodecOptions?.("opus")?.audioEncoder;
    if (Object.keys(encoderOverrides).length > 0 && baseEncoder == null) {
        audioLogger.warn("getCodecOptions unavailable; leaving the Opus encoder untouched");
    }

    return {
        ...(targetBitrate ? { encodingVoiceBitRate: targetBitrate } : {}),
        ...(agcBoostEnabled && agcBoost != null ? { automaticGainControl: agcBoost } : {}),
        ...(disableNS ? { noiseSuppression: false } : {}),
        ...(disableEC ? { echoCancellation: false } : {}),
        ...(baseEncoder != null && Object.keys(encoderOverrides).length > 0
            ? { audioEncoder: { ...baseEncoder, ...encoderOverrides } }
            : {})
    };
}

export function patchConnectionAudioTransportOptions(
    connection: types.Connection,
    get: ProfilableStore<MicrophoneStore, MicrophoneProfile>["get"],
    logger?: Logger
) {
    if (!connection.conn) return { oldSetTransportOptions: (() => void 0) as any, forceUpdateTransportationOptions: () => void 0 };
    const oldSetTransportOptions = connection.conn.setTransportOptions;

    // Discord's own last transport options, snapshotted BEFORE we mutate them.
    // forceUpdate must rebuild a COMPLETE object from this: calling the native
    // setTransportOptions with a partial one leaves automaticGainControl /
    // noiseSuppression / echoCancellation undefined, which turns them OFF.
    let lastRealOptions: Record<string, any> | null = null;

    connection.conn.setTransportOptions = function (this: any, options: Record<string, any>) {
        lastRealOptions = lodash.cloneDeep(options);
        const replaceable = getReplaceableAudioTransportationOptions(connection, get);
        if (replaceable.encodingVoiceBitRate !== undefined) options.encodingVoiceBitRate = replaceable.encodingVoiceBitRate;
        if ((replaceable as any).automaticGainControl !== undefined) options.automaticGainControl = (replaceable as any).automaticGainControl;
        if ((replaceable as any).noiseSuppression !== undefined) options.noiseSuppression = (replaceable as any).noiseSuppression;
        if ((replaceable as any).echoCancellation !== undefined) options.echoCancellation = (replaceable as any).echoCancellation;
        if (!options.audioEncoder) options.audioEncoder = {};
        Object.assign(options.audioEncoder, replaceable.audioEncoder);
        return Reflect.apply(oldSetTransportOptions, this, [options]);
    };

    const forceUpdateTransportationOptions = () => {
        // Without a real snapshot we'd be sending a stub that silently disables
        // Discord's audio processing — skip instead; the hook applies our options
        // on the next natural setTransportOptions call anyway.
        if (!lastRealOptions) return;

        const transportOptions = lodash.merge(
            {},
            lastRealOptions,
            getReplaceableAudioTransportationOptions(connection, get)
        );
        logger?.info("Overridden Transport Options", transportOptions);
        oldSetTransportOptions(transportOptions);
    };

    return { oldSetTransportOptions, forceUpdateTransportationOptions };
}
