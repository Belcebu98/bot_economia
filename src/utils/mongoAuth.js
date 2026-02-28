const { BufferJSON, initAuthCreds, proto } = require('@whiskeysockets/baileys');

/**
 * Adaptador de MongoDB para Baileys
 * @param {object} collection - Colección pre-instanciada
 */
async function useMongoAuthState(collection) {

    const writeData = async (data, id) => {
        const payload = JSON.parse(JSON.stringify(data, BufferJSON.replacer));
        await collection.replaceOne({ _id: id }, { ...payload, _id: id }, { upsert: true });
    };

    const readData = async (id) => {
        const data = await collection.findOne({ _id: id });
        if (!data) return null;

        const copy = { ...data };
        delete copy._id;

        return JSON.parse(JSON.stringify(copy), BufferJSON.reviver);
    };

    const removeData = async (id) => {
        await collection.deleteOne({ _id: id });
    };

    const creds = await readData('creds') || initAuthCreds();

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(
                        ids.map(async (id) => {
                            let value = await readData(`${type}-${id}`);
                            if (type === 'app-state-sync-key' && value) {
                                value = proto.Message.AppStateSyncKeyData.fromObject(value);
                            }
                            data[id] = value;
                        })
                    );
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const sId = `${category}-${id}`;
                            if (value) {
                                tasks.push(writeData(value, sId));
                            } else {
                                tasks.push(removeData(sId));
                            }
                        }
                    }
                    await Promise.all(tasks);
                }
            }
        },
        saveCreds: () => writeData(creds, 'creds')
    };
}

module.exports = useMongoAuthState;
