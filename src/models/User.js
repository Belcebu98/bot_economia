const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true }, // Clean Number (PN)
    name: { type: String, default: 'Usuario' },
    isGlobalBanned: { type: Boolean, default: false },
    isGlobalMuted: { type: Boolean, default: false },
    isAdmin: { type: Boolean, default: false },
    isPremium: { type: Boolean, default: false },

    messages: { type: Number, default: 0 },
    commands: { type: Number, default: 0 },
    lastSeen: { type: Date, default: Date.now },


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
