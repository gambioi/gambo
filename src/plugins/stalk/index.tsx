/*
 * Gambo, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { addChatBarButton, ChatBarButton, ChatBarButtonFactory, removeChatBarButton } from "@api/ChatButtons";
import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

import { openStalkModal } from "./StalkModal";

const EyeIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 5c-5 0-9 4.5-10 7 1 2.5 5 7 10 7s9-4.5 10-7c-1-2.5-5-7-10-7Zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm0-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
    </svg>
);

const ChatBarIcon: ChatBarButtonFactory = ({ isMainChat }) => {
    if (!isMainChat) return null;
    return (
        <ChatBarButton tooltip="Stalk — locate someone in voice" onClick={() => openStalkModal()}>
            <EyeIcon />
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "Stalk",
    description: "Type a username to find which voice channel they're in, across your mutual servers. Live list of everyone currently in voice.",
    authors: [Devs.o0],
    tags: ["Voice", "Utility"],
    dependencies: ["ChatInputButtonAPI"],

    start() {
        addChatBarButton("Stalk", ChatBarIcon, EyeIcon);
    },

    stop() {
        removeChatBarButton("Stalk");
    }
});
