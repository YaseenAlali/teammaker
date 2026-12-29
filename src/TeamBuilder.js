import React, { useState, useEffect, useRef, useMemo } from 'react';
import { balanceTeams, shuffle } from './balance';
import { calculateWeight, playerLabel, sortByWeight } from './players';
import { TEAM_SIZES } from './state';
import { shareLink } from './share';

export const teamColor = (index, dark = false) => `hsl(${Math.round(index * 137.508) % 360}, 70%, ${dark ? 62 : 38}%)`;

const sumOf = members => members.reduce((s, m) => s + m.weight, 0);

function captainOf(members) {
    return members.reduce((best, m) => (!best || m.weight > best.weight ? m : best), null);
}

function toggleFullscreen() {
    if (document.fullscreenElement) {
        document.exitFullscreen?.();
    } else {
        document.documentElement.requestFullscreen?.();
    }
}

function PlayerName({ player }) {
    return (
        <span className="player-name">
            {player.name}
            {player.realName && <span className="real-name"> ({player.realName})</span>}
        </span>
    );
}

function TeamCard({ index, team, title, dark, barPct, selectedName, onPlayerClick, onTitleSave }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const captain = captainOf(team.members);
    const total = sumOf(team.members);
    const avg = team.members.length ? Math.round(total / team.members.length) : 0;
    const color = teamColor(index, dark);

    const save = () => {
        setEditing(false);
        onTitleSave(draft.trim());
    };

    return (
        <div className="team" style={{ border: `3px solid ${color}` }}>
            {editing ? (
                <input
                    autoFocus
                    aria-label={`Name for ${title}`}
                    className="team-title-input"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={save}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') save();
                        if (e.key === 'Escape') setEditing(false);
                    }}
                />
            ) : (
                <h3
                    style={{ color }}
                    title={onTitleSave ? 'Click to rename the team' : undefined}
                    onClick={onTitleSave ? () => { setDraft(title); setEditing(true); } : undefined}
                >
                    {title}
                </h3>
            )}
            <ul>
                {team.members.map(m => (
                    <li
                        key={m.name}
                        className={m.name === selectedName ? 'selected' : undefined}
                        onClick={onPlayerClick ? () => onPlayerClick(m.name) : undefined}
                        style={m === captain ? { color, fontWeight: 'bold' } : undefined}
                    >
                        <PlayerName player={m} />
                        <span className="weight">{m.weight}</span>
                    </li>
                ))}
            </ul>
            <p className="team-footer">Total {total} · Avg {avg}</p>
            <div className="strength" aria-label={`Strength ${Math.round(barPct)}%`}>
                <div style={{ width: `${barPct}%`, background: color }} />
            </div>
        </div>
    );
}

export function resolveTeams(teams, players, revealed) {
    const byName = new Map(players.map(p => [p.name, p]));
    return teams.map(t => {
        const members = t.members
            .filter(n => !revealed || revealed.has(n))
            .map(n => {
                const p = byName.get(n);
                const m = { name: n, weight: p ? calculateWeight(p.tier, p.rating) : 0 };
                if (p && p.realName) m.realName = p.realName;
                return m;
            });
        const captain = captainOf(members);
        return { ...t, members, title: t.name || (captain ? `Team ${captain.name}` : 'Team') };
    });
}

function TeamsGrid({ teams, dark, selectedName, onPlayerClick, onTitleSave }) {
    const totals = teams.map(t => sumOf(t.members));
    const max = Math.max(...totals);
    const min = Math.min(...totals);
    const barPct = total => (max === min ? 100 : 30 + (70 * (total - min)) / (max - min));
    return (
        <div className="teams">
            {teams.map((team, index) => (
                <TeamCard
                    key={index}
                    index={index}
                    team={team}
                    title={team.title}
                    dark={dark}
                    barPct={barPct(totals[index])}
                    selectedName={selectedName && selectedName.teamIndex === index ? selectedName.name : null}
                    onPlayerClick={onPlayerClick && (name => onPlayerClick(index, name))}
                    onTitleSave={onTitleSave && (name => onTitleSave(index, name))}
                />
            ))}
        </div>
    );
}

function Bench({ bench }) {
    if (!bench.length) return null;
    return (
        <p className="bench">
            <strong>Sitting out ({bench.length}):</strong> {bench.map(playerLabel).join(', ')}
        </p>
    );
}

