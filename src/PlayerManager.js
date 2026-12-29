import React, { useState, useRef } from 'react';
import { parsePlayers, sortByWeight, calculateWeight } from './players';

const LEVELS = [1, 2, 3, 4];

const EXAMPLE = `[
  { "name": "Player one", "tier": 1, "rating": 2 },
  { "name": "Player two", "tier": 3, "rating": 1 }
]`;

const inputStyle = { padding: '8px', borderRadius: '4px', border: '1px solid #ccc' };
const buttonStyle = (backgroundColor) => ({
    backgroundColor,
    color: '#fff',
    padding: '8px 14px',
    borderRadius: '4px',
    border: 'none',
    cursor: 'pointer',
});

function LevelSelect({ value, onChange, label }) {
    return (
        <select
            aria-label={label}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            style={{ ...inputStyle, padding: '6px' }}
        >
            {LEVELS.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
    );
}

function PlayerManager({ players, onAddPlayers, onReplacePlayers, onUpdatePlayer, onRemovePlayer }) {
    const [newPlayer, setNewPlayer] = useState({ name: '', tier: 1, rating: 1 });
    const [addError, setAddError] = useState('');
    const [importText, setImportText] = useState('');
    const [importMessage, setImportMessage] = useState(null);
    const nameRef = useRef();

    const names = players.map(p => p.name);

    const handleAddPlayer = (e) => {
        e.preventDefault();
        const name = newPlayer.name.trim();
        if (!name) return;
        if (names.some(n => n.toLowerCase() === name.toLowerCase())) {
            setAddError(`"${name}" is already in the list`);
            return;
        }
        onAddPlayers([{ ...newPlayer, name }]);
        setNewPlayer({ ...newPlayer, name: '' });
        setAddError('');
        nameRef.current.focus();
    };

    const handleImport = (replace) => {
        const { players: parsed, errors } = parsePlayers(importText, replace ? [] : names);
        if (!parsed.length) {
            setImportMessage({ ok: false, lines: errors.length ? errors : ['No players found'] });
            return;
        }
        if (replace && players.length && !window.confirm(`Replace all ${players.length} players with ${parsed.length} imported ones?`)) {
            return;
        }
        replace ? onReplacePlayers(parsed) : onAddPlayers(parsed);
        setImportMessage({
            ok: true,
            lines: [`${replace ? 'Replaced the list with' : 'Added'} ${parsed.length} player${parsed.length === 1 ? '' : 's'}`, ...errors],
        });
        setImportText('');
    };

    const handleCopy = async () => {
        const json = JSON.stringify(players, null, 2);
        try {
            await navigator.clipboard.writeText(json);
            setImportMessage({ ok: true, lines: [`Copied ${players.length} players as JSON`] });
        } catch {
            setImportText(json);
            setImportMessage({ ok: true, lines: ['Clipboard not available: the JSON is in the box above'] });
        }
    };

    const handleClear = () => {
        if (window.confirm(`Remove all ${players.length} players?`)) onReplacePlayers([]);
    };

    return (
        <div style={{ margin: '0 20px 20px', padding: '20px', backgroundColor: '#f4f4f8', borderRadius: '8px', fontFamily: 'Arial, sans-serif' }}>
            <form onSubmit={handleAddPlayer} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                    ref={nameRef}
                    type="text"
                    placeholder="New player name"
                    value={newPlayer.name}
                    onChange={(e) => { setNewPlayer({ ...newPlayer, name: e.target.value }); setAddError(''); }}
                    style={{ ...inputStyle, flex: '1 1 200px' }}
                />
                <label>Tier <LevelSelect label="New player tier" value={newPlayer.tier} onChange={tier => setNewPlayer({ ...newPlayer, tier })} /></label>
                <label>Rating <LevelSelect label="New player rating" value={newPlayer.rating} onChange={rating => setNewPlayer({ ...newPlayer, rating })} /></label>
                <button type="submit" style={buttonStyle('#28a745')}>Add Player</button>
            </form>
            <p style={{ margin: '6px 0 0', fontSize: '0.85em', color: addError ? '#dc3545' : '#666' }}>
                {addError || 'Tier and rating: 1 is the strongest, 4 the weakest. Press Enter to add.'}
            </p>

            <details style={{ marginTop: '16px' }} open={players.length === 0}>
                <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>Import players from JSON</summary>
                <textarea
                    value={importText}
                    onChange={(e) => { setImportText(e.target.value); setImportMessage(null); }}
                    placeholder={EXAMPLE}
                    rows={6}
                    spellCheck={false}
                    style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', marginTop: '8px', fontFamily: 'monospace' }}
                />
                <div style={{ display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap' }}>
                    <button onClick={() => handleImport(false)} disabled={!importText.trim()} style={buttonStyle('#28a745')}>Add to list</button>
                    <button onClick={() => handleImport(true)} disabled={!importText.trim()} style={buttonStyle('#fd7e14')}>Replace list</button>
                    <button onClick={handleCopy} disabled={!players.length} style={buttonStyle('#6c757d')}>Copy list as JSON</button>
                    <button onClick={handleClear} disabled={!players.length} style={buttonStyle('#dc3545')}>Remove all</button>
                </div>
                {importMessage && (
                    <ul style={{ margin: '8px 0 0', paddingLeft: '20px', fontSize: '0.9em' }}>
                        {importMessage.lines.map((line, i) => (
                            <li key={i} style={{ color: importMessage.ok && i === 0 ? '#28a745' : '#dc3545' }}>{line}</li>
                        ))}
                    </ul>
                )}
            </details>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '20px 0 10px' }}>
                <h3 style={{ margin: 0 }}>Players ({players.length})</h3>
                <button onClick={() => onReplacePlayers(sortByWeight(players))} disabled={players.length < 2} style={buttonStyle('#007bff')}>
                    Sort by weight
                </button>
            </div>
            {players.length === 0 && <p style={{ color: '#666' }}>No players yet. Add them above or import a JSON list.</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
                {players.map((player, index) => (
                    <div
                        key={player.name}
                        style={{
                            backgroundColor: '#fff',
                            padding: '15px',
                            borderRadius: '8px',
                            boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)',
                            borderLeft: `5px solid ${getBorderColor(player.tier)}`,
                            flex: '1 1 200px',
                            maxWidth: '220px',
                        }}
                    >
                        <h3 style={{ margin: '0 0 4px', color: '#333', overflowWrap: 'anywhere' }}>{player.name}</h3>
                        <p style={{ margin: '0 0 10px', color: '#666', fontSize: '0.85em' }}>Weight: {calculateWeight(player.tier, player.rating)}</p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label style={{ color: '#666', fontSize: '0.9em' }}>
                                Tier <LevelSelect label={`${player.name} tier`} value={player.tier} onChange={tier => onUpdatePlayer(index, { ...player, tier })} />
                            </label>
                            <label style={{ color: '#666', fontSize: '0.9em' }}>
                                Rating <LevelSelect label={`${player.name} rating`} value={player.rating} onChange={rating => onUpdatePlayer(index, { ...player, rating })} />
                            </label>
                        </div>
                        <button
                            onClick={() => onRemovePlayer(index)}
                            style={{ ...buttonStyle('#dc3545'), marginTop: '10px', width: '100%' }}
                        >
                            Remove
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
}

function getBorderColor(tier) {
    switch (tier) {
        case 1:
            return '#4CAF50';
        case 2:
            return '#2196F3';
        case 3:
            return '#FFC107';
        case 4:
            return '#FF5722';
        default:
            return '#ccc';
    }
}

export default PlayerManager;
