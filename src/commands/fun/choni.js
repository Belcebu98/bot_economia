const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'choni',
    aliases: ['chony', 'poligonera', 'cani', 'poligonero'],
    description: 'Calcula el nivel de Choni/Cani de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victim = getTarget(m);
        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();

        const isMasculine = usedCommand.includes('cani') || usedCommand.endsWith('ero');
        const title = isMasculine ? 'Test de Cani' : 'Test de Choni';

        const percentage = Math.floor(Math.random() * 101);

        const commentsFeminine = {
            c1: [
                '💅 ¡Vaya estilo! Eres toda una Lady, muy refinada.',
                '✨ Ni un gramo de choni en tus venas.',
                '🌸 Tu elegancia es insuperable, nada de polígonos.',
                '🕯️ Pareces recién salida de un internado suizo.',
                '💎 Distinción absoluta.'
            ],
            c2: [
                '🌸 Discreta, pero con algún pendiente un poco grande.',
                '👗 Estilo casual, nada preocupante aún.',
                '✅ Tienes un toque de barrio, pero con clase.',
                '👜 Sabes llevar los accesorios sin pasarte.',
                '✨ Un equilibrio perfecto.'
            ],
            c3: [
                '👟 Uy, ese chándal de leopardo te empieza a gustar.',
                '🎧 Escuchas demasiado flamenco-pop, cuidado.',
                '💅 Los aros de oro ya son de tamaño considerable.',
                '🐆 El estampado de cebra está empezando a dominar tu armario.',
                '💍 Te gusta el brilli-brilli un poquito más de la cuenta.'
            ],
            c4: [
                '🔊 ¡REINA DEL POLÍGONO! No te falta el piercing en el labio.',
                '💅 Esas uñas pueden sacar ojos a 3 metros.',
                '🐅 Chándal con tacones, la combinación definitiva.',
                '🚕 Te conocen en todas las discotecas de la periferia.',
                '💃 ¡Ese "pelo rata" te queda divino de la muerte!'
            ],
            c5: [
                '🚨 ¡CHONI MÁXIMA DETECTADA! Eres la jefa del barrio.',
                '💅 Uñas de 20cm, chándal rosa y aros que parecen flotadores.',
                '🐆 Si te pones al sol, el leopardo de tu ropa cobra vida.',
                '🔊 Tu risa se oye desde el espacio exterior.',
                '🏆 Has ganado el premio "Miss Polígono 2026". ¡Enhorabuena, chula!'
            ]
        };

        const commentsMasculine = {
            c1: [
                '👔 Un caballero andante. Elegancia pura.',
                '✨ Ni un gramo de kani en tus venas.',
                '🎩 Distinción absoluta, pareces un Lord inglés.',
                '🌸 Tu estilo es impecable, nada de barrios bajos.',
                '💎 Refinamiento máximo.'
            ],
            c2: [
                '👕 Discreto, pero con alguna cadena de plata.',
                '👟 Estilo casual de barrio, pero con respeto.',
                '✅ Tienes un aire de calle, pero con educación.',
                '⌚ Sabes llevar los accesorios sin parecer un árbol de Navidad.',
                '✨ Un equilibrio aceptable.'
            ],
            c3: [
                '👟 Uy, ese chándal con muelles en las zapatillas...',
                '🔊 Escuchas demasiado reggaeton antiguo a todo volumen.',
                '⛓️ El cordón de oro ya empieza a pesar en el cuello.',
                '💇‍♂️ Ese degradado con dibujo ya canta un poco.',
                '🏍️ Te gusta demasiado el ruido del escape de la moto.'
            ],
            c4: [
                '🔊 ¡REY DEL POLÍGONO! Te conocen en todos los talleres.',
                '⛓️ Llevas más oro encima que una joyería de El Rastro.',
                '👟 Chándal de marca brillante y gorra siempre hacia arriba.',
                '🚕 El coche tiene más luces que una feria.',
                '👊 ¡Ese "illo que pasa" te sale del alma!'
            ],
            c5: [
                '🚨 ¡CANI MÁXIMO DETECTADO! Eres el terror de las rotondas.',
                '🔊 Altavoces de 2000W, riñonera cruzada y mirada de "qué miras".',
                '🏍️ Si aceleras, el barrio entero sabe que has llegado.',
                '🏆 Has ganado el premio "Mister Polígono 2026". ¡Dale ahí, fiera!',
                '🔥 Eres el jefe supremo del bloque.'
            ]
        };

        const currentComments = isMasculine ? commentsMasculine : commentsFeminine;

        let result = '';
        if (percentage < 20) result = currentComments.c1[Math.floor(Math.random() * currentComments.c1.length)];
        else if (percentage < 45) result = currentComments.c2[Math.floor(Math.random() * currentComments.c2.length)];
        else if (percentage < 75) result = currentComments.c3[Math.floor(Math.random() * currentComments.c3.length)];
        else if (percentage < 95) result = currentComments.c4[Math.floor(Math.random() * currentComments.c4.length)];
        else result = currentComments.c5[Math.floor(Math.random() * currentComments.c5.length)];

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const content = `👤 USUARIO: ${getDisplayNumber(victim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content, isMasculine ? '¿Unas carreritas en el parking?' : '¿Te vienes al reservado de la Fabrik?');

        await professionalResponse(sock, chat, text, [victim], { quoted: m });
    }
};
