const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'love',
    aliases: ['shippear', 'amor'],
    description: 'Calcula la compatibilidad de amor entre dos personas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const mentions = (m.mentioned && Array.isArray(m.mentioned) ? m.mentioned : m.message?.extendedTextMessage?.contextInfo?.mentionedJid) || [];
        const { getTarget } = require('../../utils/group');

        let target1, target2;

        if (mentions.length >= 2) {
            target1 = mentions[0];
            target2 = mentions[1];
        } else if (mentions.length === 1) {
            target1 = m.sender || m.key.participant || m.participant;
            target2 = mentions[0];
        } else {
            const target = getTarget(m, args);
            const sender = m.sender || m.key.participant || m.participant;
            if (target && target !== chat && target !== sender) {
                target1 = sender;
                target2 = target;
            } else {
                return professionalResponse(sock, chat, '⚠️ Menciona a dos personas para ver su amor.', [sender], { quoted: m });
            }
        }

        const percentage = Math.floor(Math.random() * 101);

        const insights = {
            low: [
                '💔 Ni en un millón de años. Sois como el agua y el aceite.',
                '🧊 Corazones de hielo. Mejor buscad en otros grupos.',
                '🚫 No hay química, ni física, ni matemáticas aquí.',
                '🥀 Una relación más corta que un audio de 1 segundo.',
                '💀 Si os casáis, el cura sale corriendo.'
            ],
            med: [
                '❤️ Hay algo, pero falta chispa. Quizás como amigos...',
                '⚖️ En el equilibrio está la virtud. Podría funcionar con mucha paciencia.',
                '👀 Miraditas por aquí, miraditas por allá... pero poco más.',
                '☕ Una cita para tomar café y poco más.',
                '🔋 Compatibilidad cargando... al 50%.'
            ],
            high: [
                '💖 ¡Vaya par de tórtolos! Hay mucha pasión aquí.',
                '🔥 ¡FUEGO PURO! La cama va a salir ardiendo.',
                '🌟 Pareja del año confirmada. ¡Qué envidia!',
                '🏹 Cupido se ha quedado sin flechas con vosotros.',
                '💍 Id buscando fecha para la boda, esto va en serio.'
            ]
        };

        let heart = '💔';
        let comment = '';
        if (percentage < 33) {
            heart = '💔';
            comment = insights.low[Math.floor(Math.random() * insights.low.length)];
        } else if (percentage < 75) {
            heart = '❤️';
            comment = insights.med[Math.floor(Math.random() * insights.med.length)];
        } else {
            heart = '💖';
            comment = insights.high[Math.floor(Math.random() * insights.high.length)];
        }

        // Obtener metadatos de caché
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const content = `👤 ${getDisplayNumber(target1, participants)}\n 💞\n👤 ${getDisplayNumber(target2, participants)}\n\n📊 RESULTADO: ${percentage}% ${heart}\n\n📝 ${comment}`;
        const text = style.createCard('Compatibilidad Amor', content, 'Oráculo del Amor');

        await professionalResponse(sock, chat, text, [target1, target2], { quoted: m });
    }
};
