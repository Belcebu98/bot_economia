import { createCommand, createResponder } from "#base";
import { ResponderType } from "@constatic/base";
import { ApplicationCommandType, ButtonBuilder, ButtonStyle, EmbedBuilder, InteractionReplyOptions, ActionRowBuilder } from "discord.js";
import { getSystemMetrics, fetchStats, fetchList } from "../../../functions/database";
import fs from "fs";
import path from "path";

createCommand({
    name: "dashboard",
    description: "Muestra el panel de control interactivo del bot WhatsApp 📊",
    type: ApplicationCommandType.ChatInput,
    async run(interaction) {
        await interaction.reply(dashboardMenu("stats"));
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
            dashboardMenu(view)
        );
    },
});

function dashboardMenu(view: string): InteractionReplyOptions {
    const metrics = getSystemMetrics();
    const embed = new EmbedBuilder()
      .setTitle('🚀 BOT WA · Dashboard de Control')
      .setColor(metrics.color)
      .setTimestamp()
      .setFooter({ text: 'Actualizado en tiempo real' });

    if (view === 'stats') {
        const stats = fetchStats();
        if (!stats) {
            embed.setDescription('❌ Error cargando base de datos SQLite.');
        } else {
            embed.addFields(
                { name: '📡 Estado', value: `\`${metrics.status}\`\n**CPU:** ${metrics.cpu}%\n**RAM:** ${metrics.mem} MB`, inline: true },
                { name: '📈 Actividad', value: `**👥 Usuarios:** ${stats.users}\n**📁 Grupos:** ${stats.groups}`, inline: true },
                { name: '🛡️ Moderación', value: `**🚫 Baneados:** ${stats.bans}\n**⚠️ Warns Totales:** ${stats.warns} (${stats.warnsUsers} pers.)\n**🔇 Muteados:** ${stats.mutedCount}`, inline: false }
            );
        }
    } else {
        const list = fetchList(view);
        embed.setTitle(`🚀 BOT WA · ${view.toUpperCase()}`);
        if (list.length === 0) {
            embed.setDescription(`✅ Elementos vacíos o no hay nada que mostrar en **${view.toUpperCase()}**.`);
        } else {
            let content = '';
            if (view === 'bans') {
                list.forEach((u, i) => content += `**${i+1}.** \`${u.jid}\` - ${u.name || '*Sin nombre*'}\n`);
            } else if (view === 'warns') {
                list.forEach((u, i) => content += `**${i+1}.** \`${u.warn}x\` ⚠️ - ${u.name || '*Sin nombre*'} (\`${u.jid}\`)\n`);
            } else if (view === 'groups') {
                list.forEach((g, i) => content += `**${i+1}.** **${g.name || '*Sin nombre*'}**\n`);
            }
            embed.setDescription(`**Top Resultados:**\n\n${content}`);
        }
    }

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId('dash/stats')
          .setLabel('📊 Estadísticas')
          .setStyle(view === 'stats' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/bans')
          .setLabel('🚫 Baneados')
          .setStyle(view === 'bans' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/warns')
          .setLabel('⚠️ Warns')
          .setStyle(view === 'warns' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/groups')
          .setLabel('📁 Grupos')
          .setStyle(view === 'groups' ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );

    return {
        embeds: [embed],
        components: [row]
    };
}
