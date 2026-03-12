const { getCachedMetadata, getDisplayNumber, professionalResponse, resolveJid, getCleanNumber, resolveIdentity } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser, harvestIdentities } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

const TRABAJOS = [
    "Programaste un sistema bancario en Cobol y lograste *{M}€*",
    "Paseaste a los perros del Owner y te dio *{M}€*",
    "Explotaste una vulnerabilidad en un contrato inteligente y robaste *{M}€*",
    "Vendiste fotos de tu gato con peluca y sacaste *{M}€*",
    "Minaste Bitcoin con la tostadora inteligente y ganaste *{M}€*",
    "Hackeaste el WiFi del vecino para dar clases particulares. Ganaste *{M}€*",
    "Desarrollaste un mod para GTA V y donaron *{M}€*",
    "Trabajaste en el McDonald's del metaverso por *{M}€*",
    "Encontraste un pendrive con *{M}€* en formato Crypto.",
    "Limpiaste las migas del teclado de un programador senior. Recibiste *{M}€*",
    "Vendiste fanart de Pepe the Frog en el mercado negro por *{M}€*",
    "Fuiste beta tester de un simulador de siestas y te pagaron *{M}€*",
    "Ayudaste a una IA a entender el sarcasmo. Te recompensaron con *{M}€*",
    "Hiciste de extra en una película de bajo presupuesto como 'Zombi #4'. Cobraste *{M}€*",
    "Vendiste aire de la sierra embotellado a turistas. Ganaste *{M}€*",
    "Le diste cuerda a un reloj antiguo durante 8 horas por *{M}€*",
    "Ganaste un concurso de comer perritos calientes sin manos. Premio: *{M}€*",
    "Fuiste la voz de un GPS que insulta si te pasas el giro. Pagado: *{M}€*"
];

module.exports = {
    name: 'work',
    aliases: ['trabajar', 'currar', 'w'],
    description: 'Trabaja cada 1 minuto para ganar monedas.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || resolveJid(m.key.participant || m.participant || chat);

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        // Harvest identities para resolver LID -> JID
        if (participants.length > 0) {
            await harvestIdentities(participants);
        }

        const userNum = realSender; // Usar ID completo (JID o LID)
        const userProfile = getUser(userNum);

        if (!userProfile) return;

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastWork',
            1, // 1 Minuto
            (result) => {
                const { frase, coins, totalCoins } = result;
                let b = `✯ ${frase.replace('{M}', `${coins.toLocaleString()}`)}\n`;
                b += `✯ Cartera: *${totalCoins.toLocaleString()}€*`;

                return style.createCard('TRABAJO', b);
            },
            async (userObj) => {
                const coins = 5000 + Math.floor(Math.random() * 10000); // 5,000 - 15,000
                const fraseObj = TRABAJOS[Math.floor(Math.random() * TRABAJOS.length)];

                const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });

                return {
                    coins,
                    frase: fraseObj,
                    totalCoins: newEconomy.wallet
                };
            }
        );

        professionalResponse(sock, m, finalMsg, [realSender], { quoted: m, instant: true }).catch(() => { });
    }
};
