import { createContainer, createSection, Separator, createTextDisplay } from "@magicyan/discord";
import { ButtonBuilder, ButtonStyle, InteractionReplyOptions } from "discord.js";
import { getSystemMetrics, fetchStats, fetchList } from "./database.js";

export function buildDashboard(view: string): InteractionReplyOptions {
    const metrics = getSystemMetrics();
    const stats = fetchStats();

    // Determinar color de acento basado en el estado
    const accentColor = metrics.status.includes('Online') ? "#00ff88" : "#ff4444";

    // --- SECCIÓN DE CABECERA ---
    const header = createSection({
        content: [
            `# 🤖 SISTEMA BOT WHATSAPP`,
            `> **Panel de Control de Próxima Generación**`,
            `📅 Actualizado: <t:${Math.floor(Date.now() / 1000)}:R>`
        ].join('\n'),
        thumbnail: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/WhatsApp.svg/1024px-WhatsApp.svg.png"
    });

    // --- SECCIÓN DE MÉTRICAS (CONTAINER DINÁMICO) ---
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

    // --- SECCIÓN DE CONTENIDO SEGÚN VISTA ---
    let mainContent;
    if (view === 'stats') {
        mainContent = createSection({
            content: [
                `### 📊 ESTADÍSTICAS GLOBALES`,
                `👤 **Usuarios:** \`${stats?.users || 0}\``,
                `🏘️ **Grupos:** \`${stats?.groups || 0}\``,
                `🚫 **Baneos:** \`${stats?.bans || 0}\``,
                `⚠️ **Warns:** \`${stats?.warns || 0}\``
            ].join('\n')
        });
    } else {
        const list = fetchList(view);
        let listStr = list.length === 0 
            ? "*No hay datos disponibles en esta categoría*" 
            : list.slice(0, 10).map((u: any, i: number) => {
                const name = u.name ? u.name.substring(0, 20) : 'Desconocido';
                const jid = u.id || u.jid;
                return `**${i+1}.** \`${jid}\` \n└ ${name}`;
            }).join('\n');

        mainContent = createSection({
            content: [
                `### 🔍 DETALLES: ${view.toUpperCase()}`,
                listStr
            ].join('\n')
        });
    }

    // --- ACCIONES (BOTONES) ---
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

    // --- CONSTRUCCIÓN DEL CONTENEDOR V2 ---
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
        flags: ["IsComponentsV2"],
        components: [container]
    } as InteractionReplyOptions;
}
