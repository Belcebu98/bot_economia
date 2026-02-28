const mongoose = require('mongoose');

const jidMapSchema = new mongoose.Schema({
    lid: { type: String, required: true, unique: true }, // Identidad protegida (@lid)
    pn: { type: String, required: true }, // Número real (@s.whatsapp.net)
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('JidMap', jidMapSchema);
