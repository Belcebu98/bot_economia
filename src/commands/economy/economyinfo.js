const { getCachedMetadata, professionalResponse, getDisplayNumber, getCleanNumber, resolveIdentity } = require('../../utils/group');
const { getUser, harvestIdentities } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'economyinfo',
    aliases: ['einfo'],
    description: 'Muestra tu información financiera.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Harvest identities para resolver LID -> JID
        if (participants.length > 0) {
            await harvestIdentities(participants);
        }

        const realSender = resolveIdentity(sender, participants);
        const userNum = realSender; // Usar ID completo (JID o LID)
        const user = getUser(userNum);

        if (!user) return;

        // --- ESTADO FINANCIERO PERSONAL ---
        const wallet = user.economy?.wallet || 0;
        const bank = user.economy?.bank || 0;
        const total = wallet + bank;

        const formatCD = (key, mins) => {
            const last = user.cooldowns?.[key] ? new Date(user.cooldowns[key]).getTime() : 0;
            const diff = Date.now() - last;
            const cdMs = mins * 60 * 1000;
            if (diff >= cdMs) return ' *Disponible.*';

            const remaining = cdMs - diff;
            const h = Math.floor(remaining / 3600000);
            const m = Math.floor((remaining % 3600000) / 60000);
            const s = Math.floor((remaining % 60000) / 1000);
            return `${h > 0 ? h + 'h ' : ''}${m > 0 ? m + 'm ' : ''}${s}s`;
        };

        const financialStatus = `✯ Dinero total *${total.toLocaleString()}€*`;

        const cooldownsStatus = `✯ Work *${formatCD('lastWork', 1)}*\n` +
            `✯ Crime ${formatCD('lastCrime', 3)}\n` +
            `✯ Slut ${formatCD('lastSlut', 10)}\n` +
            `✯ Rob ${formatCD('lastSteal', 15)}\n` +
            `✯ Daily ${formatCD('lastDaily', 1440)}\n` +
            `✯ Weekly ${formatCD('lastWeekly', 10080)}`;

        const body = `${financialStatus}\n────────────────────\n${cooldownsStatus}`;
        professionalResponse(sock, m, style.createCard('*Estado financiero de* ' + getDisplayNumber(realSender, participants), body), [realSender], { quoted: m }).catch(() => { });
    }
};
