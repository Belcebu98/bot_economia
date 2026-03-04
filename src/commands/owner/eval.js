const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const util = require('util');

module.exports = {
    name: 'eval',
    aliases: ['=>', '>', 'exec'],
    description: 'Ejecuta código JavaScript directamente (Solo Owner)',
    async execute(sock, m, args) {
        if (!m.isOwner) return;

        if (!args.length) return;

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
            const db = require('../../utils/db');
            const { getCachedMetadata, isAdmin, isOwner: checkOwner } = require('../../utils/group');

            const executeEval = async () => {
                return await eval(`(async () => { 
                    try {
                        const m_sender = m.sender;
                        const g_db = global.db;
                        const { resolveJid } = require('../../utils/db');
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
                result = util.inspect(result, { depth: 1 });
            }
        } catch (e) {
            result = e.message;
        }

        await sock.sendMessage(chat, { text: String(result) }, { quoted: m });
    }
};
