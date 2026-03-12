import Database from 'better-sqlite3';
import path from 'path';
import { execSync } from 'child_process';

// Get the correct path for database
const isVPS = process.cwd().includes('botwhatsapp');
const baseDir = isVPS ? '/home/botwhatsapp' : path.join(process.cwd(), '..');
const dbPath = path.join(baseDir, 'src', 'database', 'database.db');

export function getSystemMetrics() {
    let cpu = 0, mem = 0, status = '🔴 Offline';
    let color = 0xFF0000;
    try {
        const pm2_out = execSync('pm2 jlist 2>/dev/null || echo "[]"', { encoding: 'utf8', timeout: 3000 });
        const pm2_data = JSON.parse(pm2_out);
        const bot = pm2_data.find((p: any) => p.name === 'bot-wa');
        if (bot) {
            cpu = bot.monit?.cpu || 0;
            mem = Math.round((bot.monit?.memory || 0) / 1048576);
            if (bot.pm2_env?.status === 'online') {
                status = '🟢 Online';
                color = 0x00FF00;
            }
        }
    } catch (e) { }
    return { cpu, mem, status, color };
}

export function fetchStats() {
    let db;
    try {
        db = new Database(dbPath, { readonly: true });
        const usersObj = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2').get() as { count: number };
        const users = usersObj ? usersObj.count : 0;

        const groupsObj = db.prepare('SELECT COUNT(*) as count FROM groups_v2').get() as { count: number };
        const groups = groupsObj ? groupsObj.count : 0;

        const bansObj = db.prepare('SELECT COUNT(*) as count FROM users_v2 WHERE ban = 1').get() as { count: number };
        const bans = bansObj ? bansObj.count : 0;

        const warnsObj = db.prepare('SELECT COALESCE(SUM(warn),0) as total FROM users_v2').get() as { total: number };
        const warns = warnsObj ? warnsObj.total : 0;

        // --- Nuevas estadísticas de Economía ---
        const economyObj = db.prepare('SELECT SUM(wallet) as totalWallet, SUM(bank) as totalBank FROM users_v2').get() as { totalWallet: number, totalBank: number };
        const totalWallet = economyObj ? (economyObj.totalWallet || 0) : 0;
        const totalBank = economyObj ? (economyObj.totalBank || 0) : 0;

        // --- Nueva estadística de Caché ---
        let cacheCount = 0;
        try {
            const cacheObj = db.prepare('SELECT COUNT(*) as count FROM media_cache').get() as { count: number };
            cacheCount = cacheObj ? cacheObj.count : 0;
        } catch (e) { }

        let mutedCount = 0;
        try {
            const gList = db.prepare('SELECT mutedUsers FROM groups_v2 WHERE mutedUsers IS NOT NULL').all() as { mutedUsers: string }[];
            const mSet = new Set();
            gList.forEach(row => {
                try { JSON.parse(row.mutedUsers || '[]').forEach((j: string) => mSet.add(j)); } catch (e) { }
            });
            mutedCount = mSet.size;
        } catch (e) { }

        db.close();
        return { users, groups, bans, warns, totalWallet, totalBank, cacheCount, mutedCount };
    } catch (err) {
        if (db) db.close();
        return null;
    }
}

export function fetchList(type: string) {
    let db;
    try {
        db = new Database(dbPath, { readonly: true });
        let res: any[] = [];
        if (type === 'bans') {
            res = db.prepare('SELECT jid, name FROM users_v2 WHERE ban = 1 ORDER BY jid DESC LIMIT 15').all();
        } else if (type === 'warns') {
            res = db.prepare('SELECT jid, name, warn FROM users_v2 WHERE warn > 0 ORDER BY warn DESC LIMIT 15').all();
        } else if (type === 'groups') {
            res = db.prepare('SELECT id, name FROM groups_v2 ORDER BY name ASC LIMIT 20').all();
        }
        db.close();
        return res;
    } catch (err) {
        if (db) db.close();
        return [];
    }
}
