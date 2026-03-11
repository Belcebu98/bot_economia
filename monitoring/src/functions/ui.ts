import { createContainer, createSection, Separator } from "@magicyan/discord";
import { ButtonBuilder, ButtonStyle, InteractionReplyOptions } from "discord.js";
import { getSystemMetrics, fetchStats, fetchList } from "./database.js";

export function buildDashboard(view: string): InteractionReplyOptions {
    const metrics = getSystemMetrics();
    const stats = fetchStats();

    // Color de acento neón
    const accentColor = metrics.status.includes('Online') ? "#00ff88" : "#ff4444";

    // --- SECCIÓN DE CABECERA (APPS V2) ---
    const header = createSection({
        content: [
            `# 🤖 SISTEMA BOT WHATSAPP`,
            `> **Panel de Operaciones en Tiempo Real**`,
            `📅 Actividad: <t:${Math.floor(Date.now() / 1000)}:R>`
        ].join('\n'),
        thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/WhatsApp.svg/1024px-WhatsApp.svg.png"
    });

    // --- SECCIÓN DE MÉTRICAS (APPS V2) ---
    const metricsSection = createSection({
        content: [
            `### ⚡ ESTADO DEL NÚCLEO`,
            `\`\`\`ansi`,
            `\x1b[1;36mCPU Usage:\x1b[0m ${metrics.cpu.toString().padStart(5, ' ')} %`,
            `\x1b[1;35mRAM Usage:\x1b[0m ${metrics.mem.toString().padStart(5, ' ')} MB`,
            `\x1b[1;32mStatus:\x1b[0m    ${metrics.status.replace('🟢 ', '')}`,
            `\`\`\``
        ].join('\n')
    });

    // --- SECCIÓN DE CONTENIDO DINÁMICO (APPS V2) ---
    let mainContent;
    if (view === 'stats') {
        mainContent = createSection({
            content: [
                `### 📊 RESUMEN DE ACTIVIDAD`,
                `👤 **Usuarios:** \`${stats?.users || 0}\``,
                `🏘️ **Grupos:** \`${stats?.groups || 0}\``,
                `🛡️ **Moderación:** \`${(stats?.bans || 0) + (stats?.mutedCount || 0)}\` sanciones activas`
            ].join('\n')
        });
    } else {
        const list = fetchList(view);
        let listStr = list.length === 0 
            ? "*Sin datos en esta categoría*" 
            : list.slice(0, 10).map((u: any, i: number) => {
                const name = u.name ? u.name.substring(0, 20) : 'Anónimo';
                const jid = u.id || u.jid;
                return `**${i+1}.** \`${jid}\` \n└ ${name}`;
            }).join('\n');

        mainContent = createSection({
            content: [
                `### 🔍 VISTA: ${view.toUpperCase()}`,
                listStr
            ].join('\n')
        });
    }

    // --- BOTONES (APPS V2) ---
    const actions = [
        new ButtonBuilder({
            customId: "dash/stats",
            label: "General",
            emoji: "📊",
            style: view === "stats" ? ButtonStyle.Primary : ButtonStyle.Secondary
        }),
        new ButtonBuilder({
            customId: "dash/groups",
            label: "Grupos",
            emoji: "🏘️",
            style: view === "groups" ? ButtonStyle.Primary : ButtonStyle.Secondary
        }),
        new ButtonBuilder({
            customId: "dash/warns",
            label: "Advertencias",
            emoji: "⚠️",
            style: view === "warns" ? ButtonStyle.Primary : ButtonStyle.Secondary
        }),
        new ButtonBuilder({
            customId: "dash/bans",
            label: "Sanciones",
            emoji: "🔨",
            style: view === "bans" ? ButtonStyle.Primary : ButtonStyle.Secondary
        })
    ];

    // --- EL CONTENEDOR V2 NO LLEVA EMBEDS ---
    const container = createContainer({
        accentColor,
        components: [
            header,
            Separator.Default,
            metricsSection,
            Separator.Hidden,
            mainContent,
            Separator.Default,
            ...actions
        ]
    });

    return {
        content: "", // Aseguramos que el contenido del mensaje esté vacío
        embeds: [],  // ELIMINAMOS TODOS LOS EMBEDS EXPLICITAMENTE
        flags: ["IsComponentsV2"],
        components: [container]
    } as InteractionReplyOptions;
}
