const config = require('../config/index');
const { resolveJid } = require('./db');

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

        const { resolveJid } = require('./db');
        const rawId = jid.toString();
        const resolved = resolveJid(rawId);
        
        // Limpiar para comparación de números
        const cleanResolved = (resolved || "").split('@')[0].split(':')[0].replace(/\D/g, '');
        const cleanRaw = rawId.split('@')[0].split(':')[0].replace(/\D/g, '');

        // Cargar owners del .env y config
        const envOwners = (process.env.OWNER_NUMBER || "").split(',')
            .map(n => n.trim().replace(/\D/g, ''))
            .filter(Boolean);
        
        const configOwners = (config.owners || [])
            .map(o => o.toString().replace(/\D/g, ''))
            .filter(Boolean);

        const allOwnersList = [...envOwners, ...configOwners];
        const isMatch = allOwnersList.some(owner => owner === cleanResolved || owner === cleanRaw);

        if (isMatch) return true;

        // Cargar extraOwners de la base de datos
        try {
            const { getGlobalConfig } = require('./db');
            const globalConf = getGlobalConfig();
            const extraOwners = globalConf.extraOwners || [];

            for (const owner of extraOwners) {
                const ownerClean = owner.split('@')[0].split(':')[0].replace(/\D/g, '');
                if (ownerClean === clean) return true;
            }
        } catch (e) {
            // Si hay error cargando de la BD, continuar sin extraOwners
        }

        return false;
    },

    /**
     * Verifica si un usuario es administrador del grupo.
     */
    isAdmin: (participants, jid) => {
        if (!jid) return false;
        if (permission.isOwner(jid)) return true; // Owners son admins universales

        const resolved = resolveJid(jid);

        // Búsqueda robusta: Comparamos JID crudo, LID crudo y JIDs resueltos
        const found = participants.find(p => {
            const pId = p.id || p.jid;
            const pLid = p.lid;
            return (
                pId === jid || pLid === jid ||
                pId === resolved || pLid === resolved ||
                (pId && resolveJid(pId) === resolved) ||
                (pLid && resolveJid(pLid) === resolved)
            );
        });

        if (!found) return false;

        const adminStatus = found.admin || found.isAdmin || found.is_admin || found.ismadmin;
        return adminStatus === 'admin' || adminStatus === 'superadmin' || adminStatus === true;
    }
};

module.exports = permission;
