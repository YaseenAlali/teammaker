export function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const spreadOf = totals => Math.max(...totals) - Math.min(...totals);

function teamSizes(n, teamSize) {
    const k = Math.ceil(n / teamSize);
    const base = Math.floor(n / k);
    const extra = n % k;
    return Array.from({ length: k }, (_, i) => (i < extra ? base + 1 : base));
}

function quickSplit(weights, sizes) {
    const teams = sizes.map(() => ({ items: [], total: 0 }));
    for (const w of [...weights].sort((a, b) => b - a)) {
        let best = null;
        teams.forEach((t, i) => {
            if (t.items.length < sizes[i] && (!best || t.total < best.total)) best = t;
        });
        best.items.push(w);
        best.total += w;
    }
    const score = () => {
        const totals = teams.map(t => t.total);
        return [spreadOf(totals), totals.reduce((s, x) => s + x * x, 0)];
    };
    let improved = true;
    while (improved) {
        improved = false;
        const [s0, q0] = score();
        outer:
        for (let a = 0; a < teams.length; a++) {
            for (let b = a + 1; b < teams.length; b++) {
                for (let i = 0; i < teams[a].items.length; i++) {
                    for (let j = 0; j < teams[b].items.length; j++) {
                        const d = teams[a].items[i] - teams[b].items[j];
                        if (!d) continue;
                        teams[a].total -= d;
                        teams[b].total += d;
                        const [s, q] = score();
                        if (s < s0 || (s === s0 && q < q0)) {
                            [teams[a].items[i], teams[b].items[j]] = [teams[b].items[j], teams[a].items[i]];
                            improved = true;
                            break outer;
                        }
                        teams[a].total += d;
                        teams[b].total -= d;
                    }
                }
            }
        }
    }
    return teams.map(t => t.items);
}

const TIMEOUT = Symbol('timeout');

function exactSplit(vals, counts, sizes, total, limit, step, deadline) {
    const k = sizes.length;
    const big = Math.max(...sizes);
    const small = Math.min(...sizes);
    const bigTeams = sizes.filter(s => s === big).length;
    const avg = total / k;
    let calls = 0;

    function feasible(lo, hi) {
        const c = [...counts];
        const failed = new Set();
        const out = [];

        function fill(bigLeft, smallLeft) {
            if (++calls % 2048 === 0 && Date.now() > deadline) throw TIMEOUT;
            const first = c.findIndex(x => x > 0);
            if (first === -1) return true;
            const key = c.join(',') + '|' + bigLeft;
            if (failed.has(key)) return false;

            const sizeOptions = [];
            if (bigLeft > 0) sizeOptions.push(big);
            if (smallLeft > 0 && small !== big) sizeOptions.push(small);
            for (const size of sizeOptions) {
                c[first]--;
                const team = [vals[first]];
                const pick = (from, left, sum) => {
                    if (left === 0) {
                        if (sum < lo || sum > hi) return false;
                        out.push([...team]);
                        const ok = size === big ? fill(bigLeft - 1, smallLeft) : fill(bigLeft, smallLeft - 1);
                        if (!ok) out.pop();
                        return ok;
                    }
                    for (let j = from; j < vals.length; j++) {
                        if (!c[j]) continue;
                        if (sum + left * vals[j] < lo) break;
                        if (sum + vals[j] + (left - 1) * vals[vals.length - 1] > hi) continue;
                        c[j]--;
                        team.push(vals[j]);
                        if (pick(j, left - 1, sum + vals[j])) return true;
                        team.pop();
                        c[j]++;
                    }
                    return false;
                };
                const ok = pick(first, size - 1, vals[first]);
                c[first]++;
                if (ok) return true;
            }
            failed.add(key);
            return false;
        }

        return fill(bigTeams, k - bigTeams) ? out : null;
    }

    let best = null;
    try {
        for (let d = limit - step; d >= 0; d -= step) {
            let found = null;
            for (let lo = Math.ceil((avg - d) / step) * step; lo <= avg && !found; lo += step) {
                found = feasible(lo, lo + d);
            }
            if (!found) break;
            best = found;
        }
    } catch (e) {
        if (e !== TIMEOUT) throw e;
        return { teams: best, timedOut: true };
    }
    return { teams: best, timedOut: false };
}

export function balanceTeams(allPlayers, teamSize, weightOf, timeLimitMs = 200) {
    const shuffled = shuffle([...allPlayers]);
    const benchCount = allPlayers.length % teamSize;
    const bench = shuffled.slice(0, benchCount).map(p => ({ ...p, weight: weightOf(p) }));
    const players = shuffled.slice(benchCount);
    if (!players.length) return { teams: [], bench, gap: 0, optimal: true };
    const sizes = teamSizes(players.length, teamSize);

    const groups = new Map();
    for (const p of players) {
        const weight = weightOf(p);
        if (!groups.has(weight)) groups.set(weight, []);
        groups.get(weight).push({ ...p, weight });
    }
    groups.forEach(shuffle);
    const vals = [...groups.keys()].sort((a, b) => b - a);
    const counts = vals.map(v => groups.get(v).length);
    const weights = players.map(weightOf);
    const total = weights.reduce((s, w) => s + w, 0);
    const step = vals.reduce(gcd, 0) || 1;

    const quick = quickSplit(weights, sizes);
    const quickGap = spreadOf(quick.map(t => t.reduce((s, w) => s + w, 0)));
    const deadline = Date.now() + timeLimitMs;
    const { teams: exact, timedOut } = quickGap > 0
        ? exactSplit(vals, counts, sizes, total, quickGap, step, deadline)
        : { teams: null, timedOut: false };
    const chosen = exact || quick;

    const teams = shuffle(chosen.map(team => team.map(w => groups.get(w).pop())));
    const gap = spreadOf(teams.map(t => t.reduce((s, p) => s + p.weight, 0)));
    return { teams, bench, gap, optimal: !timedOut };
}
