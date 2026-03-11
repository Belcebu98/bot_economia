import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionReplyOptions, MessageCreateOptions, MessageEditOptions } from "discord.js";
import { getSystemMetrics, fetchStats, fetchList } from "./database.js";

export function buildDashboard(view: string): InteractionReplyOptions & MessageCreateOptions & MessageEditOptions {
    const metrics = getSystemMetrics();
    
    // Configuración base estética del Embed
    const embed = new EmbedBuilder()
      .setAuthor({ 
          name: view === 'stats' ? 'Panel Principal de Control' : `Vista de Detalles: ${view.toUpperCase()}`, 
          iconURL: 'https://cdn-icons-png.flaticon.com/512/3670/3670151.png' 
      })
      .setColor(metrics.color)
      .setTimestamp()
      .setFooter({ text: 'Monitoreo en Tiempo Real', iconURL: 'https://cdn-icons-png.flaticon.com/512/833/833472.png' })
      .setThumbnail('https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/WhatsApp.svg/1024px-WhatsApp.svg.png');

    if (view === 'stats') {
        const stats = fetchStats();
        if (!stats) {
            embed.setDescription('❌ **Error Crítico de SQLite**\nNo se pudo leer la base de datos `database.db`. Verifica los permisos.');
        } else {
            embed.setDescription('💻 **Estado Global del Bot**\nEl bot está en línea interactuando con WhatsApp.');
            
            embed.addFields(
                { 
                    name: '⚙️ Rendimiento', 
                    value: `\`\`\`💂‍♂️ Estado : ${metrics.status.replace('🟢 ', '').replace('🔴 ', '')}\n🧠 Uso CPU: ${(metrics.cpu).toString().padStart(6, ' ')} %\n💾 Uso RAM: ${(metrics.mem).toString().padStart(6, ' ')} MB\`\`\``, 
                    inline: false 
                },
                { 
                    name: '👥 Usuarios', 
                    value: `> **Registrados**: \`${stats.users}\`\n> **Grupos**: \`${stats.groups}\``, 
                    inline: true 
                },
                { 
                    name: '🛡️ Moderación', 
                    value: `> **Baneos**: \`${stats.bans}\`\n> **Silenciados**: \`${stats.mutedCount}\`\n> **Advertencias**: \`${stats.warns}\` en \`${stats.warnsUsers}\` users`, 
                    inline: true 
                }
            );
        }
    } else {
        const list = fetchList(view);
        if (list.length === 0) {
            embed.setDescription(`✅ **Excelente**\nNo hay usuarios en la categoría **${view.toUpperCase()}** registrados por el momento.`);
            embed.setColor(0x00FF00); // Verde de "Todo bien"
        } else {
            let content = '';
            list.forEach((u: any, i: number) => {
                const jid = u.id || u.jid;
                const name = u.name ? u.name.substring(0, 20) : 'Sin nombre / Anónimo';
                const number = String(i + 1).padStart(2, '0');
                
                if (view === 'bans') {
                    content += `**${number}.** 🚫 **${name}**\n└ \`${jid}\`\n\n`;
                } else if (view === 'warns') {
                    content += `**${number}.** ⚠️ \`${u.warn} warns\` • **${name}**\n└ \`${jid}\`\n\n`;
                } else if (view === 'groups') {
                    content += `**${number}.** 📁 **${name}**\n└ \`${jid}\`\n\n`;
                }
            });
            embed.setDescription(`Top últimos registros actualizados:\n\n${content}`);
        }
    }

    // Botones rediseñados usando colores semánticos de Discord
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId('dash/stats')
          .setLabel('📊 Stats')
          .setStyle(view === 'stats' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/groups')
          .setLabel('📁 Grupos')
          .setStyle(view === 'groups' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/warns')
          .setLabel('⚠️ Warns')
          .setStyle(view === 'warns' ? ButtonStyle.Danger : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/bans')
          .setLabel('🚫 Baneados')
          .setStyle(view === 'bans' ? ButtonStyle.Danger : ButtonStyle.Secondary)
    );

    return {
        embeds: [embed],
        components: [row]
    };
}
