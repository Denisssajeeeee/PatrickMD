import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DB_DIR = path.join(ROOT_DIR, 'database');

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const dbPath = path.join(DB_DIR, 'blacklist.json');
const tempPath = `${dbPath}.tmp`;

let blacklist = {};

const norm = (jid) => {
    if (!jid) return '';
    const s = String(jid).trim();
    return s;
};

const digits = (jid) => String(jid || '').replace(/\D/g, '');

export const initBlacklist = () => {
    try {
        if (fs.existsSync(dbPath)) {
            const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                blacklist = parsed;
            }
        } else {
            saveBlacklist();
        }
    } catch (_) {}
    global.blacklist = blacklist;
};

export const saveBlacklist = () => {
    try {
        fs.writeFileSync(tempPath, JSON.stringify(blacklist, null, 2));
        fs.renameSync(tempPath, dbPath);
    } catch (_) {
        try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
    }
};

export const isBlacklisted = (jid) => {
    if (!jid) return false;
    const full = norm(jid);
    if (blacklist[full]) return true;
    // match tanpa device suffix 123:xx@
    const bare = full.replace(/:\d+@/, '@');
    if (bare !== full && blacklist[bare]) return true;
    const d = digits(full);
    if (d.length >= 8) {
        for (const key of Object.keys(blacklist)) {
            if (digits(key) === d) return true;
        }
    }
    return false;
};

export const addBlacklist = (jid, by = null) => {
    if (!jid) return false;
    blacklist[norm(jid)] = {
        addedAt: Date.now(),
        addedBy: by || null
    };
    saveBlacklist();
    return true;
};

export const removeBlacklist = (jid) => {
    if (!jid) return false;
    const full = norm(jid);
    let removed = false;
    if (blacklist[full]) {
        delete blacklist[full];
        removed = true;
    }
    const d = digits(full);
    for (const key of Object.keys(blacklist)) {
        if (key === full) continue;
        if (digits(key) === d && d.length >= 8) {
            delete blacklist[key];
            removed = true;
        }
    }
    if (removed) saveBlacklist();
    return removed;
};

export const getBlacklist = () => blacklist;

initBlacklist();
