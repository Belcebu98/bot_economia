const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, getTarget } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'emparejar',
    aliases: ['pareja', 'shippear'],
    description: 'Empareja a un usuario (o a ti mismo) con alguien aleatorio del grupo',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const sender = m.sender || m.key.participant || m.participant;

        // 1. Identificar al Sujeto A (quien será emparejado)
        // getTarget detecta menciones, respuestas o devuelve al sender por defecto.
        const subjectA = getTarget(m, args);
        const isSelf = subjectA === sender;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // 2. Filtrar Sujeto A de la lista para buscar al Sujeto B (pareja)
        // Usamos getCleanNumber para ignorar sufijos de multidispositivo (:1, :2)
        const cleanA = getCleanNumber(subjectA);
        const potentialPartners = participants.filter(p => getCleanNumber(p.id || p.jid || p.lid) !== cleanA);

        if (potentialPartners.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay nadie más en el grupo para realizar el emparejamiento.', [sender], { quoted: m });
        }

        // 3. Elegir pareja aleatoria
        const partnerObj = potentialPartners[Math.floor(Math.random() * potentialPartners.length)];
        const subjectB = partnerObj.id || partnerObj.jid || partnerObj.lid;
        
        if (!subjectB) {
            return professionalResponse(sock, chat, '⚠️ Error al seleccionar pareja. Intenta de nuevo.', [sender], { quoted: m });
        }

        const percentage = Math.floor(Math.random() * 101);

        let comment = '';
        if (percentage < 25) comment = '💔 Mal pronóstico... no duran ni una semana.';
        else if (percentage < 50) comment = '⚡ Hay chispas, pero de las que queman.';
        else if (percentage < 75) comment = '💘 ¡Hay química! Podría funcionar.';
        else if (percentage < 90) comment = '💍 ¡Pareja ideal! Ya estoy comprando el traje para la boda.';
        else comment = '🔥 ¡ALMAS GEMELAS! Estaban destinados a encontrarse.';

        // 4. Construir Mensaje
        const nameA = isSelf ? "Tú" : getDisplayNumber(subjectA, participants);
        const nameB = getDisplayNumber(subjectB, participants);

        const content = `💕 *EL DESTINO HA HABLADO* 💕\n\n` +
            `👤 *Sujeto A:* ${nameA}\n` +
            `❤️ *Sujeto B:* ${nameB}\n\n` +
            `📊 *COMPATIBILIDAD:* ${percentage}%\n\n` +
            `📝 *COMENTARIO:* ${comment}`;

        const text = style.createCard('Nuevos Enamorados', content, '¡El amor está en el aire!');

        await professionalResponse(sock, chat, text, [subjectA, subjectB, sender], { quoted: m });
        // Reacción romántica
        await sock.sendMessage(chat, { react: { text: '💖', key: m.key } });
    }
};
