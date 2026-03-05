const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const util = require('util');

module.exports = {
    name: 'eval',
    aliases: ['=>', '>', 'exec', 'query'],
    description: 'Ejecuta código JavaScript directamente (Solo Owner)',
    async execute(sock, m, args) {
        if (!m.isOwner) return;

        if (!args.length) {
            const examples = `
📝 *EVAL - Ejemplos de Uso:*

*Base de Datos:*
• .eval getUser('5491234567') - Ver perfil del usuario
• .eval g_db.users - Ver todos los usuarios en RAM
• .eval Object.keys(g_db.users) - Lista de IDs de usuarios
• .eval Object.values(g_db.users).filter(u=>u.countMsg>100) - Usuarios activos

*Grupo:*
• .eval getCachedMetadata(sock, m.key.remoteJid) - Metadata del grupo
• .eval getCachedMetadata(sock, m.key.remoteJid).then(m=>m.participants.length) - Contar miembros

*Información:*
• .eval jid - JID de la víctima/respuesta
• .eval m_sender - Sender del mensaje
• .eval global.db.jidMap - Mapeo LID->PN

*Operaciones:*
• .eval getUser('5491234567').economy - Solo economía del user
• .eval getUser('5491234567').countMsg - Mensajes del user
`;
            return professionalResponse(sock, m.key.remoteJid, examples, [m.sender], { quoted: m });
        }

        const chat = m.key.remoteJid;
        const code = args.join(' ');
        let result;

        try {
            // --- 🧠 EVAL PRO (Como el del amigo) ---
            // Si el código no tiene 'return' y es una sola línea, se lo ponemos nosotros
            let evalCode = code;
            if (!evalCode.includes('return') && !evalCode.includes(';') && evalCode.split('\n').length === 1) {
                evalCode = `return ${evalCode}`;
            }

            // Ejecutar con acceso a todas las variables locales
            const { getUser, getGroupConfig, getGlobalConfig } = require('../../utils/db');
            const { getCachedMetadata, isAdmin, isOwner: checkOwner } = require('../../utils/group');

            const executeEval = async () => {
                return await eval(`(async () => { 
                    try {
                        const m_sender = m.sender;
                        const g_db = global.db;
                        const { resolveJid, getUser, getGroupConfig, getGlobalConfig } = require('../../utils/db');
                        const { getTarget } = require('../../utils/group');
                        const victim = getTarget(m);
                        const jid = victim ? resolveJid(victim) : null;
                        const lid = victim && victim.endsWith('@lid') ? victim : null;
                        ${evalCode} 
                    } catch (e) {
                        return '❌ Error: ' + e.message;
                    }
                })()`);
            };

            result = await executeEval();

            if (result === undefined) result = 'undefined';
            if (result === null) result = 'null';

            if (typeof result !== 'string') {
                result = util.inspect(result, { depth: 2, colors: false });
            }
        } catch (e) {
            result = e.message;
        }

        await sock.sendMessage(chat, { text: String(result) }, { quoted: m });
    }
};
