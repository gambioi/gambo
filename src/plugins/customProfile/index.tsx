/*
 * Gambo, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { get, set } from "@api/DataStore";
import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import BadgeAPIPlugin from "@plugins/_api/badges";
import { Devs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";
import { Message, User } from "@gambo/discord-types";
import { FluxDispatcher, Menu, SnowflakeUtils, UserStore } from "@webpack/common";

import { openSetProfileModal } from "./SetProfileModal";

// Shows the chosen badges on YOUR OWN profile (whatever account is logged in), in real Discord order.
// Nitro & Boost are single sliders → only ONE tier shows at a time (pick your level).
const myId = () => UserStore.getCurrentUser()?.id;

// Icons via jsDelivr (mezotv/discord-badges) — CSP-friendly CDN.
const CDN = "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/";
const img = (p: string) => p.startsWith("http") ? p : CDN + p;

// Standard badges in Discord's OFFICIAL order — ascending user-flag bit value
// (Staff=1, Partner=2, HypeSquad=4, BugHunter1=8, Houses=64/128/256,
//  EarlySupporter=512, BugHunter2=16384, VerifiedDev=131072, ModAlumni=262144,
//  ActiveDev=4194304). Nitro & Boost render after all of these.
const STANDARD: { key: string; name: string; icon: string; }[] = [
    { key: "staff", name: "Discord Staff", icon: "assets/discord-staff.svg" },
    { key: "partner", name: "Partnered Server Owner", icon: "assets/discord-partner.svg" },
    { key: "hypesquadEvents", name: "HypeSquad Events", icon: "assets/hype-squad-events.svg" },
    { key: "bugHunter1", name: "Bug Hunter", icon: "assets/discord-bug-hunter-green.svg" },
    { key: "bravery", name: "HypeSquad Bravery", icon: "assets/hype-squad-bravery.svg" },
    { key: "brilliance", name: "HypeSquad Brilliance", icon: "assets/hype-squad-brilliance.svg" },
    { key: "balance", name: "HypeSquad Balance", icon: "assets/hype-squad-balance.svg" },
    // Crisp modern asset from Discord's own badge-icons CDN (the mezotv SVG is the old low-detail art).
    { key: "earlySupporter", name: "Early Supporter", icon: "https://cdn.discordapp.com/badge-icons/7060786766c9c840eb3019e725d2b358.png" },
    { key: "bugHunter2", name: "Golden Bug Hunter", icon: "assets/discord-bug-hunter-gold.svg" },
    { key: "verifiedDev", name: "Early Verified Bot Developer", icon: "assets/discord-bot-dev.svg" },
    { key: "modAlumni", name: "Moderator Programs Alumni", icon: "assets/discord-mod.svg" },
    { key: "activeDev", name: "Active Developer", icon: "assets/active-developer.svg" },
];

// Nitro tenure tiers — slider value 1..8 (0 = off)
const NITRO: { name: string; icon: string; }[] = [
    { name: "Nitro — Bronze (1 month)", icon: "assets/subscriptions/badges/bronze.png" },
    { name: "Nitro — Silver (3 months)", icon: "assets/subscriptions/badges/silver.png" },
    { name: "Nitro — Gold (6 months)", icon: "assets/subscriptions/badges/gold.png" },
    { name: "Nitro — Platinum (12 months)", icon: "assets/subscriptions/badges/platinum.png" },
    { name: "Nitro — Diamond (24 months)", icon: "assets/subscriptions/badges/diamond.png" },
    { name: "Nitro — Emerald (36 months)", icon: "assets/subscriptions/badges/emerald.png" },
    { name: "Nitro — Ruby (60 months)", icon: "assets/subscriptions/badges/ruby.png" },
    { name: "Nitro — Opal (72 months)", icon: "assets/subscriptions/badges/opal.png" },
];

// Server Boost tiers — slider value 1..9 (0 = off)
const BOOST: { name: string; icon: string; }[] = [
    { name: "Server Boost (1 month)", icon: "assets/boosts/discord-boost-1.svg" },
    { name: "Server Boost (2 months)", icon: "assets/boosts/discord-boost-2.svg" },
    { name: "Server Boost (3 months)", icon: "assets/boosts/discord-boost-3.svg" },
    { name: "Server Boost (6 months)", icon: "assets/boosts/discord-boost-4.svg" },
    { name: "Server Boost (9 months)", icon: "assets/boosts/discord-boost-5.svg" },
    { name: "Server Boost (12 months)", icon: "assets/boosts/discord-boost-6.svg" },
    { name: "Server Boost (15 months)", icon: "assets/boosts/discord-boost-7.svg" },
    { name: "Server Boost (18 months)", icon: "assets/boosts/discord-boost-8.svg" },
    { name: "Server Boost (24 months)", icon: "assets/boosts/discord-boost-9.svg" },
];

// ─── settings: standard toggles + Nitro/Boost sliders ───────────────────────────
const settingsDef: Record<string, any> = {};
for (const b of STANDARD)
    settingsDef[b.key] = { type: OptionType.BOOLEAN, description: `Show "${b.name}"`, default: false };
settingsDef.nitroLevel = {
    type: OptionType.SLIDER,
    description: "Nitro tier — 0=off, 1=Bronze, 2=Silver, 3=Gold, 4=Platinum, 5=Diamond, 6=Emerald, 7=Ruby, 8=Opal",
    markers: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    default: 0,
    stickToMarkers: true,
};
settingsDef.boostLevel = {
    type: OptionType.SLIDER,
    description: "Server Boost — 0=off, 1=1mo, 2=2mo, 3=3mo, 4=6mo, 5=9mo, 6=12mo, 7=15mo, 8=18mo, 9=24mo",
    markers: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    default: 0,
    stickToMarkers: true,
};
settingsDef.hideRealBadges = {
    type: OptionType.BOOLEAN,
    description: "Auto-hide ALL your real Discord badges — show only the ones you picked here (removes the double Nitro + your real quest/orbs/gift badges)",
    default: false,
};

const settings = definePluginSettings(settingsDef);

// One dynamic provider → full control of order + Nitro/Boost exclusivity.
const provider: ProfileBadge = {
    id: "custombadges-provider",
    position: BadgePosition.END,
    shouldShow: ({ userId }) => userId === myId(),
    getBadges: ({ userId }) => {
        if (userId !== myId()) return [];
        const s = settings.store as any;
        const out: { name: string; icon: string; }[] = [];

        for (const b of STANDARD) if (s[b.key]) out.push(b);

        const n = Math.round(s.nitroLevel ?? 0);
        if (n >= 1 && n <= NITRO.length) out.push(NITRO[n - 1]);

        const bo = Math.round(s.boostLevel ?? 0);
        if (bo >= 1 && bo <= BOOST.length) out.push(BOOST[bo - 1]);

        return out.map((x, i) => ({
            id: `cb-${i}`,
            key: `cb-${i}`,
            description: x.name,
            iconSrc: img(x.icon),
            position: BadgePosition.END,
        }));
    },
};

// ─── Per-user profile overrides (username + creation date) ──────────────────────
// LOCAL ONLY — these change what YOUR client renders. Nobody else sees them.
export interface ProfileOverride { name?: string; created?: number; }
export const DATASTORE_KEY = "customProfiles";
export let overrides: Record<string, ProfileOverride> = {};

(async () => {
    overrides = (await get<Record<string, ProfileOverride>>(DATASTORE_KEY)) || {};
    reapplyAll();
})();

export function getOverride(id?: string): ProfileOverride | undefined {
    if (!id) return;
    const o = overrides[id];
    if (o && (o.name || o.created != null)) return o;
    return undefined;
}

// Override the cached user's globalName (the display name almost every surface reads:
// account panel, popout, member list, DM list, mentions). LOCAL only — Discord never
// sends globalName to the server, so this stays on your screen.
function reapplyName(id: string) {
    const u = UserStore.getUser(id) as any;
    if (!u) return;
    const name = getOverride(id)?.name;
    if (name) {
        if (u.__cpReal === undefined) u.__cpReal = u.globalName ?? null;
        u.globalName = name;
    } else if (u.__cpReal !== undefined) {
        u.globalName = u.__cpReal;
        delete u.__cpReal;
    }
}

function reapplyAll() {
    for (const id of Object.keys(overrides)) reapplyName(id);
}

function restoreAll() {
    for (const id of Object.keys(overrides)) {
        const u = UserStore.getUser(id) as any;
        if (u?.__cpReal !== undefined) { u.globalName = u.__cpReal; delete u.__cpReal; }
    }
}

// Discord may re-fetch a user and reset globalName → re-apply our override.
// Our own USER_UPDATE dispatch (below) re-enters here but only mutates, never re-dispatches, so no loop.
function onUserUpdate({ user }: any) {
    if (user?.id && getOverride(user.id)) reapplyName(user.id);
}

export async function setOverride(id: string, o: ProfileOverride) {
    if (!o.name && o.created == null) delete overrides[id];
    else overrides[id] = o;
    await set(DATASTORE_KEY, overrides);
    reapplyName(id);
    // Force every subscribed component to re-render with the new name.
    const u = UserStore.getUser(id);
    if (u) FluxDispatcher.dispatch({ type: "USER_UPDATE", user: u });
}

// Runtime wraps — installed on start(), restored on stop(). No regex patches, so
// they survive Discord updates as long as these util functions keep their names.
type AnyFn = (...args: any[]) => any;
const originals: { obj: any; key: string; fn: AnyFn; }[] = [];

function wrap(obj: any, key: string, make: (orig: AnyFn) => AnyFn) {
    if (!obj || typeof obj[key] !== "function") return;
    const orig = obj[key].bind(obj);
    originals.push({ obj, key, fn: obj[key] });
    obj[key] = make(orig);
}

const IconPen = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M14.06 6.19l3.75 3.75L8.94 18.8H5.19v-3.75l8.87-8.86Zm5.66-1.68l-1.86-1.86a1 1 0 0 0-1.41 0l-1.6 1.6 3.75 3.75 1.6-1.6a1 1 0 0 0 0-1.42l-.48-.47Z" />
    </svg>
);

const userContextPatch: NavContextMenuPatchCallback = (children, { user }: { user: User; }) => {
    if (user?.id == null) return;
    children.push(
        <Menu.MenuSeparator />,
        <Menu.MenuItem
            id="edit-custom-profile"
            label="Edit Custom Profile"
            icon={IconPen}
            action={() => openSetProfileModal(user.id)}
        />
    );
};

export default definePlugin({
    name: "CustomProfile",
    description: "Show any badges on your own profile (toggles + Nitro/Boost sliders), and locally override ANY user's displayed username and account creation date. All client-side — only you see it.",
    authors: [Devs.o0],
    tags: ["Appearance", "Customisation"],
    settings,
    contextMenus: {
        "user-context": userContextPatch
    },

    patches: [
        // When enabled for the owner, replace the profile's real badges with only ours.
        {
            find: "getLegacyUsername(){",
            replacement: {
                match: /getBadges\(\)\{/,
                replace: "$&if($self.shouldHideReal(this))return $self.ownBadges(this);"
            }
        },
        // Override the displayed username in the chat message header (proven site).
        {
            find: '="SYSTEM_TAG"',
            replacement: {
                match: /(?<=onContextMenu:\i,children:)\i\?(?=.{0,100}?user[Nn]ame:)/,
                replace: "$self.renderName(arguments[0]),_cpOld:$&"
            }
        }
    ],

    shouldHideReal(profile: any) {
        try { return profile?.userId === myId() && !!(settings.store as any).hideRealBadges; } catch { return false; }
    },

    ownBadges(profile: any) {
        try { return BadgeAPIPlugin.getBadges({ userId: profile.userId, guildId: profile.guildId }) ?? []; } catch { return []; }
    },

    // Chat message header name — returns the local override if set, else the normal
    // display name (nick → global name → username), matching Discord's own choice.
    renderName: ErrorBoundary.wrap(({ author, message, withMentionPrefix }: {
        author: { nick: string; authorId: string; }; message: Message; withMentionPrefix?: boolean;
    }) => {
        const id = author?.authorId ?? message?.author?.id;
        const prefix = withMentionPrefix ? "@" : "";
        const base = author?.nick || (message?.author as any)?.globalName || message?.author?.username || "";
        const name = getOverride(id)?.name || base;
        return <>{prefix}{name}</>;
    }, { noop: true }),

    start() {
        addProfileBadge(provider);

        // Username override everywhere (via cached globalName) + keep it applied on re-fetch.
        FluxDispatcher.subscribe("USER_UPDATE", onUserUpdate);
        reapplyAll();

        // Creation date override — only for snowflakes that match an overridden USER id,
        // so message timestamps (different snowflakes) are never touched. This is a
        // module-namespace call site, so wrapping the method takes effect.
        wrap(SnowflakeUtils, "extractTimestamp", orig => (id: any) => {
            const o = getOverride(String(id));
            if (o?.created != null) return o.created;
            return orig(id);
        });
    },

    stop() {
        removeProfileBadge(provider);
        FluxDispatcher.unsubscribe("USER_UPDATE", onUserUpdate);
        restoreAll();
        // Restore every wrapped function.
        for (const { obj, key, fn } of originals.splice(0)) obj[key] = fn;
    }
});
