const { resolveJid, saveJidMap, updateUserStats, updateGroupConfig, getGroupConfig, getGlobalConfig, autoSyncGroup } = require('./utils/db');
const { isOwner, isAdmin, getCleanNumber, getDisplayNumber, getCachedMetadata, getCachedMetadataOnly, botAdmin } = require('./utils/group');
const logger = require('./utils/logger');
logger.info('Módulo MessageHandler cargado correctamente.');
const checkSecurity = require('./events/messages');
const config = require('./config/index');
const { checkFlood } = require('./middlewares/rateLimiter');
const { parseMessageContent, serializeMessage } = require('./middlewares/parser');

const delay = (ms) => new Promise(res => setTimeout(res, ms));

const middlewares = {
    ignoreOld: (m) => {
        const ts = m.messageTimestamp;
        // Relajado a 90 segundos para evitar perder mensajes por lag
        return (Math.floor(Date.now() / 1000) - ts > 90);
    },

    getSender: (sock, m, fromMe, chat, isGroup) => {
        return fromMe ? (sock.user.id.split(':')[0] + '@s.whatsapp.net') : (isGroup ? (m.key.participant || m.participant) : chat);
    }
};

async function handleMessages(sock, { messages, type }, commands) {
    if (type !== 'notify' || !messages || !Array.isArray(messages)) return;

    for (const m of messages) {
        if (!m.message) continue;

        // Ejecutar procesamiento concurrente (sin await) para eliminar cuellos de botella globales
        processSingleMessage(sock, m, type, commands).catch(err => {
            logger.error(`Mensaje Concurrente Panic: ${err.message}`);
        });
    }
}

