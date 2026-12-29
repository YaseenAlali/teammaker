import { normalizePlayer } from './players';

const toBase64Url = text => btoa(unescape(encodeURIComponent(text)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64Url = code => decodeURIComponent(escape(atob(
    code.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (code.length % 4)) % 4)
)));

const packPlayer = p => [p.name, p.realName || '', p.weight];

const unpackPlayer = entry => {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !Number.isFinite(entry[2])) throw new Error('bad player');
    const player = { name: entry[0], weight: entry[2] };
    if (typeof entry[1] === 'string' && entry[1]) player.realName = entry[1];
    return player;
};

const packListPlayer = p => [p.name, p.realName || '', p.tier, p.rating, p.rated ? 1 : 0];

const unpackListPlayer = entry => {
    const player = Array.isArray(entry)
        && normalizePlayer({ name: entry[0], realName: entry[1], tier: entry[2], rating: entry[3], rated: entry[4] === 1 });
    if (!player) throw new Error('bad player');
    return player;
};

export function encodeShare({ teamSize, teams, bench, players = [] }) {
    const data = teams.length
        ? { v: 1, size: teamSize, teams: teams.map(t => ({ name: t.title, players: t.members.map(packPlayer) })), bench: bench.map(packPlayer) }
        : { v: 1, size: teamSize, teams: [], bench: [], players: players.map(packListPlayer) };
    return toBase64Url(JSON.stringify(data));
}

export function shareLink(data) {
    const { origin, pathname } = window.location;
    return `${origin}${pathname}#t=${encodeShare(data)}`;
}

export function decodeShare(hash) {
    if (!hash || !hash.startsWith('#t=')) return null;
    try {
        const data = JSON.parse(fromBase64Url(hash.slice(3)));
        if (!data || data.v !== 1 || !Array.isArray(data.teams)) throw new Error('bad link');
        return {
            teamSize: data.size,
            teams: data.teams.map(t => {
                if (!t || typeof t.name !== 'string' || !Array.isArray(t.players)) throw new Error('bad team');
                return { title: t.name, members: t.players.map(unpackPlayer) };
            }),
            bench: Array.isArray(data.bench) ? data.bench.map(unpackPlayer) : [],
            players: Array.isArray(data.players) ? data.players.map(unpackListPlayer) : [],
        };
    } catch {
        return { error: true };
    }
}
