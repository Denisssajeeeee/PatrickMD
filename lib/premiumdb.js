import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DB_DIR = path.join(ROOT_DIR, 'database');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const dbPath = path.join(DB_DIR, 'user_premium.json');
const tempPath = `${dbPath}.tmp`;

let premiumUsers = {};

try {
    if (fs.existsSync(dbPath)) {
        const raw = fs.readFileSync(dbPath, 'utf8').trim();
        if (raw) {
            premiumUsers = JSON.parse(raw);
        }
    }
} catch (error) {
    console.error('[PremiumDB] Gagal memuat user_premium.json:', error.message);
    premiumUsers = {};
}

const save = () => {
    try {
        fs.writeFileSync(tempPath, JSON.stringify(premiumUsers, null, 2));
        fs.renameSync(tempPath, dbPath);
    } catch (error) {
        console.error('[PremiumDB] Gagal menyimpan user_premium.json:', error.message);
        try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
    }
};

/**
 * Cek apakah jid masih premium (belum expired)
 * @param {string} jid
 * @returns {boolean}
 */
export const isPremium = (jid) => {
    if (!jid) return false;
    const expired = premiumUsers[jid];
    if (!expired) return false;
    if (typeof expired === 'object' && expired.expired) {
        return expired.expired > Date.now();
    }
    // format lama: langsung timestamp number
    if (typeof expired === 'number') {
        return expired > Date.now();
    }
    return false;
};

/**
 * Ambil data premium user
 * @param {string} jid
 * @returns {object|null}
 */
export const getPremium = (jid) => {
    if (!jid) return null;
    const data = premiumUsers[jid];
    if (!data) return null;
    if (typeof data === 'number') {
        return { expired: data };
    }
    return data;
};

/**
 * Set / perpanjang premium user
 * @param {string} jid
 * @param {number} expiredTimestamp
 * @param {object} extra - opsional { name, addedBy, ... }
 */
export const setPremium = (jid, expiredTimestamp, extra = {}) => {
    if (!jid || !expiredTimestamp) return false;
    try {
        const current = premiumUsers[jid];
        const base = (typeof current === 'object' && current) ? { ...current } : {};
        premiumUsers[jid] = {
            ...base,
            ...extra,
            expired: expiredTimestamp,
            updatedAt: new Date().toISOString()
        };
        save();
        return true;
    } catch {
        return false;
    }
};

/**
 * Hapus status premium
 * @param {string} jid
 */
export const delPremium = (jid) => {
    if (!jid || !premiumUsers[jid]) return false;
    try {
        delete premiumUsers[jid];
        save();
        return true;
    } catch {
        return false;
    }
};

/**
 * Semua user premium
 */
export const getAllPremium = () => premiumUsers;

/**
 * Migrasi data lama dari global.db.premium (jika ada) ke user_premium.json
 */
export const migrateFromMainDb = () => {
    try {
        if (global.db && global.db.premium && typeof global.db.premium === 'object') {
            let changed = false;
            for (const [jid, expired] of Object.entries(global.db.premium)) {
                if (!premiumUsers[jid] && expired) {
                    premiumUsers[jid] = {
                        expired: typeof expired === 'number' ? expired : (expired.expired || 0),
                        migratedAt: new Date().toISOString()
                    };
                    changed = true;
                }
            }
            if (changed) {
                save();
                delete global.db.premium;
                console.log('[PremiumDB] Migrasi data premium dari main_db berhasil.');
            }
        }
    } catch (e) {
        console.error('[PremiumDB] Migrasi gagal:', e.message);
    }
};
