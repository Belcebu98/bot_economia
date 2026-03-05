const { getCachedMetadataOnly, getCleanNumber, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

const TRABAJOS = [
    "Programaste un sistema bancario en Cobol y lograste {M} 🪙",
    "Paseaste a los perros del Owner y te dio {M} 🪙",
    "Explotaste una vulnerabilidad en un contrato inteligente y robaste {M} 🪙",
    "Vendiste fotos de gatos por internet y sacaste {M} 🪙",
    "Minaste Bitcoin con la tostadora inteligente y ganaste {M} 🪙",
    "Hackeaste el WiFi del vecino para dar clases particulares. Ganaste {M} 🪙",
    "Desarrollaste un mod para GTA V y donaron {M} 🪙",
    "Trabajaste en el McDonald's del metaverso por {M} 🪙",
    "Encontraste un pendrive con {M} 🪙 en formato Crypto."
];

module.exports = {
    name: 'work',
    aliases: ['trabajar', 'currar'],
    description: 'Trabaja cada 5 minutos para ganar monedas.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        const { resolveJid } = require('../../utils/db');
        let realSender = resolveJid(sender);
        const metadata = getCachedMetadataOnly(chat);
        const participants = metadata?.participants || [];

        if (realSender.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realSender || p.id === realSender);
            if (p && p.id.endsWith('@s.whatsapp.net')) realSender = p.id;
        }

        const userNum = getCleanNumber(realSender);
        const userProfile = getUser(userNum);

        if (!userProfile) return;

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastWork',
            5, // 5 Minutos
            (result) => {
                const { coins, frase, totalCoins } = result;
                let b = `👷 ${frase.replace('{M}', coins)}\n\n`;
                b += `💳 Billetera Total: ${totalCoins} 🪙`;

                let participants = [];
                if (chat.endsWith('@g.us')) {
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }
                const rSender = require('../../utils/db').resolveJid(m.sender || m.key.participant || m.participant || chat);
                const contextStr = `[ 💼 Empleado: ${getDisplayNumber(rSender, participants)} ]`;

                return style.createCard(`T R A B A J O`, b, `Vuelve en 5 minutos.`, contextStr);
            },
            async (userObj) => {
                const coins = 100 + Math.floor(Math.random() * 200);
                const fraseObj = TRABAJOS[Math.floor(Math.random() * TRABAJOS.length)];

                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0 };

                userObj.economy.wallet += coins;
                global.db.users[userNum] = userObj;

                return {
                    coins,
                    frase: fraseObj,
                    totalCoins: userObj.economy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
