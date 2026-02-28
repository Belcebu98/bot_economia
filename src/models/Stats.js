const mongoose = require('mongoose');

const statsSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true }, // Clean Number (PN)
    messages: { type: Number, default: 0 },
    commands: { type: Number, default: 0 },
    lastSeen: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Stats', statsSchema);
