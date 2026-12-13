/*
 * Gambcord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { app, IpcMainInvokeEvent } from "electron";
import { writeFileSync } from "fs";
import { join } from "path";

function dataDir() {
    return process.env.DATA_DIR ?? join(app.getPath("userData"), "..", "Gambo");
}

/** Companion to dumpDiagnostics(); only called when the setting is on. */
export function writeDiagnostics(_: IpcMainInvokeEvent, text: string) {
    writeFileSync(join(dataDir(), "lys-diagnostics.txt"), text, "utf-8");
}

