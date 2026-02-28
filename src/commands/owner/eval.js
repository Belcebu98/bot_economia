const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const util = require('util');

module.exports = {
    name: 'eval',
    description: 'Ejecuta código JavaScript directamente (Solo Owner)',
    async execute(sock, m, args) {
        const sender = m.sender || m.key.participant || m.participant;
        if (!isOwner(sender, config.owners)) return;

        if (!args.length) return;

        const chat = m.key.remoteJid;
        const code = args.join(' ');
        let result;

        try {
            // Ejecutar el código en un contexto asíncrono
            result = await eval(`(async () => { ${code} })()`);

            if (typeof result !== 'string') {
                result = util.inspect(result, { depth: 1 });
            }
        } catch (e) {
            result = e.message;
        }

        const text = `💻 *EVAL RESULT*\n\n\`\`\`javascript\n${result}\n\`\`\``;
        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
