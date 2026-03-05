const { professionalResponse } = require('../../utils/group');
const User = require('../../database/models/User');

module.exports = {
    name: 'misfav',
    aliases: ['favs', 'misfavoritos', 'favoritos'],
    description: 'Muestra tus stickers favoritos guardados',
    async execute(sock, m, args) {
        const userId = m.sender.split('@')[0];
        const favorites = User.getFavoriteStickersList(userId);

        if (favorites.length === 0) {
            return professionalResponse(sock, m.key.remoteJid, '📭 *No tienes stickers favoritos*\nCrea stickers con *!s* para guardarlos automáticamente', [m.sender], { quoted: m });
        }

        // Eliminar sticker favorito
        if (args[0]?.toLowerCase() === 'eliminar' && args[1]) {
            const index = parseInt(args[1]) - 1;
            if (index < 0 || index >= favorites.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de sticker inválido', [m.sender], { quoted: m });
            }

            const fav = favorites[index];
            User.deleteFavoriteStickerById(fav.id);
            return professionalResponse(sock, m.key.remoteJid, `✅ *Sticker eliminado:* ${fav.packname}`, [m.sender], { quoted: m });
        }

        // Si solicita uno específico
        if (args.length > 0 && !isNaN(args[0])) {
            const index = parseInt(args[0]) - 1;
            if (index < 0 || index >= favorites.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de sticker inválido', [m.sender], { quoted: m });
            }

            const fav = favorites[index];
            const buffer = User.getFavoriteStickerBuffer(fav.id);

            if (!buffer) {
                return professionalResponse(sock, m.key.remoteJid, '❌ No se pudo cargar el sticker', [m.sender], { quoted: m });
            }

            try {
                await sock.sendMessage(m.key.remoteJid, {
                    sticker: buffer,
                    isFavorite: true
                }, { quoted: m });
            } catch (error) {
                console.error('[misfav Command Error]:', error);
                await professionalResponse(sock, m.key.remoteJid, '❌ Error al enviar el sticker', [m.sender], { quoted: m });
            }
            return;
        }

        // Mostrar lista de favoritos
        let listText = '⭐ *Tus Stickers Favoritos:*\n\n';
        favorites.forEach((fav, index) => {
            const date = new Date(fav.createdAt).toLocaleDateString('es-ES');
            listText += `${index + 1}. *${fav.packname}*\n   👤 ${fav.author}\n   📅 ${date}\n\n`;
        });

        listText += `\n💡 *Uso:* \n*!misfav <número>* para enviar un sticker\n*!misfav eliminar <número>* para eliminar`;

        return professionalResponse(sock, m.key.remoteJid, listText, [m.sender], { quoted: m });
    }
};
