const { resolveJid, saveJidMap, updateUserStats, getGroupConfig, getGlobalConfig, getUser } = require('./utils/db');
const { isOwner, isAdmin, getCleanNumber, getCachedMetadataOnly, getCachedMetadata, professionalResponse, botAdmin } = require('./utils/group');
const logger = require('./utils/logger');
const checkSecurity = require('./events/messages');
const config = require('./config/index');
const { checkFlood } = require('./middlewares/rateLimiter');
const { parseMessageContent } = require('./middlewares/parser');

logger.info('Módulo MessageHandler cargado correctamente.');

const middlewares = {
    ignoreOld: (m) => {
        const ts = m.messageTimestamp;
        return (Math.floor(Date.now() / 1000) - ts > 90);
    },
    getSender: (sock, m, fromMe, chat, isGroup) => {
        return fromMe ? (sock.user.id.split(':')[0] + '@s.whatsapp.net') : (isGroup ? (m.key.participant || m.participant) : chat);
    }
};

// --- 🕒 COLA DE MENSAJES PARA EVITAR BLOQUEOS SQLite/SOCKET ---
const messageQueue = [];
let isProcessingQueue = false;

async function processMessageQueue() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    while (messageQueue.length > 0) {
        const { sock, m, type, commands } = messageQueue.shift();
        try {
            await processSingleMessage(sock, m, type, commands);
        } catch (err) {
            logger.error(`Mensaje Panic (Queue): ${err.message}`);
        }
    }

    isProcessingQueue = false;
}

async function handleMessages(sock, { messages, type }, commands) {
    if (type !== 'notify' || !messages || !Array.isArray(messages)) return;

    for (const m of messages) {
        if (!m.message) continue;

        // --- 🪄 PRE-PARSEO ÚNICO PARA TODO EL FLUJO ---
        const parsed = parseMessageContent(m);
        m.body = parsed.body;
        m.msgType = parsed.msgType;
        m.mentioned = parsed.mentionedJids;

        // Inyectar quote de forma robusta para comandos
        if (parsed.quotedParticipant) {
            m.quoted = { sender: parsed.quotedParticipant };
        } else {
            m.quoted = null;
        }

        // --- ⚡️ HELPER GLOBAL REEMPLAZO: m.reply ---
        m.reply = (text, options = {}) => professionalResponse(sock, m, text, options.mentions || [], options);

        // --- 🛡️ SEGURIDAD INSTANTÁNEA (Pre-Cola) ---
        if (!m.key.fromMe) {
            try {
                // checkSecurity ya no necesita parsear de nuevo si usamos m.body
                const isHandled = await checkSecurity(sock, m);
                if (isHandled) continue;
            } catch (err) {
                logger.error(`Error en Seguridad (Pre-Cola): ${err.message}`);
            }
        }

        messageQueue.push({ sock, m, type, commands });
    }

    processMessageQueue().catch(e => logger.error(`Error en Cola Mensajes: ${e.message}`));
}

