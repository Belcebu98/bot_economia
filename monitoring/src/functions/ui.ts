import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionReplyOptions, MessageCreateOptions, MessageEditOptions } from "discord.js";
import { getSystemMetrics, fetchStats, fetchList } from "./database.js";

export function buildDashboard(view: string): InteractionReplyOptions & MessageCreateOptions & MessageEditOptions {
    const metrics = getSystemMetrics();
    
    // Configuración base estética ALTO NIVEL
    const embed = new EmbedBuilder()
      .setAuthor({ 
          name: view === 'stats' ? '⚡ PANEL DE MONITOREO PRINCIPAL' : `🔍 DETALLES: ${view.toUpperCase()}`, 
          iconURL: 'https://cdn-icons-png.flaticon.com/512/3670/3670151.png' 
      })
      .setColor(metrics.color)
      .setImage("https://i.imgur.com/KqS2bI9.png") // Barra divisoria estética de neón
      .setTimestamp()
      .setFooter({ text: 'Bot WhatsApp • Auto-sincronizado a SQLite', iconURL: 'https://cdn-icons-png.flaticon.com/512/833/833472.png' })
      .setThumbnail('https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/WhatsApp.svg/1024px-WhatsApp.svg.png');

    if (view === 'stats') {
        const stats = fetchStats();
        if (!stats) {
            embed.setDescription('❌ **Error Crítico de SQLite**\nNo se pudo leer la base de datos `database.db`. Verifica los permisos.');
        } else {
            embed.setDescription(
                'Bienvenido al centro de operaciones. Todo el flujo de datos de los chats y servidores se procesa aquí de forma continua.\n\n' +
                '```ansi\n' +
                `\x1b[1;36m[ RENDIMIENTO DEL SERVIDOR VPS ]\x1b[0m\n` +
                `\x1b[0;33mEstado Core:\x1b[0m ${metrics.status === '🟢 Online' ? '\x1b[1;32mÓPTIMO\x1b[0m' : '\x1b[1;31mCAÍDO\x1b[0m'}\n` +
                `\x1b[0;33mProcess CPU:\x1b[0m ${metrics.cpu.toString().padStart(5, ' ')} %\n` +
                `\x1b[0;33mMemory RAM:\x1b[0m  ${metrics.mem.toString().padStart(5, ' ')} MB\n` +
                '```'
            );
            
            embed.addFields(
                { 
                    name: '👥 Entorno Social', 
                    value: `> 👤 **Registrados**: \`${stats.users.toLocaleString()}\` usuarios\n> 🏘️ **Comunidades**: \`${stats.groups.toLocaleString()}\` grupos`, 
                    inline: true 
                },
                { 
                    name: '🛡️ Moderación Activa', 
                    value: `> 🔨 **Baneos**: \`${stats.bans}\`\n> 🔇 **Muteds**: \`${stats.mutedCount}\`\n> ⚠️ **Warns**: \`${stats.warns}\` (en \`${stats.warnsUsers}\` perf.)`, 
                    inline: true 
                }
            );
        }
    } else {
        const list = fetchList(view);
        if (list.length === 0) {
            embed.setDescription(`✅ **Registro Limpio**\nNo se encontraron datos importantes para la categoría **${view.toUpperCase()}**.`);
            embed.setColor(0x00FF00); // Verde de "Todo bien"
        } else {
            let content = '';
            list.forEach((u: any, i: number) => {
                const jid = u.id || u.jid;
                const name = u.name ? u.name.substring(0, 25) : 'Anónimo / Desconocido';
                const number = String(i + 1).padStart(2, '0');
                
                if (view === 'bans') {
                    content += `\`[${number}]\` ⛔ **${name}**\n↳ 🆔 \`${jid}\`\n\n`;
                } else if (view === 'warns') {
                    content += `\`[${number}]\` ⚠️ \`${String(u.warn).padStart(2,'0')} warns\` 👤 **${name}**\n↳ 🆔 \`${jid}\`\n\n`;
                } else if (view === 'groups') {
                    content += `\`[${number}]\` 👥 **${name}**\n↳ 🆔 \`${jid}\`\n\n`;
                }
            });
            embed.setDescription(`**Últimos registros consolidados desde la BD:**\n\n${content}`);
        }
    }

    // Botones rediseñados usando colores semánticos de Discord y Emojis Premium adaptables
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId('dash/stats')
          .setLabel('Dashboard')
          .setEmoji('🚀')
          .setStyle(view === 'stats' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/groups')
          .setLabel('Grupos')
          .setEmoji('🛖')
          .setStyle(view === 'groups' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/warns')
          .setLabel('Infracciones')
          .setEmoji('⚠️')
          .setStyle(view === 'warns' ? ButtonStyle.Danger : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('dash/bans')
          .setLabel('Suspendidos')
          .setEmoji('🔨')
          .setStyle(view === 'bans' ? ButtonStyle.Danger : ButtonStyle.Secondary)
    );

    return {
        embeds: [embed],
        components: [row]
    };
}