async function processSingleMessage(sock, m, type, commands) {
    try {
        const chat = m.key.remoteJid;
        if (middlewares.ignoreOld(m)) return;

        const fromMe = m.key.fromMe;
        const isGroup = chat.endsWith('@g.us');
        const sender = middlewares.getSender(sock, m, fromMe, chat, isGroup);
        const lid = m.key.participant || m.participant || (fromMe ? sock.user.id : null);

        if (isGroup) {
            autoSyncGroup(sock, chat).catch(() => { });
        }

        // --- 🔎 IDENTIDAD (Mapping LID -> PN Agresivo) ---
        const possiblePN = [m.key.participant, m.participant, sender].find(p => typeof p === 'string' && p.endsWith('@s.whatsapp.net'));
        const possibleLID = [m.key.participant, m.participant, lid].find(p => typeof p === 'string' && p.endsWith('@lid'));

        if (possiblePN && possibleLID) {
            saveJidMap(possibleLID, possiblePN);
        }

        let realSender = (possiblePN && sender.endsWith('@lid')) ? possiblePN : resolveJid(sender);

        const owner = isOwner(realSender, config.owners);

        // --- 🛡️ ESCUDO DE PRIVADOS (ANTI-BAN & AUTO-BLOCK) ---
        // El 90% de los bans ocurren porque extraños (no dueños) hablan al bot engañados o para trollear, 
        // y le dan al botón "Reportar Spam" de WhatsApp Business/API al instante.
        // Si el chat NO es un grupo y NO es el dueño, el bot ni procesa los comandos.
        if (!isGroup && !owner) {
            logger.debug(`[Anti-Ban] Mensaje de Privado (Spam) ignorado. Origen: ${realSender}`);
            // Opcional para ser más agresivos en el futuro: try { await sock.updateBlockStatus(realSender, 'block'); } catch(e){}
            return;
        }

        if (realSender.endsWith('@lid') && isGroup) {
            // Resolución rápida desde memoria para no detener la cola global sincrónica
            const meta = getCachedMetadataOnly(chat);
            if (meta?.participants) {
                const p = meta.participants.find(part => part.lid === realSender || part.id === realSender);
                if (p && p.id && p.id.endsWith('@s.whatsapp.net')) realSender = p.id;
            } else {
                // Si la data no está en RAM, disparamos la petición a WhatsApp por detrás
                // Solo si el usuario no es de una comunidad/comunidad (evitar flood)
                if (!chat.includes('@newsletter')) {
                    logger.debug(`[Discovery] Nuevo LID detectado ${realSender}, disparando resolución...`);
                    getCachedMetadata(sock, chat).catch(() => { });
                }
            }
        }

        // --- 🛡️ PARCHE GLOBAL ANTI-LID (Mantener Tipo Original si Falla) ---
        // Al sobreescribir m.sender globalmente aquí, TODOS los comandos que usen 
        // mentions: [m.sender] arrojarán un Número Clicable (PN). Si es un LID irreducible,
        // lo dejamos como LID para que getDisplayNumber maneje el fallback amigable "@??".
        let mSenderPN = realSender;
        if (!mSenderPN.includes('@')) mSenderPN += '@s.whatsapp.net';

        m.sender = mSenderPN;

        // --- 🪄 SERIALIZADOR MÁGICO ---
        // Envuelve 'm' con métodos útiles (m.reply, m.quoted, etc.)
        m = serializeMessage(sock, m);
        const { body, msgType, mentioned: mentionedJids } = m;
        const quotedParticipant = m.quoted?.sender || null;

        if (mentionedJids.length > 0) {
            // Extraer números tipeados explícitamente en el mensaje (ej: .gay @34600112233)
            // Esto permite cazar el número real cuando WhatsApp fuerza LIDs por la privacidad de comunidades
            const typedMentions = (body.match(/@\d{7,16}/g) || []).map(num => num.substring(1) + '@s.whatsapp.net');

            mentionedJids.forEach((mentioned, index) => {
                const isLid = mentioned.endsWith('@lid');

                // Magia: El usuario lo tipeó como Número normal, pero WhatsApp Web lo encriptó a LID.
                // Asociamos el LID a lo que el usuario escribió para parchear el mapeo al instante!
                if (isLid && typedMentions[index]) {
                    saveJidMap(mentioned, typedMentions[index]);
                }

                if (mentioned.endsWith('@s.whatsapp.net') || typedMentions[index]) {
                    // Usamos el typed si lo tenemos, si no el raw string
                    const finalId = typedMentions[index] || mentioned;
                    updateUserStats(getCleanNumber(finalId), false, null, null, null);
                }
            });
        }

        if (quotedParticipant && quotedParticipant.endsWith('@s.whatsapp.net')) {
            // También cazamos al usuario si alguien le respondió directamente a su mensaje
            updateUserStats(getCleanNumber(quotedParticipant), false, null, null, null);
        }

        const globalConf = getGlobalConfig();
        const envPrefixes = config.prefix || [];
        const dbPrefixes = globalConf.prefixes || [];
        const allPrefixes = Array.from(new Set([...envPrefixes, ...dbPrefixes]));
        const prefix = allPrefixes.find(p => body.startsWith(p));

        // --- 📊 ESTADÍSTICAS Y SEGURIDAD (Siempre Activo) ---
        updateUserStats(getCleanNumber(realSender), !!prefix, m.pushName, lid, null);

        if (!fromMe) {
            if (await checkSecurity(sock, m)) return;
        }

        if (isGroup) {
            const groupConfig = await getGroupConfig(chat);
            if (groupConfig && groupConfig.botEnabled === false) {
                // Permitir reencendido solo si el cuerpo empieza con prefijo + 'bot on'
                const lowerBody = body.toLowerCase();
                const isTurningOn = allPrefixes.some(p => lowerBody === `${p}bot on` || lowerBody.startsWith(`${p}bot on `));
                if (!isTurningOn) return; // Bot silenciado en este grupo
            }
        }

        if (await checkFlood(sock, realSender, chat, owner, prefix)) return;

        // --- 🚫 BANNED: Puede hablar pero NO usar comandos del bot ---
        if (!owner && prefix) {
            const { getGroupConfig, getUser } = require('./utils/db');
            const senderNum = getCleanNumber(realSender);
            const userGlobal = getUser(senderNum);
            if (userGlobal.isGlobalBanned) return; // Baneado globalmente: no comandos en ningún sitio
            if (isGroup) {
                const groupCfg = getGroupConfig(chat);
                const isBanned = groupCfg.bannedUsers?.some(u => u === realSender || u === senderNum || u === sender);
                if (isBanned) return; // Baneado del grupo: no comandos en este grupo
            }
        }

        if (prefix) {
            const args = body.slice(prefix.length).trim().split(/ +/);
            // Convertir a minúsculas y eliminar tildes/acentos
            const name = args.shift().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const cmd = commands.get(name);

            if (cmd) {
                // Función asíncrona dedicada que procesará el comando de fondo simulando hilos concurrentes
                const runCommand = async () => {
                    try {
                        if (cmd.ownerOnly && !owner) throw new Error('❌ Este comando es solo para mi *Dueño*.');

                        // Inyectar contexto en m para que los comandos no re-fetcheen metadata
                        m.isOwner = owner;

                        if (cmd.adminOnly && !owner) {
                            const metadata = await getCachedMetadata(sock, chat);
                            const participants = metadata?.participants || [];
                            const isUserAdmin = isAdmin(participants, realSender);
                            if (!isUserAdmin) throw new Error('❌ Solo los *Administradores* pueden usar este comando.');
                            // Guardar en m para reusar sin re-fetch
                            m.groupMetadata = metadata;
                            m.isAdmin = true;
                        } else if (cmd.adminOnly && owner) {
                            // El owner siempre es admin a efectos de comandos
                            m.isAdmin = true;
                        }

                        // Marcamos como leído ANTES de ejecutar para flujo natural
                        sock.readMessages([m.key]).catch(() => { });

                        m.body = body;
                        m.prefix = prefix;

                        // Timeout extendido para procesos pesados sin colapsar la cola
                        const timeoutMs = 60000; // 60 Segundos
                        const executePromise = cmd.execute(sock, m, args);
                        const timeoutPromise = new Promise((_, reject) =>
                            setTimeout(() => reject(new Error('⏳ El comando tardó demasiado tiempo en responder (Límite de 60s).')), timeoutMs)
                        );

                        await Promise.race([executePromise, timeoutPromise]);
                    } catch (e) {
                        logger.error(`Cmd Error (${name}): ${e.message}`);
                        if (sock.sendMessage) {
                            await sock.sendMessage(chat, { react: { text: '❌', key: m.key } }).catch(() => { });
                            if (!e.message.includes('conn') && !e.message.includes('read')) {
                                sock.sendMessage(chat, { text: e.message.startsWith('❌') || e.message.startsWith('⚠️') ? e.message : `❌ Error en *${name}*: ${e.message}` }, { quoted: m }).catch(() => { });
                            }
                        }
                    }
                };

                // Lanzar la tarea al Event Loop y liberar la cola `processQueue` INSTANTÁNEAMENTE
                runCommand().catch(e => logger.error(`Error no controlado en concurrencia: ${e.message}`));
            }
        }
    } catch (err) {
        logger.error(`SingleMessage Error: ${err.message}`);
    }
}

module.exports = { handleMessages };
