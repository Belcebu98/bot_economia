const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'fan',
    aliases: ['obsesionado', 'adicto'],
    description: 'Calcula el nivel de fan/obsesión de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victim = getTarget(m);

        const title = 'Detector de Fan';
        const percentage = Math.floor(Math.random() * 101);

        const comments = {
            g1: [
                '😎 Modo VIP: Ni te inmutas, pasas de todo.',
                '🧊 Tienes las emociones de un cubito de hielo.',
                '🤷‍♂️ "A mí me da igual, yo vine por la comida".',
                '📵 Respondes a los mensajes 3 días después.',
                '🥱 Nivel de interés: cero punto absoluto.'
            ],
            g2: [
                '👀 Observas de lejos, pero prefieres no opinar.',
                '🤫 Tienes tus momentos de fanatismo a escondidas.',
                '👍 Das like de forma casual, sin comprometerte.',
                '🤔 Eres un fan de clóset, disfrutas pero en silencio.',
                '📸 Haces capturas de pantalla de vez en cuando, admitelo.'
            ],
            g3: [
                '🔥 Eres el primero en comentar, y lo sabes.',
                '💬 Dejas Biblias en los comentarios cada vez que puedes.',
                '😍 Tienes notificaciones activadas, no te pierdes una.',
                '💖 Tu galería de fotos está llena de capturas comprometedoras.',
                '🚨 ¡Cuidado! Estás a un paso de la obsesión máxima.'
            ],
            g4: [
                '😱 ¡PRESIDENTE DEL CLUB DE FANS OFICIAL! 👑',
                '🏆 Tienes pósters pegados hasta en el techo.',
                '🔬 Nivel Stalker Profesional activo 24/7.',
                '🌟 Podrías escribir un libro de biografía no autorizada.',
                '🛐 LITERALMENTE LE REZAS. Fiel seguidor incondicional.'
            ]
        };

        let comment = '';
        if (percentage < 20) comment = comments.g1[Math.floor(Math.random() * comments.g1.length)];
        else if (percentage < 55) comment = comments.g2[Math.floor(Math.random() * comments.g2.length)];
        else if (percentage < 85) comment = comments.g3[Math.floor(Math.random() * comments.g3.length)];
        else comment = comments.g4[Math.floor(Math.random() * comments.g4.length)];

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const content = `👤 OBJETIVO: ${getDisplayNumber(victim, participants)}\n📊 NIVEL FAN: ${percentage}%\n\n${comment}`;
        const text = style.createCard(title, content, 'FBI Watchlist');

        await professionalResponse(sock, chat, text, [victim], { quoted: m });
    }
};
