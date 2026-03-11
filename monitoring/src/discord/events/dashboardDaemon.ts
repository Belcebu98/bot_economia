import { createEvent } from "#base";
import { env } from "#env";
import { buildDashboard } from "#functions";
import { TextChannel } from "discord.js";
import fs from "fs";
import path from "path";

// Archivo de estado para guardar IDs
const stateFile = path.join(process.cwd(), "state.json");

function getState() {
    try {
        if (fs.existsSync(stateFile)) {
            return JSON.parse(fs.readFileSync(stateFile, "utf-8"));
        }
    } catch {}
    return { messageId: null, view: "stats" };
}

function saveState(state: any) {
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

createEvent({
    name: "ready",
    once: true,
    async run(client) {
        if (!env.DASHBOARD_CHANNEL_ID) return;

        console.log(`📡 Daemon inicializado en Discord (${client.user?.tag})`);
        
        setInterval(async () => {
            try {
                const channel = await client.channels.fetch(env.DASHBOARD_CHANNEL_ID as string) as TextChannel;
                if (!channel || !channel.isTextBased()) return;
                
                const state = getState();
                const payload = buildDashboard(state.view);

                if (state.messageId) {
                    try {
                        const message = await channel.messages.fetch(state.messageId);
                        await message.edit(payload);
                        return; // Successfully edited
                    } catch (e) {
                        console.log("⚠️ Mensaje base eliminado o inaccesible. Creando nuevo...");
                        state.messageId = null;
                    }
                }

                // Create a new message if it doesn't exist
                const newMsg = await channel.send(payload);
                state.messageId = newMsg.id;
                saveState(state);

            } catch (err) {
                console.error("Error actualizando dashboard daemon:", err);
            }
        }, 15000);
    }
});
