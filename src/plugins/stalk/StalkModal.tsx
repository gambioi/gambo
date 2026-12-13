/*
 * Gambo, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ModalContent, ModalHeader, ModalRoot, ModalSize, openModal } from "@utils/modal";
import { RenderModalProps } from "@gambo/discord-types";
import { ChannelRouter, ChannelStore, Forms, GuildStore, TextInput, useState, useStateFromStores, UserStore, VoiceStateStore } from "@webpack/common";

interface Row {
    userId: string;
    name: string;
    username: string;
    avatar: string;
    channelName: string;
    channelId: string;
    guildName: string;
}

// Everyone currently in a voice channel your client can see (i.e. in mutual servers).
// Re-computed by useStateFromStores whenever voice states change → the list is live.
function useVoiceRows(): Row[] {
    return useStateFromStores([VoiceStateStore], () => {
        const states = VoiceStateStore.getAllVoiceStates();
        const rows: Row[] = [];
        for (const users of Object.values(states) as any[]) {
            for (const userId of Object.keys(users)) {
                const channelId = users[userId]?.channelId;
                if (!channelId) continue;
                const channel = ChannelStore.getChannel(channelId);
                if (!channel) continue;
                const user = UserStore.getUser(userId) as any;
                const guild = channel.guild_id ? GuildStore.getGuild(channel.guild_id) : null;
                rows.push({
                    userId,
                    name: user?.globalName || user?.username || userId,
                    username: user?.username || "",
                    avatar: user?.getAvatarURL?.(guild?.id, 32) || "",
                    channelName: channel.name,
                    channelId,
                    guildName: guild?.name || "DM / Group"
                });
            }
        }
        return rows;
    });
}

function StalkModal({ rootProps }: { rootProps: RenderModalProps; }) {
    const [query, setQuery] = useState("");
    const rows = useVoiceRows();

    const q = query.trim().toLowerCase();
    const filtered = (q
        ? rows.filter(r => r.name.toLowerCase().includes(q) || r.username.toLowerCase().includes(q) || r.userId.includes(q))
        : rows
    ).slice(0, 100);

    const goTo = (channelId: string) => {
        ChannelRouter.transitionToChannel(channelId);
        rootProps.onClose();
    };

    return (
        <ModalRoot {...rootProps} size={ModalSize.SMALL}>
            <ModalHeader>
                <Forms.FormTitle tag="h2" style={{ margin: 0 }}>Stalk — qui est en vocal</Forms.FormTitle>
            </ModalHeader>
            <ModalContent>
                <div style={{ padding: "12px 4px", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <TextInput
                        value={query}
                        placeholder="Tape un username ou ID…"
                        onChange={setQuery}
                        autoFocus
                    />
                    <Forms.FormText style={{ opacity: 0.6, fontSize: "0.75em" }}>
                        Montre uniquement les gens en vocal dans tes serveurs communs.
                    </Forms.FormText>

                    {filtered.length === 0 && (
                        <div className="vc-stalk-empty">
                            {q ? "Personne de ce nom en vocal (ou pas de serveur commun)." : "Personne en vocal dans tes serveurs."}
                        </div>
                    )}

                    <div className="vc-stalk-list">
                        {filtered.map(r => (
                            <div key={r.userId} className="vc-stalk-row" onClick={() => goTo(r.channelId)}>
                                {r.avatar && <img className="vc-stalk-avatar" src={r.avatar} alt="" />}
                                <div className="vc-stalk-info">
                                    <div className="vc-stalk-name">{r.name}</div>
                                    <div className="vc-stalk-loc">🔊 {r.channelName} · {r.guildName}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </ModalContent>
        </ModalRoot>
    );
}

export function openStalkModal() {
    openModal(props => <StalkModal rootProps={props} />);
}
