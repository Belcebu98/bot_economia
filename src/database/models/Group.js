const Database = require('better-sqlite3');
const path = require('path');
const logger = require('../../utils/logger');

const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
const db = new Database(dbPath);

const Group = {
    init() {
        db.exec(`
            CREATE TABLE IF NOT EXISTS groups_v2 (
                id TEXT PRIMARY KEY,
                name TEXT,
                description TEXT,
                antigp BOOLEAN DEFAULT 0,
                antilink BOOLEAN DEFAULT 0,
                antiviewonce BOOLEAN DEFAULT 0,
                forceviewonce BOOLEAN DEFAULT 0,
                botEnabled BOOLEAN DEFAULT 1,
                onlyAdmins BOOLEAN DEFAULT 0,
                maxWarns INTEGER DEFAULT 3,
                mutedUsers TEXT,
                warns TEXT
            );
            CREATE TABLE IF NOT EXISTS group_stats (
                groupId TEXT,
                date TEXT,
                messages INTEGER DEFAULT 0,
                commands INTEGER DEFAULT 0,
                PRIMARY KEY (groupId, date)
            )
        `);
    },

    get(jid) {
        try {
            const row = db.prepare('SELECT * FROM groups_v2 WHERE id = ?').get(jid);
            if (!row) return null;

            return {
                id: row.id,
                name: row.name,
                description: row.description || '',
                antigp: Boolean(row.antigp),
                antilink: Boolean(row.antilink),
                antiviewonce: Boolean(row.antiviewonce),
                forceviewonce: Boolean(row.forceviewonce),
                botEnabled: Boolean(row.botEnabled),
                onlyAdmins: Boolean(row.onlyAdmins),
                maxWarns: row.maxWarns,
                mutedUsers: JSON.parse(row.mutedUsers || '[]'),
                warns: JSON.parse(row.warns || '{}')
            };
        } catch (e) {
            logger.error(`[Model Group] Error get: ${e.message}`);
            return null;
        }
    },

    getAll() {
        try {
            const rows = db.prepare('SELECT * FROM groups_v2').all();
            return rows.map(row => ({
                id: row.id,
                name: row.name,
                description: row.description || '',
                antigp: Boolean(row.antigp),
                antilink: Boolean(row.antilink),
                antiviewonce: Boolean(row.antiviewonce),
                forceviewonce: Boolean(row.forceviewonce),
                botEnabled: Boolean(row.botEnabled),
                onlyAdmins: Boolean(row.onlyAdmins),
                maxWarns: row.maxWarns,
                mutedUsers: JSON.parse(row.mutedUsers || '[]'),
                warns: JSON.parse(row.warns || '{}')
            }));
        } catch (e) {
            logger.error(`[Model Group] Error getAll: ${e.message}`);
            return [];
        }
    },

    upsert(g) {
        const stmt = db.prepare(`
            INSERT OR REPLACE INTO groups_v2 (id, name, description, antigp, antilink, antiviewonce, forceviewonce, botEnabled, onlyAdmins, maxWarns, mutedUsers, warns)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        return stmt.run(
            g.id,
            g.name || 'Grupo',
            g.description || '',
            g.antigp ? 1 : 0,
            g.antilink ? 1 : 0,
            g.antiviewonce ? 1 : 0,
            g.forceviewonce ? 1 : 0,
            g.botEnabled ? 1 : 0,
            g.onlyAdmins ? 1 : 0,
            g.maxWarns || 3,
            JSON.stringify(g.mutedUsers || []),
            JSON.stringify(g.warns || {})
        );
    }
};

module.exports = Group;
