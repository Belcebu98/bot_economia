import { createEvent } from "#base";
import { env } from "#env";
import { getSystemMetrics, fetchStats, fetchList } from "../../../functions/database";
import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, TextChannel } from "discord.js";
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

function buildEmbed(view: string) {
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
                list.forEach((u: any, i: number) => content += `**${i+1}.** \`${u.jid}\` - ${u.name || '*Sin nombre*'}\n`);
            } else if (view === 'warns') {
                list.forEach((u: any, i: number) => content += `**${i+1}.** \`${u.warn}x\` ⚠️ - ${u.name || '*Sin nombre*'} (\`${u.jid}\`)\n`);
            } else if (view === 'groups') {
                list.forEach((g: any, i: number) => content += `**${i+1}.** **${g.name || '*Sin nombre*'}**\n`);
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

    return { embeds: [embed], components: [row] };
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
                const payload = buildEmbed(state.view);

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
