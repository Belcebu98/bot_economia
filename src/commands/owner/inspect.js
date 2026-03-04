const fs = require('fs');
const path = require('path');
const loader = require('../../core/loader');
const { professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'inspect',
    aliases: ['source', 'codigo', 'viewcode', 'ver'],
    description: 'Muestra el código fuente de un comando (Solo Owner)',
    ownerOnly: true,
    async execute(sock, m, args) {
        if (!m.isOwner) return;
        if (!args[0]) return professionalResponse(sock, m.key.remoteJid, '⚠️ Indica el nombre del comando a inspeccionar.', [m.sender]);

        const cmdName = args[0].toLowerCase();
        const command = loader.getCommand(cmdName);

        if (!command || !command.filepath) {
            return professionalResponse(sock, m.key.remoteJid, `❌ No encontré el comando "${cmdName}" o no tiene una ruta física asociada.`, [m.sender]);
        }

        try {
            const content = fs.readFileSync(command.filepath, 'utf8');
            const fileName = path.basename(command.filepath);

            // Si el código es muy largo, WhatsApp podría cortarlo. 
            // Pero para archivos de comandos normales suele ir bien.
            const response = `🔍 *Inspeccionando:* \`${fileName}\`\n\n\`\`\`javascript\n${content}\n\`\`\``;

            await sock.sendMessage(m.key.remoteJid, { text: response }, { quoted: m });
        } catch (e) {
            await professionalResponse(sock, m.key.remoteJid, `❌ Error al leer el archivo: ${e.message}`, [m.sender]);
        }
    }
};
