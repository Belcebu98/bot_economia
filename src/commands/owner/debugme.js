const { isAdmin, isOwner, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'debugme',
    description: 'Muestra información técnica de tu usuario para depuración de permisos',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const num = getCleanNumber(sender);

        // Obtenemos metadatos frescos para estar seguros
        let metadata = null;
        let isGroupAdmin = false;
        if (chat.endsWith('@g.us')) {
            try {
                metadata = await getCachedMetadata(sock, chat);
                const p = metadata?.participants.find(p => getCleanNumber(p.id) === num);
                isGroupAdmin = p && (p.admin === 'admin' || p.admin === 'superadmin');
            } catch (e) {
                console.error('DebugMe error:', e);
            }
        }

        const ownerStatus = isOwner(sender, config.owners);
        const finalAdminStatus = isAdmin(metadata?.participants || [], sender);

        let res = `🔍 *DEBUG DE USUARIO*\n\n`;
        res += `👤 *JID:* ${getDisplayNumber(sender, metadata?.participants || [])}\n`;
        res += `🔢 *Número Limpio:* ${num}\n`;
        res += `👑 *Es Owner:* ${ownerStatus ? 'SÍ ✅' : 'NO ❌'}\n`;
        res += `🛡️ *Es Admin Grupo:* ${isGroupAdmin ? 'SÍ ✅' : 'NO ❌'}\n`;
        res += `✨ *Permiso Final (isAdmin):* ${finalAdminStatus ? 'AUTORIZADO ✅' : 'DENEGADO ❌'}\n\n`;

        if (ownerStatus) {
            res += `💡 *Nota:* Eres reconocido como Owner, deberías tener acceso a todo.`;
        } else if (!isGroupAdmin) {
            res += `⚠️ *Aviso:* No eres admin en este grupo ni eres Owner. Por eso no te funcionan los comandos de admin.`;
        }

        await professionalResponse(sock, chat, res, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
