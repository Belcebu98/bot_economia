const { getGroupStats } = require('../../utils/db');
const { professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'count',
    aliases: ['stats', 'estadisticas', 'cnt'],
    description: 'Muestra las estadísticas de mensajes y comandos por día en este grupo.',
    adminOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const stats = getGroupStats(chat, 7); // Últimos 7 días

        if (!stats || stats.length === 0) {
            return professionalResponse(sock, chat, '📊 Todavía no hay datos registrados para este grupo. ¡Empieza a escribir!', [m.sender], { quoted: m });
        }

        const daysNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        const monthsNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

        const lines = stats.map(s => {
            const dateParts = s.date.split('-');
            const d = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
            const dayName = daysNames[d.getDay()];
            const dayNum = d.getDate();
            const monthName = monthsNames[d.getMonth()];
            const yearStr = d.getFullYear();

            return `${dayName} ${dayNum} de ${monthName} de ${yearStr}\n` +
                `Mensajes ${s.messages.toLocaleString()} | \`Comandos\` ${s.commands.toLocaleString()}\n` +
                `────────────────────`;
        });

        const body = lines.join('\n');
        const card = style.createCard('ESTADÍSTICAS DEL GRUPO', body);

        professionalResponse(sock, chat, card, [m.sender], { quoted: m }).catch(() => { });
    }
};
