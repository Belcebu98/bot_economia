const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const User = require('../models/User');
const Group = require('../models/Group');
const GlobalConfig = require('../models/GlobalConfig');

const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

async function cleanup() {
    console.log('🚀 Iniciando proceso de limpieza de Base de Datos...');

    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
        console.error('❌ Error: MONGO_URI no definido en el archivo .env');
        process.exit(1);
    }

    try {
        console.log(`🌐 Intentando conectar a: ${mongoUri.replace(/:.+@/, ':****@')}`);
        await mongoose.connect(mongoUri, {
            family: 4, // Forzar IPv4 para evitar problemas de resolución
            serverSelectionTimeoutMS: 10000
        });
        console.log('✅ Conectado a MongoDB');

        // 1. Limpiar perfiles de usuario
        console.log('🧹 Limpiando colección de Usuarios (perfiles, economía, stats)...');
        const userResult = await User.deleteMany({});
        console.log(`✨ Se eliminaron ${userResult.deletedCount} perfiles de usuario.`);

        // 2. Limpiar colecciones obsoletas o de mapeo si existen
        try {
            console.log('🧹 Eliminando colecciones de mapeo obsoletas...');
            const collections = await mongoose.connection.db.listCollections().toArray();
            const collectionsToDrop = ['jidmaps', 'stats'];

            for (const coll of collections) {
                if (collectionsToDrop.includes(coll.name)) {
                    await mongoose.connection.db.collection(coll.name).drop();
                    console.log(`🗑️ Colección obsoleta '${coll.name}' eliminada.`);
                }
            }
        } catch (e) {
            console.log('ℹ️ No se encontraron colecciones obsoletas adicionales.');
        }

        // 3. Verificar persistencia de Grupos y Configuración Global
        const groupCount = await Group.countDocuments();
        const globalConfig = await GlobalConfig.findOne({ id: 'global' });

        console.log('\n📊 Estado Post-Limpieza:');
        console.log(`- Grupos conservados: ${groupCount}`);
        console.log(`- Configuración Global: ${globalConfig ? '✅ Conservada (' + globalConfig.botName + ')' : '❌ No encontrada'}`);

        console.log('\n✅ Limpieza completada exitosamente.');
        console.log('💡 Reinicia el bot para que reconstruya los perfiles de forma limpia.');

    } catch (err) {
        console.error('❌ Error fatal durante la limpieza:', err.message);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
}

cleanup();
