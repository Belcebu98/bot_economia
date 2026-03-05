const { professionalResponse } = require('../../utils/group');
const User = require('../../database/models/User');

module.exports = {
    name: 'misfav',
    aliases: ['favs', 'misfavoritos', 'favoritos'],
    description: 'Muestra tus stickers favoritos y paquetes',
    async execute(sock, m, args) {
        const userId = m.sender.split('@')[0];
        const packs = User.getStickerPacks(userId);
        const favorites = User.getFavoriteStickersList(userId);

        // Mostrar paquetes si no hay argumentos
        if (args.length === 0) {
            if (packs.length === 0) {
                return professionalResponse(sock, m.key.remoteJid, '📭 *No tienes paquetes de stickers*\nCrea stickers con *!s* para crear paquetes automáticamente', [m.sender], { quoted: m });
            }

            let packText = '📦 *Tus Paquetes de Stickers:*\n\n';
            packs.forEach((pack, index) => {
                const status = pack.isActive ? '✅' : '⏸️';
                const date = new Date(pack.createdAt).toLocaleDateString('es-ES');
                packText += `${index + 1}. ${status} *${pack.packName}*\n`;
                packText += `   📍 ${pack.stickersCount}/${pack.maxStickers} stickers\n`;
                packText += `   👤 ${pack.author}\n`;
                packText += `   📅 ${date}\n\n`;
            });

            packText += `\n💡 *Uso:*\n*!misfav <número>* para ver stickers del paquete\n*!misfav pack <número> <nombre>* para renombrar paquete`;

            return professionalResponse(sock, m.key.remoteJid, packText, [m.sender], { quoted: m });
        }

        // Ver stickers de un paquete específico
        if (!isNaN(args[0])) {
            const packIndex = parseInt(args[0]) - 1;
            if (packIndex < 0 || packIndex >= packs.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de paquete inválido', [m.sender], { quoted: m });
            }

            const pack = packs[packIndex];
            const packStickers = favorites.filter(f => f.packId === pack.packId);

            if (packStickers.length === 0) {
                return professionalResponse(sock, m.key.remoteJid, `📭 *${pack.packName}* está vacío`, [m.sender], { quoted: m });
            }

            let stickerText = `📦 *${pack.packName}* (${packStickers.length}/${pack.maxStickers})\n`;
            stickerText += `👤 ${pack.author}\n\n`;
            
            packStickers.forEach((stk, index) => {
                stickerText += `${index + 1}. Sticker #${stk.position}\n`;
            });

            stickerText += `\n💡 *Uso:*\n*!misfav ${args[0]} <número>* para enviar un sticker\n*!misfav eliminar ${args[0]} <número>* para eliminar`;

            return professionalResponse(sock, m.key.remoteJid, stickerText, [m.sender], { quoted: m });
        }

        // Enviar un sticker específico de un paquete
        if (args[0] && !isNaN(args[1])) {
            const packIndex = parseInt(args[0]) - 1;
            const stickerIndex = parseInt(args[1]) - 1;

            if (packIndex < 0 || packIndex >= packs.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de paquete inválido', [m.sender], { quoted: m });
            }

            const pack = packs[packIndex];
            const packStickers = favorites.filter(f => f.packId === pack.packId);

            if (stickerIndex < 0 || stickerIndex >= packStickers.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de sticker inválido', [m.sender], { quoted: m });
            }

            const fav = packStickers[stickerIndex];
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

        // Eliminar un sticker
        if (args[0]?.toLowerCase() === 'eliminar' && args[1] && args[2]) {
            const packIndex = parseInt(args[1]) - 1;
            const stickerIndex = parseInt(args[2]) - 1;

            if (packIndex < 0 || packIndex >= packs.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de paquete inválido', [m.sender], { quoted: m });
            }

            const pack = packs[packIndex];
            const packStickers = favorites.filter(f => f.packId === pack.packId);

            if (stickerIndex < 0 || stickerIndex >= packStickers.length) {
                return professionalResponse(sock, m.key.remoteJid, '❌ Número de sticker inválido', [m.sender], { quoted: m });
            }

            const fav = packStickers[stickerIndex];
            User.deleteFavoriteStickerById(fav.id);

            return professionalResponse(sock, m.key.remoteJid, `✅ *Sticker eliminado de ${pack.packName}*`, [m.sender], { quoted: m });
        }

        return professionalResponse(sock, m.key.remoteJid, '❌ Comando inválido\n\n*!misfav* - Ver paquetes\n*!misfav <pack>* - Ver stickers\n*!misfav <pack> <sticker>* - Enviar', [m.sender], { quoted: m });
    }
};