export function teamsAsText(teams, bench) {
    const line = m => `${playerLabel(m)} ${m.weight}`;
    const lines = teams.map(t => `${t.title} (${sumOf(t.members)}): ${t.members.map(line).join(', ')}`);
    if (bench.length) lines.push(`Sitting out: ${bench.map(line).join(', ')}`);
    return lines.join('\n');
}

function SharedPlayers({ players }) {
    return (
        <ul className="shared-players">
            {sortByWeight(players).map(p => (
                <li key={p.name}>
                    <PlayerName player={p} />
                    <span className="level">T{p.tier} R{p.rating}</span>
                    {!p.rated && <span className="unrated">not rated</span>}
                    <span className="weight">{calculateWeight(p.tier, p.rating)}</span>
                </li>
            ))}
        </ul>
    );
}

export function SharedView({ shared, onExit, onUsePlayers }) {
    if (!shared.teams.length) {
        return (
            <div className="app stream shared">
                <div className="builder">
                    <div className="notice">
                        Shared player list (read-only) · {shared.players.length} players
                        <button onClick={() => onUsePlayers(shared.players)} disabled={!shared.players.length}>
                            Use these players in my editor
                        </button>
                        <button onClick={onExit}>Open my own editor</button>
                        <button onClick={toggleFullscreen}>Fullscreen</button>
                    </div>
                    <SharedPlayers players={shared.players} />
                </div>
            </div>
        );
    }
    return (
        <div className="app stream shared">
            <div className="builder">
                <div className="notice">
                    Shared teams (read-only)
                    <button onClick={onExit}>Open my own editor</button>
                    <button onClick={toggleFullscreen}>Fullscreen</button>
                </div>
                <Bench bench={shared.bench} />
                <TeamsGrid teams={shared.teams} dark />
            </div>
        </div>
    );
}

