import { createContainer, createSection, Separator } from "@magicyan/discord";
import { ButtonBuilder, ButtonStyle, InteractionReplyOptions } from "discord.js";
import { getSystemMetrics, fetchStats, fetchList } from "./database.js";

export function buildDashboard(view: string): InteractionReplyOptions {
    const metrics = getSystemMetrics();
    const stats = fetchStats();

    // Color de acento basado en el estado (Verde / Rojo)
    const accentColor = metrics.status.includes('Online') ? "#2ecc71" : "#e74c3c";

    // --- CABECERA LIMPIA (SIN IMÁGENES) ---
    const header = createSection({
        content: [
            `## 📱 PANEL DE MONITOREO`,
            `> **Núcleo WhatsApp v1.0**`,
            `✨ **Estado:** \`${metrics.status.replace('🟢 ', '').replace('🔴 ', '')}\``
        ].join('\n')
    });

    // --- CONTENEDOR DE RENDIMIENTO ---
    const performance = createSection({
        content: [
            `### ⚙️ RENDIMIENTO`,
            `\`\`\`ansi`,
            `\x1b[1;30mCPU:\x1b[0m ${metrics.cpu.toString().padStart(6, ' ')} %`,
            `\x1b[1;30mRAM:\x1b[0m ${metrics.mem.toString().padStart(6, ' ')} MB`,
            `\`\`\``
        ].join('\n')
    });

    // --- CONTENIDO CENTRAL ---
    let mainBody;
    if (view === 'stats') {
        mainBody = createSection({
            content: [
                `### 📈 ESTADÍSTICAS GENERALES`,
                `**👥 Usuarios:** \`${stats?.users || 0}\` | **🏘️ Grupos:** \`${stats?.groups || 0}\``,
                `**🚫 Bans:** \`${stats?.bans || 0}\` | **🔇 Muting:** \`${stats?.mutedCount || 0}\``,
                `**⚠️ Warns Totales:** \`${stats?.warns || 0}\``,
                ``,
                `### 💰 ECONOMÍA GLOBAL`,
                `**💵 Cartera:** \`${stats?.totalWallet?.toLocaleString('es-ES') || 0} €\``,
                `**🏦 Banco:** \`${stats?.totalBank?.toLocaleString('es-ES') || 0} €\``,
                ``,
                `### 📁 MULTIMEDIA`,
                `**💾 Archivos en Caché:** \`${stats?.cacheCount || 0}\``
            ].join('\n')
        });
    } else {
        const list = fetchList(view);
        let listStr = list.length === 0 
            ? "*No se encontraron registros*" 
            : list.slice(0, 10).map((u: any, i: number) => {
                const name = u.name ? u.name.substring(0, 20) : 'Anónimo';
                const id = u.id || u.jid;
                const extra = u.warn ? ` [${u.warn}⚠️]` : '';
                return `**${i+1}.** \`${id}\` • **${name}**${extra}`;
            }).join('\n');

        mainBody = createSection({
            content: [
                `### 🔍 VISTA: ${view.toUpperCase()}`,
                listStr
            ].join('\n')
        });
    }

    // --- MENÚ DE NAVEGACIÓN ---
    const navigation = [
        new ButtonBuilder({
            customId: "dash/stats",
            label: "Inicio",
            emoji: "🏠",
            style: view === "stats" ? ButtonStyle.Primary : ButtonStyle.Secondary
        }),
        new ButtonBuilder({
            customId: "dash/groups",
            label: "Grupos",
            emoji: "📁",
            style: view === "groups" ? ButtonStyle.Primary : ButtonStyle.Secondary
        }),
        new ButtonBuilder({
            customId: "dash/warns",
            label: "Warns",
            emoji: "⚠️",
            style: view === "warns" ? ButtonStyle.Primary : ButtonStyle.Secondary
        }),
        new ButtonBuilder({
            customId: "dash/bans",
            label: "Bans",
            emoji: "🚫",
            style: view === "bans" ? ButtonStyle.Primary : ButtonStyle.Secondary
        })
    ];

    // --- CRONÓMETRO DE ACTUALIZACIÓN ---
    const footer = createSection({
        content: `⏱️ Sincronizado: <t:${Math.floor(Date.now() / 1000)}:R>`
    });

    // --- CONSTRUCCIÓN DEL CONTENEDOR ---
    const container = createContainer({
        accentColor,
        components: [
            header,
            Separator.Default,
            performance,
            Separator.Hidden,
            mainBody,
            Separator.Default,
            ...navigation,
            Separator.Large,
            footer
        ]
    });

    return {
        content: " ", // Espacio vacío para evitar errores
        embeds: [],  // Eliminamos cualquier rastro de embeds antiguos
        flags: ["IsComponentsV2"], // Activamos el modo aplicación moderna
        components: [container]
    } as InteractionReplyOptions;
}
