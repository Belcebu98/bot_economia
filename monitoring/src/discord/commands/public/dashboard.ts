import { createCommand, createResponder } from "#base";
import { ResponderType } from "@constatic/base";
import { ApplicationCommandType } from "discord.js";
import { buildDashboard } from "#functions";
import fs from "fs";
import path from "path";

createCommand({
    name: "dashboard",
    description: "Muestra el panel de control interactivo del bot WhatsApp 📊",
    type: ApplicationCommandType.ChatInput,
    async run(interaction) {
        await interaction.reply(buildDashboard("stats"));
    }
});

createResponder({
    customId: "dash/:view",
    types: [ResponderType.Button], cache: "cached",
    parse: params => ({
        view: params.view
    }),
    async run(interaction, { view }) {
        try {
            const stateFile = path.join(process.cwd(), "state.json");
            const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf-8")) : { messageId: null };
            state.view = view;
            if (interaction.message?.id) state.messageId = interaction.message.id;
            fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
        } catch (err) {
            console.error(err);
        }

        await interaction.update(
            buildDashboard(view)
        );
    },
});
