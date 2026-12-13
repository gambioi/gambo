/*
 * Gambo, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ModalContent, ModalFooter, ModalHeader, ModalRoot, ModalSize, openModal } from "@utils/modal";
import { RenderModalProps } from "@gambo/discord-types";
import { Button, Forms, SnowflakeUtils, TextInput, useState, UserStore } from "@webpack/common";

import { getOverride, setOverride } from ".";

function toDateInput(ms?: number): string {
    if (ms == null) return "";
    try { return new Date(ms).toISOString().slice(0, 10); } catch { return ""; }
}

function SetProfileModal({ rootProps, userId }: { rootProps: RenderModalProps; userId: string; }) {
    const existing = getOverride(userId);
    const user = UserStore.getUser(userId) as any;
    const realName = user?.globalName || user?.username || userId;

    const [name, setName] = useState(existing?.name ?? "");
    // extractTimestamp is wrapped when the plugin runs, so this already reflects any override.
    const [date, setDate] = useState(toDateInput(existing?.created ?? SnowflakeUtils.extractTimestamp(userId)));

    async function save() {
        const created = date ? new Date(date).getTime() : undefined;
        await setOverride(userId, {
            name: name.trim() || undefined,
            created: Number.isFinite(created) ? created : undefined
        });
        rootProps.onClose();
    }

    async function clear() {
        await setOverride(userId, {});
        rootProps.onClose();
    }

    return (
        <ModalRoot {...rootProps} size={ModalSize.SMALL}>
            <ModalHeader>
                <Forms.FormTitle tag="h2" style={{ margin: 0 }}>Custom Profile</Forms.FormTitle>
            </ModalHeader>
            <ModalContent>
                <div style={{ padding: "12px 4px", display: "flex", flexDirection: "column", gap: "14px" }}>
                    <div>
                        <Forms.FormTitle tag="h5">Username</Forms.FormTitle>
                        <TextInput
                            value={name}
                            placeholder={realName}
                            onChange={setName}
                        />
                        <Forms.FormText style={{ opacity: 0.6, fontSize: "0.75em", marginTop: 4 }}>
                            Vide = nom réel. Visible que par toi.
                        </Forms.FormText>
                    </div>
                    <div>
                        <Forms.FormTitle tag="h5">Date de création du compte</Forms.FormTitle>
                        <input
                            type="date"
                            value={date}
                            onChange={e => setDate(e.currentTarget.value)}
                            style={{
                                width: "100%", padding: "8px 10px", borderRadius: 6,
                                border: "1px solid var(--background-modifier-accent)",
                                background: "var(--input-background)", color: "var(--text-normal)",
                                colorScheme: "dark", boxSizing: "border-box"
                            }}
                        />
                        <Forms.FormText style={{ opacity: 0.6, fontSize: "0.75em", marginTop: 4 }}>
                            Vide = date réelle.
                        </Forms.FormText>
                    </div>
                </div>
            </ModalContent>
            <ModalFooter>
                <Button color={Button.Colors.BRAND} onClick={save}>Sauver</Button>
                <Button color={Button.Colors.RED} look={Button.Looks.LINK} onClick={clear}>Reset</Button>
            </ModalFooter>
        </ModalRoot>
    );
}

export function openSetProfileModal(userId: string) {
    openModal(props => <SetProfileModal rootProps={props} userId={userId} />);
}
