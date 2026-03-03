const mongoose = require('mongoose');

// --- Sub-esquemas para mantener todo ordenado ---
const groupSettingsSchema = new mongoose.Schema({
    antilink: { type: Boolean, default: false },
    antigp: { type: Boolean, default: false },
    antiviewonce: { type: Boolean, default: false },
    forceviewonce: { type: Boolean, default: false },
    autosticker: { type: Boolean, default: false },
    bienvenida: { type: Boolean, default: false },
    welcomeMsg: { type: String, default: '¡Bienvenido/a al grupo!' },
    maxWarns: { type: Number, default: 3 }
}, { _id: false });

// --- Esquema Principal ---
const groupSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true }, // JID del grupo (@g.us)
    name: { type: String, default: 'Grupo' },
    description: { type: String, default: '' },

    // Configuraciones se mantienen en el root pero validadas
    botEnabled: { type: Boolean, default: true },
    antilink: { type: Boolean, default: false },
    antigp: { type: Boolean, default: false },
    antiviewonce: { type: Boolean, default: false },
    forceviewonce: { type: Boolean, default: false },
    autosticker: { type: Boolean, default: false },
    bienvenida: { type: Boolean, default: false },
    welcomeMsg: { type: String, default: '¡Bienvenido/a al grupo!' },
    maxWarns: { type: Number, default: 3 },

    // Sistema de Moderación (¡ESTABAN FALTANDO DEL MODELO ANTES Y NO SE GUARDABAN EN DB!)
    mutedUsers: { type: [String], default: [] },
    bannedUsers: { type: [String], default: [] },
    warns: { type: Map, of: Number, default: () => new Map() }
}, {
    collection: 'groups',
    timestamps: true
});

module.exports = mongoose.model('Group', groupSchema);
