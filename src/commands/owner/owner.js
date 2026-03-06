const { updateGlobalConfig, getGlobalConfig, resolveJid } = require('../../utils/db');
const { isSupremeOwner, isExtraOwner, getCleanNumber, getTarget, professionalResponse, getDisplayNumber, getSafeJid } = require('../../utils/group');

module.exports = {
    name: 'owner',
    aliases: ['dueño'],
    description: 'Gestión de Owners del Bot',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const supreme = isSupremeOwner(m.sender);
        const extra = isExtraOwner(m.sender);

        if (!args[0]) {
            return professionalResponse(sock, chat, `👑 *Gestión de Owners*\n\nUso:\n*!owner add @user*\n*!owner remove @user*\n*!owner reset*\n*!owner list*\n\n_Nota: Solo el Owner Supremo puede gestionar otros Owners._`, [m.sender], { quoted: m });
        }

        const action = args[0].toLowerCase();

        if (action === 'list') {
            const conf = getGlobalConfig();
            const extras = conf.extraOwners || [];
            const envOwners = (process.env.OWNER_NUMBER || "").split(',').filter(o => o.trim());

            let text = `👑 *Lista de Owners*\n\n`;
            if (envOwners.length > 0) {
                const supremeJid = getSafeJid(envOwners[0]);
                text += `⭐ *Supremo:* ${supremeJid ? getDisplayNumber(supremeJid) : "@Desconocido"}\n`;
            }

            if (envOwners.length > 1) {
                text += `📝 *Configuración (.env):*\n`;
                envOwners.slice(1).forEach(o => {
                    const jid = getSafeJid(o);
                    text += `- ${jid ? getDisplayNumber(jid) : "@usuario"}\n`;
                });
            }

            if (extras.length > 0) {
                text += `\n💾 *Extra Owners:*\n`;
                extras.forEach(o => {
                    const jid = getSafeJid(o);
                    text += `- ${jid ? getDisplayNumber(jid) : "@usuario"}\n`;
                });
            }

            const mentions = [...envOwners, ...extras]
                .map(o => getSafeJid(o))
                .filter(Boolean);

            return professionalResponse(sock, chat, text, mentions, { quoted: m });
        }

        // Para añadir o borrar, solo el Supremo tiene poder total
        if (!supreme) {
            return professionalResponse(sock, chat, `❌ Lo siento, solo el **Owner Supremo** puede añadir o quitar otros Owners.`, [m.sender], { quoted: m });
        }

        const targetJid = getTarget(m, args.slice(1));
        if (!targetJid) {
            return professionalResponse(sock, chat, `⚠️ Debes mencionar a alguien o citar un mensaje.`, [m.sender], { quoted: m });
        }

        const fullTargetJid = resolveJid(targetJid);
        const targetPN = getCleanNumber(fullTargetJid);
        const conf = getGlobalConfig();
        let extras = conf.extraOwners || [];

        if (action === 'add') {
            if (extras.includes(fullTargetJid) || extras.includes(targetPN)) {
                return professionalResponse(sock, chat, `⚠️ @${targetPN} ya es Owner extra.`, [m.sender, fullTargetJid], { quoted: m });
            }
            extras.push(fullTargetJid);
            await updateGlobalConfig('extraOwners', extras);
            return professionalResponse(sock, chat, `✅ @${targetPN} ha sido nombrado **Owner Extra** del bot.\n\n⚠️ Nota: No podrá quitar a otros Owners ni al Supremo.`, [m.sender, fullTargetJid], { quoted: m });
        }

        if (action === 'remove' || action === 'del') {
            if (isSupremeOwner(targetJid)) {
                return professionalResponse(sock, chat, `🚫 No puedes quitarle el poder al **Owner Supremo**.`, [m.sender], { quoted: m });
            }

            const initialLen = extras.length;
            extras = extras.filter(o => o !== fullTargetJid && o !== targetPN);

            if (extras.length === initialLen) {
                return professionalResponse(sock, chat, `⚠️ @${targetPN} no está en la lista de Owners extras.`, [m.sender], { quoted: m });
            }

            await updateGlobalConfig('extraOwners', extras);
            return professionalResponse(sock, chat, `🚮 @${targetPN} ya no es Owner Extra del bot.`, [m.sender, fullTargetJid], { quoted: m });
        }

        if (action === 'reset') {
            await updateGlobalConfig('extraOwners', []);
            return professionalResponse(sock, chat, `✅ Se ha vaciado la lista de **Extra Owners** correctamente.`, [m.sender], { quoted: m });
        }

        return professionalResponse(sock, chat, `⚠️ Acción no reconocida. Usa add, remove, reset o list.`, [m.sender], { quoted: m });
    }
};
