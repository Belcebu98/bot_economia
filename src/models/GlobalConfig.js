const mongoose = require('mongoose');

const globalConfigSchema = new mongoose.Schema({
    id: { type: String, default: 'global', unique: true },
    botName: { type: String, default: 'JaimeV2' },
    prefixes: { type: [String], default: ['!'] },
    lastSync: { type: Date, default: null },
    extraOwners: { type: [String], default: [] }
}, {
    collection: 'globalconfigs',
    timestamps: true
});

module.exports = mongoose.model('GlobalConfig', globalConfigSchema);
