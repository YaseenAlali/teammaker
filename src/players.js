export function calculateWeight(tier, rating, numTiers = 4, numRatings = 4, weightPerTier = 20, weightPerRating = 5) {
    const tierWeight = numTiers + 1 - tier;
    const ratingWeight = numRatings + 1 - rating;
    return tierWeight * weightPerTier + ratingWeight * weightPerRating;
}

export function sortByWeight(players) {
    return [...players].sort((a, b) =>
        calculateWeight(b.tier, b.rating) - calculateWeight(a.tier, a.rating)
        || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
}

const level = value => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
};

export function normalizePlayer(raw, ratedByDefault = false) {
    if (!raw || typeof raw !== 'object') return null;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const tier = level(raw.tier);
    const rating = level(raw.rating);
    if (!name || tier === null || rating === null) return null;
    const player = { name, tier, rating, rated: typeof raw.rated === 'boolean' ? raw.rated : ratedByDefault };
    const realName = typeof raw.realName === 'string' ? raw.realName.trim() : '';
    if (realName) player.realName = realName;
    return player;
}

export const playerLabel = p => (p.realName ? `${p.name} (${p.realName})` : p.name);

export function parsePlayers(text, existingNames = []) {
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        return { players: [], errors: ['Not valid JSON: ' + e.message] };
    }
    if (!Array.isArray(data)) data = [data];

    const taken = new Set(existingNames.map(n => n.toLowerCase()));
    const players = [];
    const errors = [];
    data.forEach((raw, i) => {
        const player = normalizePlayer(raw);
        if (!player) {
            errors.push(`Entry ${i + 1}: needs a name, and tier and rating from 1 to 4`);
        } else if (taken.has(player.name.toLowerCase())) {
            errors.push(`Entry ${i + 1}: "${player.name}" is already in the list`);
        } else {
            taken.add(player.name.toLowerCase());
            players.push(player);
        }
    });
    return { players, errors };
}
