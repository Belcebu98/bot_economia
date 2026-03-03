require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function mergeDuplicateProfiles() {
    try {
        console.log('🔗 Conectando a MongoDB...');
        await mongoose.connect(process.env.MONGO_URI);
        console.log('✅ Conectado a MongoDB.');

        const allUsers = await User.find({}).lean();
        console.log(`📊 Total de usuarios en base de datos: ${allUsers.length}`);

        const usersByPhone = new Map();
        const usersByLid = new Map();

        let mergedCount = 0;

        for (const user of allUsers) {
            const hasLidId = user.id && user.id.length >= 14 && !user.id.includes('@s.whatsapp.net'); // LIDs stored as ID

            if (user.phone && user.phone.endsWith('@s.whatsapp.net')) {
                const pn = user.phone.split('@')[0];
                if (!usersByPhone.has(pn)) usersByPhone.set(pn, []);
                usersByPhone.get(pn).push(user);
            }

            if (user.lid && user.lid.endsWith('@lid')) {
                if (!usersByLid.has(user.lid)) usersByLid.set(user.lid, []);
                usersByLid.get(user.lid).push(user);
            }
        }

        console.log('🔍 Buscando perfiles duplicados...');

        // 1. Fusionar por LID (Múltiples perfiles con el mismo LID)
        for (const [lid, profiles] of usersByLid.entries()) {
            if (profiles.length > 1) {
                console.log(`\n👉 Encontrados ${profiles.length} perfiles con el LID: ${lid}`);

                // Encontrar el perfil principal (el que tiene el ID como número limpio, el más corto)
                profiles.sort((a, b) => a.id.length - b.id.length);
                const mainProfile = profiles[0];
                const duplicateProfiles = profiles.slice(1);

                if (mainProfile.id.length >= 15) {
                    console.log(`⚠️ Todos los perfiles son LIDs, omitiendo fusión para ${lid} de momento.`);
                    continue; // Ninguno es un PN real
                }

                console.log(`   🌟 Perfil principal seleccionado: ${mainProfile.id}`);

                let extraMessages = 0;
                let extraCommands = 0;

                for (const dup of duplicateProfiles) {
                    extraMessages += dup.messages || 0;
                    extraCommands += dup.commands || 0;
                    console.log(`   🗑️ Elimiando perfil duplicado: ${dup.id} (Msgs: ${dup.messages}, Cmds: ${dup.commands})`);
                    await User.deleteOne({ _id: dup._id });
                }

                if (extraMessages > 0 || extraCommands > 0) {
                    console.log(`   ♻️ Transfiriendo ${extraMessages} mensajes y ${extraCommands} comandos al perfil de ${mainProfile.id}`);
                    await User.updateOne(
                        { id: mainProfile.id },
                        { $inc: { messages: extraMessages, commands: extraCommands } }
                    );
                    mergedCount++;
                } else {
                    console.log(`   ♻️ Duplicados eliminados sin estadisticas significativas transferidas.`);
                    mergedCount++;
                }
            }
        }

        console.log(`\n✅ Proceso completado. Se fusionaron perfiles en ${mergedCount} cuentas.`);
        process.exit(0);
    } catch (err) {
        console.error('❌ Error fatal:', err);
        process.exit(1);
    }
}

mergeDuplicateProfiles();
