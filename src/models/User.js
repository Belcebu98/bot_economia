const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true }, // Clean Number (PN)
    phone: { type: String }, // JID Completo (ej: 346... @s.whatsapp.net)
    numero: { type: String }, // Número limpio para Frontend (solo dígitos)
    lid: { type: String, default: null }, // WhatsApp LID (Identidad protegida)
    name: { type: String, default: 'Usuario' },
    isGlobalBanned: { type: Boolean, default: false },
    isGlobalMuted: { type: Boolean, default: false },
    isAdmin: { type: Boolean, default: false },
    isPremium: { type: Boolean, default: false },

    // Perfil
    bio: { type: String, default: 'Bot - Jaime User' },
    gender: { type: String, enum: ['m', 'f', 'u'], default: 'u' }, // m: male, f: female, u: unknown
    role: { type: String, default: 'Usuario' },

    messages: { type: Number, default: 0 },
    commands: { type: Number, default: 0 },
    lastSeen: { type: Date, default: Date.now },

    // Estadísticas por Grupo
    groupStats: {
        type: Map,
        of: {
            messages: { type: Number, default: 0 },
            commands: { type: Number, default: 0 },
            lastSeen: { type: Date, default: Date.now }
        },
        default: {}
    },

    // Sistema de Economía (RPG)
    economy: {
        wallet: { type: Number, default: 0 },
        bank: { type: Number, default: 0 },
        gems: { type: Number, default: 0 },
        xp: { type: Number, default: 0 },
        level: { type: Number, default: 1 }
    },

    // Cooldowns de Comandos Activos
    cooldowns: {
        lastDaily: { type: Date, default: null },
        lastWeekly: { type: Date, default: null },
        lastWork: { type: Date, default: null }
    }
}, {
    collection: 'users',
    timestamps: true
});

module.exports = mongoose.model('User', userSchema);
