const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'emparejar',
    aliases: ['pareja', 'shippear'],
    description: 'Empareja a quien pone el comando con alguien aleatorio del grupo',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant;

        // Filtrar al sender de la lista para no emparejarse con uno mismo
        const potentialPartners = participants.filter(p => p.id !== sender);

        if (potentialPartners.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay nadie más en el grupo para emparejarte.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // Elegir pareja aleatoria
        const partner = potentialPartners[Math.floor(Math.random() * potentialPartners.length)];
        const percentage = Math.floor(Math.random() * 101);

        const senderNum = getCleanNumber(sender);
        const partnerNum = getCleanNumber(partner.id);

        let comment = '';
        if (percentage < 25) comment = '💔 Mal pronóstico... no duran ni una semana.';
        else if (percentage < 50) comment = '⚡ Hay chispas, pero de las que queman.';
        else if (percentage < 75) comment = '💘 ¡Hay química! Podría funcionar.';
        else if (percentage < 90) comment = '💍 ¡Pareja ideal! Ya estoy comprando el traje para la boda.';
        else comment = '🔥 ¡ALMAS GEMELAS! Estaban destinados a encontrarse.';

        const content = `💕 *EL DESTINO HA HABLADO* 💕\n\n👤 *Tú:* ${getDisplayNumber(sender, participants)}\n❤️ *Pareja:* ${getDisplayNumber(partner.id, participants)}\n\n📊 *COMPATIBILIDAD:* ${percentage}%\n\n📝 *COMENTARIO:* ${comment}`;
        const text = style.createCard('Nuevos Enamorados', content, '¡El amor está en el aire!');

        await professionalResponse(sock, chat, text, [sender, partner.id], { quoted: m });
    }
};
