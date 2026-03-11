const { getTarget, getCleanNumber, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { getUserFresh } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'perfil',
    aliases: ['profile', 'stats', 'me'],
    description: 'Muestra tu perfil o el de otro usuario con tus estadísticas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victimJid = getTarget(m);
        const victimClean = victimJid; // Usar ID completo (JID o LID)

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const user = getUserFresh(victimClean);
        if (!user) {
            return professionalResponse(sock, m, '❌ Usuario no encontrado en la base de datos.', [victimJid], { quoted: m });
        }

        const displayName = getDisplayNumber(victimJid, participants);
        const formattedNum = formatPhoneNumber(victimJid);

        // Calcular totales y niveles
        const totalMoney = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
        const totalAssets = totalMoney + (user.economy?.gems || 0);
        const level = Math.floor(Math.sqrt((user.countMsg || 0) / 100)) + 1;
        const warnStatus = `${user.warn || 0}/3 ⚠️`;
        const banStatus = user.ban ? '🚫 BANEADO' : '✅ Activo';

        // Formatear números con separadores
        const formatNum = (n) => n?.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') || '0';

        let res = `━━━━━━━━━━━━━━━━━━━━━\n`;
        res += `👤 *${displayName}*\n`;
        if (displayName !== formattedNum) {
            res += `📱 *${formattedNum}*\n`;
        }
        res += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

        // SECCIÓN: Nivel y Estado
        res += `🎮 *NIVEL Y ESTADO*\n`;
        res += `⭐ Nivel: ${level}\n`;
        res += `📊 Experiencia: ${formatNum(user.countMsg || 0)} mensajes\n`;
        res += `${banStatus}\n`;
        res += `${warnStatus}\n\n`;

        // SECCIÓN: Economía
        res += `💰 *ECONOMÍA*\n`;
        res += `💵 Billetera: ${formatNum(user.economy?.wallet || 0)}\n`;
        res += `🏦 Banco: ${formatNum(user.economy?.bank || 0)}\n`;
        res += `💎 Gemas: ${formatNum(user.economy?.gems || 0)}\n`;
        res += `📈 *Total: ${formatNum(totalAssets)}*\n\n`;

        // SECCIÓN: Estadísticas
        res += `📈 *ESTADÍSTICAS*\n`;
        res += `📩 Mensajes: ${formatNum(user.countMsg || 0)}\n`;
        res += `⏱️ Último mensaje: ${user.lastMsg ? (() => {
            const date = new Date(user.lastMsg);
            const now = new Date();
            const diff = now - date;
            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            
            if (days > 0) return `Hace ${days}d`;
            if (hours > 0) return `Hace ${hours}h`;
            if (mins > 0) return `Hace ${mins}m`;
            return 'Ahora';
        })() : 'Nunca'}\n`;
        res += `━━━━━━━━━━━━━━━━━━━━━\n`;

        const text = style.createCard('📋 Perfil de Usuario', res);
        await professionalResponse(sock, m, text, [victimJid], { quoted: m });
    }
};
