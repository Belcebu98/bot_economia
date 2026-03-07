const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'carroneros',
    aliases: ["carronera","carroñera","carroñero"],
    description: 'Calcula el nivel de carroneros de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victim = getTarget(m);

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid') && participants.length > 0) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();
        const isFeminine = usedCommand.endsWith('a') || usedCommand.endsWith('as');

        let title = 'carroñero';
        if (isFeminine && title.endsWith('o')) title = title.slice(0, -1) + 'a';
        else if (isFeminine && title.endsWith('ón')) title = title.slice(0, -2) + 'ona';
        else if (isFeminine && title.endsWith('os')) title = title.slice(0, -2) + 'as';

        const percentage = Math.floor(Math.random() * 101);
        const comments = ["Comes de menú.","Aprovechas las sobras.","¡BUSCANDO EN LA BASURA ESTÁS! 🗑️"];
        
        let comment = '';
        if (percentage < 30) comment = comments[0];
        else if (percentage < 70) comment = comments[1];
        else comment = comments[2];

        const content = '👤 USUARIO: ' + getDisplayNumber(realVictim, participants) + '\n📊 NIVEL: ' + percentage + '%\n\n' + comment;
        const text = style.createCard('Test de ' + title + ' 🦅', content, '');

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};