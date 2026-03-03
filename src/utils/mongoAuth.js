const { BufferJSON, initAuthCreds, proto } = require('@whiskeysockets/baileys');
const logger = require('./logger');

/**
 * Adaptador de MongoDB para Baileys
 * @param {object} collection - Colección pre-instanciada
 */
async function useMongoAuthState(collection) {

    const readData = async (id) => {
        const data = await collection.findOne({ _id: id });
        if (!data) return null;

        const copy = { ...data };
        delete copy._id;

        return JSON.parse(JSON.stringify(copy), BufferJSON.reviver);
    };

    const creds = await readData('creds') || initAuthCreds();

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    const prefixedIds = ids.map(id => `${type}-${id}`);

                    const documents = await collection.find({ _id: { $in: prefixedIds } }).toArray();

                    for (const doc of documents) {
                        const originalId = doc._id.replace(`${type}-`, '');
                        const copy = { ...doc };
                        delete copy._id;

                        let value = JSON.parse(JSON.stringify(copy), BufferJSON.reviver);
                        if (type === 'app-state-sync-key' && value) {
                            value = proto.Message.AppStateSyncKeyData.fromObject(value);
                        }
                        data[originalId] = value;
                    }

                    // Asegurar que devolvemos null para los IDs no encontrados
                    ids.forEach(id => {
                        if (data[id] === undefined) data[id] = null;
                    });

                    return data;
                },
                set: async (data) => {
                    const ops = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const sId = `${category}-${id}`;
                            if (value) {
                                const payload = JSON.parse(JSON.stringify(value, BufferJSON.replacer));
                                ops.push({
                                    replaceOne: {
                                        filter: { _id: sId },
                                        replacement: { ...payload, _id: sId },
                                        upsert: true
                                    }
                                });
                            } else {
                                ops.push({
                                    deleteOne: {
                                        filter: { _id: sId }
                                    }
                                });
                            }
                        }
                    }
                    if (ops.length > 0) {
                        try {
                            await collection.bulkWrite(ops, { ordered: false });
                        } catch (e) {
                            logger.error(`Error en Auth Keys Set: ${e.message}`);
                        }
                    }
                }
            }
        },
        saveCreds: async () => {
            const payload = JSON.parse(JSON.stringify(creds, BufferJSON.replacer));
            await collection.replaceOne({ _id: 'creds' }, { ...payload, _id: 'creds' }, { upsert: true });
        }
    };
}

module.exports = useMongoAuthState;