async function processSingleMessage(sock, m, type, commands) {
    try {
        const chat = m.key.remoteJid;
        if (middlewares.ignoreOld(m)) return;

        const fromMe = m.key.fromMe;
        const isGroup = chat.endsWith('@g.us');
        const sender = middlewares.getSender(sock, m, fromMe, chat, isGroup);
        const lid = m.key.participant || m.participant || (fromMe ? sock.user.id : null);

        // --- 🔎 IDENTIDAD (Mapping LID -> PN Pasivo) ---
        const possiblePN = [m.key.participant, m.participant, sender].find(p => typeof p === 'string' && p.endsWith('@s.whatsapp.net'));
        const possibleLID = [m.key.participant, m.participant, lid].find(p => typeof p === 'string' && p.endsWith('@lid'));

        if (possiblePN && possibleLID) {
            saveJidMap(possibleLID, possiblePN);
        }

        let realSender = (possiblePN && sender.endsWith('@lid')) ? possiblePN : resolveJid(sender);
        const owner = isOwner(realSender);

        // --- 🧠 MEJORA: APREDIZAJE ACTIVO DE LIDs ---
        if (realSender.endsWith('@lid') && isGroup) {
            const meta = getCachedMetadataOnly(chat);
            if (meta?.participants) {
                const p = meta.participants.find(part => part.lid === realSender || part.id === realSender);
                if (p && p.id && p.id.endsWith('@s.whatsapp.net')) {
                    const pn = p.id;
                    logger.debug(`[LID Mapper] Mapeando ${realSender} -> ${pn} desde cache de grupo.`);
                    saveJidMap(realSender, pn);
                    realSender = pn;
                }
            }
        }

        let mSenderPN = realSender;
        if (mSenderPN && !mSenderPN.includes('@')) mSenderPN += '@s.whatsapp.net';
        if (!mSenderPN) mSenderPN = sender; // Fallback extremo

        m.sender = mSenderPN;
        m.isOwner = owner;

        // --- 🔎 METADATA INTELIGENTE (RAM FAST) ---
        let meta = getCachedMetadataOnly(chat);
        if (isGroup && !meta) {
            // si no había nada en caché, forzamos una petición (async)
            meta = await getCachedMetadata(sock, chat).catch(() => null);
        }

        if (isGroup && meta) {
            m.metadata = meta;

            // mapeo id/jid con filtro anti-ghost (idéntico a parser.js)
            m.participants = (meta.participants || []).map(p => {
                const id = p.id || p.jid || p.lid;
                let jid = resolveJid(id);
                return { id, jid };
            });

            m.admins = (meta.participants || [])
                .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
                .map(p => {
                    const id = p.id || p.jid || p.lid;
                    let jid = resolveJid(id);
                    return { id, jid };
                });

            m.isAdmin = isAdmin(meta.participants, realSender);

            // --- 💾 Guardar participantes en la BD para nombres y resoluciones futuras ---
            // ✂️ REMOVIDO: No contar a TODOS los participantes
            // Esto estaba inflando exponencialmente el contador de mensajes (N participantes = N conteos por mensaje)
            // Ejemplo: grupo de 50 personas → 50 personas x 1000 mensajes = 50.000 conteos falsos
            // 
            // SOLUCIÓN: Solo contar al que realmente envía el mensaje (ver línea 166 abajo)
            // Si necesitas actualizar nombres/perfiles de participantes, hazlo sin incrementar countMsg
        } else {
            m.metadata = null;
            m.participants = [];
            m.admins = [];
            m.isAdmin = owner;
        }

        // --- 📊 ESTADÍSTICAS ---
        const globalConf = getGlobalConfig();
        const allPrefixes = Array.from(new Set([...(config.prefix || []), ...(globalConf.prefixes || [])]));
        const prefix = allPrefixes.find(p => m.body.startsWith(p));

        // ✅ SOLO contar mensajes de USUARIOS (no del bot)
        if (!fromMe) {
            updateUserStats(realSender, !!prefix, m.pushName, lid);
        }

        // (Seguridad ahora se procesa en handleMessages antes de entrar a la cola)

        if (isGroup) {
            const groupConfig = getGroupConfig(chat);
            const lowerBody = (m.body || '').toLowerCase();
            const argsTemp = lowerBody.slice(prefix ? prefix.length : 0).trim().split(/ +/);
            const cmdName = argsTemp[0];

            // 1. Bot encendido/apagado - Solo permitir "bot on" si está apagado
            if (groupConfig && groupConfig.botEnabled === false && !owner) {
                const isTurningOn = cmdName === 'bot' && argsTemp[1] === 'on';
                if (!isTurningOn) return;
            }
            // 2. Solo Admins activo - Bloquear todo si no es admin/owner
            if (groupConfig?.onlyAdmins && !m.isAdmin && !owner && prefix) {
                return;
            }
        }

        if (await checkFlood(sock, realSender, chat, owner, prefix)) return;

        // --- 🚀 EJECUCIÓN ---
        if (prefix) {
            const args = m.body.slice(prefix.length).trim().split(/ +/);
            const name = args.shift().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const command = commands.get(name);

            if (command) {
                if (command.ownerOnly && !owner) return;

                // Permitir admins y owners en grupo; rechazar solo a usuarios normales
                if (command.adminOnly && isGroup && !m.isAdmin && !owner) {
                    return await professionalResponse(sock, m, '❌ *Acceso Denegado:*\nEste comando solo puede ser usado por administradores del grupo.', [realSender], { quoted: m });
                }

                if (command.botAdminRequired && isGroup && !owner) {
                    const hasBotAdmin = await botAdmin(sock, chat);
                    if (!hasBotAdmin) {
                        return await professionalResponse(sock, m, '❌ *Permiso faltante:*\nNecesito ser *administrador del grupo* para ejecutar este comando.', [realSender], { quoted: m });
                    }
                }

                const userStats = getUser(realSender);
                if (userStats.ban && !owner) return;

                logger.debug(`[EXEC] ${name} por ${getCleanNumber(realSender)}`);

                // --- ⚡️ EJECUCIÓN NO BLOQUEANTE ---
                // No usamos await aquí para que la cola de mensajes pueda seguir procesando otros comandos (como .bal)
                // mientras los comandos pesados (como descargas) corren en segundo plano.
                const execStart = Date.now();
                command.execute(sock, m, args).then(() => {
                    const elapsed = Date.now() - execStart;
                    logger.info(`[EXEC OK] ${name} por ${getCleanNumber(realSender)} en ${elapsed}ms`);
                }).catch((e) => {
                    logger.error(`[EXEC ERROR] Comando "${name}" falló: ${e.message}`);
                    logger.debug(e.stack);
                    professionalResponse(sock, m, `❌ *Error Interno:*\nOcurrió un error al ejecutar el comando \`${name}\`.\n\n*Error:* ${e.message}`, [realSender], { quoted: m });
                });
            } else {
                logger.debug(`[SKIP] Comando no encontrado: ${name}`);
            }
        }
    } catch (err) {
        logger.error(`MessageHandler Error: ${err.message}`);
    }
}

module.exports = { handleMessages };