function TeamBuilder({
    players, teams, bench, settings, onSettings, building, setBuilding,
    onCommit, undoLabel, onUndo, showPlayerList, onTogglePlayerList,
}) {
    const [reveal, setReveal] = useState(null);
    const [paused, setPaused] = useState(false);
    const [result, setResult] = useState(null);
    const [selected, setSelected] = useState(null);
    const [output, setOutput] = useState(null);
    const pausedRef = useRef(false);
    const intervalRef = useRef();
    const dark = settings.streamView;

    useEffect(() => {
        pausedRef.current = paused;
    }, [paused]);

    useEffect(() => () => clearInterval(intervalRef.current), []);

    useEffect(() => {
        if (reveal && reveal.count >= reveal.order.length) {
            clearInterval(intervalRef.current);
            setReveal(null);
            setBuilding(false);
        }
    }, [reveal, setBuilding]);

    const revealed = useMemo(() => (reveal ? new Set(reveal.order.slice(0, reveal.count)) : null), [reveal]);
    const shown = useMemo(() => resolveTeams(teams, players, revealed), [teams, players, revealed]);
    const benchShown = useMemo(() => resolveTeams([{ members: bench }], players)[0].members, [bench, players]);

    const start = () => {
        if (teams.length && !window.confirm('Replace the current teams?')) return;
        const { teams: finalTeams, bench: out, gap, optimal } = balanceTeams(
            players, settings.teamSize, p => calculateWeight(p.tier, p.rating)
        );
        const teamOf = new Map();
        finalTeams.forEach((t, i) => t.forEach(p => teamOf.set(p.name, i)));
        const order = shuffle(finalTeams.flat()).sort((a, b) => b.weight - a.weight).map(p => p.name);
        const nextTeams = finalTeams.map((_, i) => ({ name: null, members: order.filter(n => teamOf.get(n) === i) }));

        onCommit('build teams', { teams: nextTeams, bench: out.map(p => p.name) });
        setResult({ gap, optimal });
        setSelected(null);
        setOutput(null);
        setPaused(false);
        pausedRef.current = false;
        setReveal({ order, count: 0 });
        setBuilding(true);
        clearInterval(intervalRef.current);
        intervalRef.current = setInterval(() => {
            if (!pausedRef.current) setReveal(r => (r ? { ...r, count: r.count + 1 } : r));
        }, settings.revealMs);
    };

    const clearTeams = () => {
        if (!window.confirm('Clear the current teams? The players stay in the list.')) return;
        onCommit('clear teams', { teams: [], bench: [] });
        setResult(null);
        setSelected(null);
        setOutput(null);
    };

    const handlePlayerClick = (teamIndex, name) => {
        if (building) return;
        if (!selected) {
            setSelected({ teamIndex, name });
            return;
        }
        setSelected(null);
        if (selected.teamIndex === teamIndex) return;
        const nextTeams = teams.map((t, i) => {
            if (i === selected.teamIndex) return { ...t, members: t.members.map(n => (n === selected.name ? name : n)) };
            if (i === teamIndex) return { ...t, members: t.members.map(n => (n === name ? selected.name : n)) };
            return t;
        });
        onCommit(`swap ${selected.name} and ${name}`, { teams: nextTeams });
    };

    const handleTitleSave = (index, name) => {
        const team = teams[index];
        const automatic = resolveTeams([{ ...team, name: null }], players)[0].title;
        const nextName = !name || name === automatic ? null : name;
        if (nextName === team.name) return;
        onCommit('rename team', { teams: teams.map((t, i) => (i === index ? { ...t, name: nextName } : t)) });
    };

    const copy = async (text, done) => {
        try {
            await navigator.clipboard.writeText(text);
            setOutput({ message: done });
        } catch {
            setOutput({ message: 'Clipboard not available. Copy it from here:', text });
        }
    };

    const gap = shown.length > 1
        ? Math.max(...shown.map(t => sumOf(t.members))) - Math.min(...shown.map(t => sumOf(t.members)))
        : null;
    const note = gap === null || !result || gap !== result.gap ? ''
        : result.optimal ? ' (most even split possible)'
        : ' (search hit its time limit; may not be the most even)';

    return (
        <div className="builder">
            <h1>Team Builder</h1>
            {!settings.streamView && (
                <div className="controls">
                    <label>
                        Reveal speed (ms):
                        <input
                            type="number"
                            min="0"
                            value={settings.revealMs}
                            onChange={(e) => onSettings({ revealMs: Math.max(0, Number(e.target.value) || 0) })}
                        />
                    </label>
                    <label>
                        Players per team:
                        <select
                            value={settings.teamSize}
                            disabled={building}
                            onChange={(e) => onSettings({ teamSize: Number(e.target.value) })}
                        >
                            {TEAM_SIZES.map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </label>
                </div>
            )}
            <div className="controls">
                <button onClick={start} disabled={building || players.length < settings.teamSize}>
                    {building ? 'Building Teams...' : 'Start Team Building'}
                </button>
                <button onClick={() => setPaused(!paused)} disabled={!building}>
                    {paused ? 'Resume' : 'Pause'}
                </button>
                <button onClick={onUndo} disabled={building || !undoLabel} title="Ctrl+Z">
                    {undoLabel ? `Undo: ${undoLabel}` : 'Undo'}
                </button>
                <button onClick={clearTeams} disabled={building || (!teams.length && !bench.length)}>
                    Clear teams
                </button>
                <button onClick={() => copy(teamsAsText(shown, benchShown), 'Copied the teams as text')} disabled={building || !teams.length}>
                    Copy teams as text
                </button>
                <button
                    onClick={() => copy(
                        shareLink({ teamSize: settings.teamSize, teams: shown, bench: benchShown, players }),
                        teams.length ? 'Copied a share link to the teams' : 'Copied a share link to the player list'
                    )}
                    disabled={building || (!teams.length && !players.length)}
                >
                    Share link
                </button>
                {!settings.streamView && (
                    <button onClick={onTogglePlayerList}>
                        {showPlayerList ? 'Hide player list' : 'Show player list'}
                    </button>
                )}
                <button onClick={() => onSettings({ streamView: !settings.streamView })}>
                    {settings.streamView ? 'Exit stream view' : 'Stream view'}
                </button>
                <button onClick={toggleFullscreen}>Fullscreen</button>
            </div>

            {output && (
                <div className="notice">
                    {output.message}
                    {output.text && <textarea readOnly value={output.text} rows={4} onFocus={(e) => e.target.select()} />}
                    <button onClick={() => setOutput(null)}>Close</button>
                </div>
            )}

            {!building && gap !== null && (
                <p>Gap between strongest and weakest team: {gap}{note}</p>
            )}

            <Bench bench={benchShown} />

            <TeamsGrid
                teams={shown}
                dark={dark}
                selectedName={selected}
                onPlayerClick={building ? null : handlePlayerClick}
                onTitleSave={building ? null : handleTitleSave}
            />
        </div>
    );
}

export default TeamBuilder;
