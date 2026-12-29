import { normalizePlayer } from './players';

export const TEAM_SIZES = [2, 3, 4];
export const DEFAULT_SETTINGS = { teamSize: 4, streamView: false, revealMs: 500 };

const nameOf = entry => (typeof entry === 'string' ? entry : entry && typeof entry.name === 'string' ? entry.name : null);

export function normalizePlayers(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw.map(p => normalizePlayer(p)).filter(p => {
        if (!p || seen.has(p.name.toLowerCase())) return false;
        seen.add(p.name.toLowerCase());
        return true;
    });
}

export function normalizeTeams(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map(t => {
        if (!t || typeof t !== 'object') return null;
        const source = Array.isArray(t.members) ? t.members : Array.isArray(t.team) ? t.team : null;
        if (!source) return null;
        const name = typeof t.name === 'string' && t.name.trim() ? t.name.trim() : null;
        return { name, members: source.map(nameOf).filter(Boolean) };
    }).filter(Boolean);
}

export function normalizeBench(raw) {
    return Array.isArray(raw) ? raw.map(nameOf).filter(Boolean) : [];
}

export function normalizeSettings(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
        teamSize: TEAM_SIZES.includes(s.teamSize) ? s.teamSize : DEFAULT_SETTINGS.teamSize,
        streamView: typeof s.streamView === 'boolean' ? s.streamView : DEFAULT_SETTINGS.streamView,
        revealMs: Number.isFinite(s.revealMs) && s.revealMs >= 0 ? s.revealMs : DEFAULT_SETTINGS.revealMs,
    };
}

export function normalizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(h => h && typeof h.label === 'string').map(h => ({
        label: h.label,
        players: normalizePlayers(h.players),
        teams: normalizeTeams(h.teams),
        bench: normalizeBench(h.bench),
    }));
}

export function pruneTeams(teams, bench, players) {
    const names = new Set(players.map(p => p.name));
    return {
        teams: teams.map(t => ({ ...t, members: t.members.filter(n => names.has(n)) })).filter(t => t.members.length),
        bench: bench.filter(n => names.has(n)),
    };
}

export function renameInTeams(teams, bench, from, to) {
    const swap = n => (n === from ? to : n);
    return {
        teams: teams.map(t => ({ ...t, members: t.members.map(swap) })),
        bench: bench.map(swap),
    };
}

export function makeBackup({ players, teams, bench, settings }) {
    return JSON.stringify({ v: 1, players, teams, bench, settings }, null, 2);
}

export function parseBackup(text) {
    const data = JSON.parse(text);
    if (!data || data.v !== 1 || !Array.isArray(data.players)) {
        throw new Error('This is not a Team Maker backup file');
    }
    const players = normalizePlayers(data.players);
    const pruned = pruneTeams(normalizeTeams(data.teams), normalizeBench(data.bench), players);
    return { players, ...pruned, settings: normalizeSettings(data.settings) };
}
