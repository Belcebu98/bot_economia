const { resolveJid, saveJidMap, updateUserStats, getGroupConfig, getGlobalConfig, getUser } = require('./utils/db');
const { isOwner, isAdmin, getCleanNumber, getCachedMetadataOnly, getCachedMetadata } = require('./utils/group');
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
        // Micro-descanso para no saturar el socket de baileys
        await new Promise(r => setTimeout(r, 100));
    }

    isProcessingQueue = false;
}

async function handleMessages(sock, { messages, type }, commands) {
    if (type !== 'notify' || !messages || !Array.isArray(messages)) return;

    for (const m of messages) {
        if (!m.message) continue;

        // --- 🛡️ SEGURIDAD INSTANTÁNEA (Pre-Cola) ---
        // Esto permite que Mute, Anti-Link y Anti-ViewOnce actúen antes de que los comandos saturen la CPU
        if (!m.key.fromMe) {
            try {
                const isHandled = await checkSecurity(sock, m);
                if (isHandled) continue; // Si la seguridad lo borró, no lo procesamos más
            } catch (err) {
                logger.error(`Error en Seguridad (Pre-Cola): ${err.message}`);
            }
        }

        messageQueue.push({ sock, m, type, commands });
    }

    // Disparar procesamiento de la cola sin esperar (fire-and-forget)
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
        const owner = isOwner(realSender, config.owners);

        // --- 🛡️ ESCUDO DE PRIVADOS ---
        if (!isGroup && !owner) {
            logger.debug(`[Anti-Ban] Mensaje de Privado ignorado. Origen: ${realSender}`);
            return;
        }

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
        if (!mSenderPN.includes('@')) mSenderPN += '@s.whatsapp.net';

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

                const pnDigits = jid.split('@')[0].replace(/\D/g, '');
                const idDigits = id.split('@')[0].replace(/\D/g, '');
                if (pnDigits === idDigits || pnDigits.length >= 15) jid = id;

                return { id, jid };
            });

            m.admins = (meta.participants || [])
                .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
                .map(p => {
                    const id = p.id || p.jid || p.lid;
                    let jid = resolveJid(id);

                    const pnDigits = jid.split('@')[0].replace(/\D/g, '');
                    const idDigits = id.split('@')[0].replace(/\D/g, '');
                    if (pnDigits === idDigits || pnDigits.length >= 15) jid = id;

                    return { id, jid };
                });

            m.isAdmin = isAdmin(meta.participants, realSender);

            // --- 💾 Guardar participantes en la BD para nombres y resoluciones futuras ---
            for (const p of meta.participants || []) {
                try {
                    const id = p.id || p.jid || p.lid;
                    const lid = p.lid || (id && id.endsWith('@lid') ? id : null);
                    const pn = resolveJid(id);
                    const clean = (pn || id || '').split('@')[0].split(':')[0].replace(/\D/g, '');
                    if (clean) {
                        // actualiza o crea perfil; no contamos comandos (false)
                        await updateUserStats(clean, false, p.notify || p.name || null, lid, chat);
                    }
                } catch (e) {
                    // no interrumpimos el flujo si algo falla
                }
            }
        } else {
            m.metadata = null;
            m.participants = [];
            m.admins = [];
            m.isAdmin = owner;
        }

        // --- 🪄 PARSEO ---
        const { body, msgType, mentionedJids: mentioned } = parseMessageContent(m);
        m.body = body;
        m.msgType = msgType;
        m.mentioned = mentioned;

        const globalConf = getGlobalConfig();
        const allPrefixes = Array.from(new Set([...(config.prefix || []), ...(globalConf.prefixes || [])]));
        const prefix = allPrefixes.find(p => body.startsWith(p));

        // --- 📊 ESTADÍSTICAS ---
        updateUserStats(getCleanNumber(realSender), !!prefix, m.pushName, lid, null);

        // (Seguridad ahora se procesa en handleMessages antes de entrar a la cola)

        if (isGroup) {
            const groupConfig = getGroupConfig(chat);
            // 1. Bot encendido/apagado
            if (groupConfig && groupConfig.botEnabled === false && !owner) {
                const lowerBody = body.toLowerCase();
                const isTurningOn = allPrefixes.some(p => lowerBody === `${p}bot on` || lowerBody.startsWith(`${p}bot on `));
                if (!isTurningOn) return;
            }
            // 2. Solo Admins activo
            if (groupConfig?.onlyAdmins && !m.isAdmin && !owner && prefix) {
                return; // Ignorar comandos de usuarios normales si el modo está activo
            }
        }

        if (await checkFlood(sock, realSender, chat, owner, prefix)) return;

        // --- 🚀 EJECUCIÓN ---
        if (prefix) {
            const args = body.slice(prefix.length).trim().split(/ +/);
            const name = args.shift().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const command = commands.get(name);

            if (command) {
                if (command.ownerOnly && !owner) return;

                // Permitir admins y owners en grupo; rechazar solo a usuarios normales
                if (command.adminOnly && isGroup && !m.isAdmin && !owner) {
                    const { professionalResponse } = require('./utils/group');
                    return await professionalResponse(sock, chat, '❌ *Acceso Denegado:*\nEste comando solo puede ser usado por administradores del grupo.', [realSender], { quoted: m });
                }

                const userStats = getUser(getCleanNumber(realSender));
                if (userStats.ban && !owner) return;

                logger.debug(`[EXEC] ${name} por ${getCleanNumber(realSender)}`);
                try {
                    await command.execute(sock, m, args);
                } catch (e) {
                    logger.error(`[EXEC ERROR] Comando "${name}" falló: ${e.message}`);
                    console.error(e);
                    const { professionalResponse } = require('./utils/group');
                    await professionalResponse(sock, chat, `❌ *Error Interno:*\nOcurrió un error al ejecutar el comando \`${name}\`.\n\n*Error:* ${e.message}`, [realSender], { quoted: m });
                }
            } else {
                logger.debug(`[SKIP] Comando no encontrado: ${name}`);
            }
        }
    } catch (err) {
        logger.error(`MessageHandler Error: ${err.message}`);
    }
}

module.exports = { handleMessages };
