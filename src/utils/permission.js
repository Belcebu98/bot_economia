const config = require('../config/index');
const { resolveJid } = require('./resolver');

/**
 * Utilidades de Permisos y Rangos
 * Encargado de verificar si un usuario es Admin, Owner o Supreme.
 */

const permission = {
    /**
     * Verifica si un JID pertenece a un Owner configurado o es el propio bot.
     */
    isOwner: (jid) => {
        if (!jid) return false;

        // El bot siempre es "dueño" de sus propias acciones
        if (typeof jid === 'object' && (jid.fromMe || jid.key?.fromMe)) return true;

        const { resolveJid } = require('./resolver');
        const resolved = resolveJid(jid);
        const clean = resolved.split('@')[0].split(':')[0].replace(/\D/g, '');

        // Cargar owners del .env y config
        const envOwners = (process.env.OWNER_NUMBER || "").split(',').map(n => n.trim().replace(/\D/g, ''));
        const configOwners = (config.owners || []).map(o => o.toString().replace(/\D/g, ''));

        const allOwners = new Set([...envOwners, ...configOwners]);

        return allOwners.has(clean);
    },

    /**
     * Verifica si un usuario es administrador del grupo.
     */
    isAdmin: (participants, jid) => {
        if (!jid) return false;
        if (permission.isOwner(jid)) return true; // Owners son admins universales

        const resolved = resolveJid(jid);
        const found = participants.find(p => (p.id === resolved || p.lid === resolved || p.jid === resolved));

        if (!found) return false;

        const adminStatus = found.admin || found.isAdmin || found.is_admin;
        return adminStatus === 'admin' || adminStatus === 'superadmin' || adminStatus === true;
    }
};

module.exports = permission;
