import React, { useState, useRef } from 'react';
import { parsePlayers, calculateWeight } from './players';

const LEVELS = [1, 2, 3, 4];

const EXAMPLE = `[
  { "name": "Player one", "tier": 1, "rating": 2 },
  { "name": "Alias", "realName": "Who it really is", "tier": 3, "rating": 1, "rated": true }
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

function PlayerCard({ player, names, onUpdate, onRename, onRemove }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(player.name);
    const [draftReal, setDraftReal] = useState(player.realName || '');
    const [error, setError] = useState('');

    const startEditing = () => {
        setDraft(player.name);
        setDraftReal(player.realName || '');
        setError('');
        setEditing(true);
    };

    const save = (e) => {
        e.preventDefault();
        const name = draft.trim();
        const realName = draftReal.trim();
        if (!name) {
            setError('Name can\'t be empty');
            return;
        }
        if (name !== player.name && names.some(n => n !== player.name && n.toLowerCase() === name.toLowerCase())) {
            setError(`"${name}" is already in the list`);
            return;
        }
        setEditing(false);
        if (name !== player.name || realName !== (player.realName || '')) onRename(name, realName);
    };

    const cancelOnEscape = (e) => {
        if (e.key === 'Escape') setEditing(false);
    };

    return (
        <div
            style={{
                backgroundColor: '#fff',
                padding: '15px',
                borderRadius: '8px',
                boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)',
                border: player.rated ? 'none' : '2px dashed #bbb',
                borderLeft: `5px solid ${getBorderColor(player.tier)}`,
                flex: '1 1 200px',
                maxWidth: '220px',
            }}
        >
            {editing ? (
                <form onSubmit={save} style={{ margin: '0 0 4px' }}>
                    <input
                        autoFocus
                        aria-label={`New name for ${player.name}`}
                        value={draft}
                        onChange={(e) => { setDraft(e.target.value); setError(''); }}
                        onKeyDown={cancelOnEscape}
                        style={{ ...inputStyle, width: '100%', boxSizing: 'border-box' }}
                    />
                    <input
                        aria-label={`Real name for ${player.name}`}
                        placeholder="Real name (optional)"
                        value={draftReal}
                        onChange={(e) => setDraftReal(e.target.value)}
                        onKeyDown={cancelOnEscape}
                        style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', marginTop: '6px' }}
                    />
                    {error && <p style={{ margin: '4px 0 0', color: '#dc3545', fontSize: '0.85em' }}>{error}</p>}
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                        <button type="submit" style={{ ...buttonStyle('#28a745'), flex: 1 }}>Save</button>
                        <button type="button" onClick={() => setEditing(false)} style={{ ...buttonStyle('#6c757d'), flex: 1 }}>Cancel</button>
                    </div>
                </form>
            ) : (
                <h3 style={{ margin: '0 0 4px', color: '#333', overflowWrap: 'anywhere' }}>
                    {player.name}
                    {player.realName && <span style={{ color: '#888', fontSize: '0.75em', fontWeight: 'normal' }}> ({player.realName})</span>}
                </h3>
            )}
            <p style={{ margin: '0 0 10px', color: '#666', fontSize: '0.85em' }}>
                <span>Weight: {calculateWeight(player.tier, player.rating)}</span>
                {!player.rated && <span style={{ marginLeft: '8px', padding: '1px 6px', borderRadius: '8px', background: '#ffe8a3', color: '#7a5b00' }}>not rated</span>}
            </p>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ color: '#666', fontSize: '0.9em' }}>
                    Tier <LevelSelect label={`${player.name} tier`} value={player.tier} onChange={tier => onUpdate({ ...player, tier, rated: true }, `${player.name} tier ${tier}`)} />
                </label>
                <label style={{ color: '#666', fontSize: '0.9em' }}>
                    Rating <LevelSelect label={`${player.name} rating`} value={player.rating} onChange={rating => onUpdate({ ...player, rating, rated: true }, `${player.name} rating ${rating}`)} />
                </label>
            </div>
            <label style={{ display: 'block', marginTop: '8px', color: '#666', fontSize: '0.9em' }}>
                <input
                    type="checkbox"
                    checked={player.rated}
                    onChange={(e) => onUpdate({ ...player, rated: e.target.checked }, `${player.name} ${e.target.checked ? 'rated' : 'not rated'}`)}
                />
                {' '}Rated
            </label>
            <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }}>
                <button onClick={startEditing} disabled={editing} style={{ ...buttonStyle('#007bff'), flex: 1 }}>
                    Rename
                </button>
                <button onClick={onRemove} style={{ ...buttonStyle('#dc3545'), flex: 1 }}>
                    Remove
                </button>
            </div>
        </div>
    );
}

function PlayerManager({
    players, onAddPlayers, onReplacePlayers, onUpdatePlayer, onRenamePlayer, onRemovePlayer,
    onSort, onDownloadBackup, onLoadBackup,
}) {
    const [newPlayer, setNewPlayer] = useState({ name: '', realName: '', tier: 1, rating: 1 });
    const [addError, setAddError] = useState('');
    const [importText, setImportText] = useState('');
    const [importMessage, setImportMessage] = useState(null);
    const [unratedOnly, setUnratedOnly] = useState(false);
    const nameRef = useRef();
    const fileRef = useRef();

    const names = players.map(p => p.name);
    const ratedCount = players.filter(p => p.rated).length;

    const handleAddPlayer = (e) => {
        e.preventDefault();
        const name = newPlayer.name.trim();
        const realName = newPlayer.realName.trim();
        if (!name) return;
        if (names.some(n => n.toLowerCase() === name.toLowerCase())) {
            setAddError(`"${name}" is already in the list`);
            return;
        }
        const player = { name, tier: newPlayer.tier, rating: newPlayer.rating, rated: true };
        if (realName) player.realName = realName;
        onAddPlayers([player]);
        setNewPlayer({ ...newPlayer, name: '', realName: '' });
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
        replace ? onReplacePlayers(parsed, 'replace list') : onAddPlayers(parsed);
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
        if (window.confirm(`Remove all ${players.length} players?`)) onReplacePlayers([], 'remove all');
    };

    const handleBackupFile = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (!window.confirm('Replace everything (players, teams and settings) with this backup?')) return;
        try {
            const count = onLoadBackup(await file.text());
            setImportMessage({ ok: true, lines: [`Loaded the backup: ${count} players`] });
        } catch (err) {
            setImportMessage({ ok: false, lines: [`Couldn't load the backup: ${err.message}`] });
        }
    };

    const visible = players.map((player, index) => ({ player, index })).filter(({ player }) => !unratedOnly || !player.rated);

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
                <input
                    type="text"
                    placeholder="Real name (optional)"
                    aria-label="New player real name"
                    value={newPlayer.realName}
                    onChange={(e) => setNewPlayer({ ...newPlayer, realName: e.target.value })}
                    style={{ ...inputStyle, flex: '1 1 160px' }}
                />
                <label>Tier <LevelSelect label="New player tier" value={newPlayer.tier} onChange={tier => setNewPlayer({ ...newPlayer, tier })} /></label>
                <label>Rating <LevelSelect label="New player rating" value={newPlayer.rating} onChange={rating => setNewPlayer({ ...newPlayer, rating })} /></label>
                <button type="submit" style={buttonStyle('#28a745')}>Add Player</button>
            </form>
            <p style={{ margin: '6px 0 0', fontSize: '0.85em', color: addError ? '#dc3545' : '#666' }}>
                {addError || 'Tier and rating: 1 is the strongest, 4 the weakest. Press Enter to add.'}
            </p>

            <details style={{ marginTop: '16px' }} open={players.length === 0}>
                <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>Import, export and backup</summary>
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
                    <button onClick={onDownloadBackup} style={buttonStyle('#17a2b8')}>Download backup</button>
                    <button onClick={() => fileRef.current.click()} style={buttonStyle('#17a2b8')}>Load backup</button>
                    <input ref={fileRef} type="file" accept=".json,application/json" aria-label="Backup file" onChange={handleBackupFile} style={{ display: 'none' }} />
                </div>
                {importMessage && (
                    <ul style={{ margin: '8px 0 0', paddingLeft: '20px', fontSize: '0.9em' }}>
                        {importMessage.lines.map((line, i) => (
                            <li key={i} style={{ color: importMessage.ok && i === 0 ? '#28a745' : '#dc3545' }}>{line}</li>
                        ))}
                    </ul>
                )}
            </details>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '20px 0 10px', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0 }}>Players ({players.length})</h3>
                <span className="rated-count" style={{ color: '#666' }}>{ratedCount} of {players.length} rated</span>
                <button onClick={onSort} disabled={players.length < 2} style={buttonStyle('#007bff')}>
                    Sort by weight
                </button>
                <label style={{ color: '#666' }}>
                    <input type="checkbox" checked={unratedOnly} onChange={(e) => setUnratedOnly(e.target.checked)} />
                    {' '}Show unrated only
                </label>
            </div>
            {players.length === 0 && <p style={{ color: '#666' }}>No players yet. Add them above or import a JSON list.</p>}
            {players.length > 0 && visible.length === 0 && <p style={{ color: '#666' }}>Everyone is rated.</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
                {visible.map(({ player, index }) => (
                    <PlayerCard
                        key={player.name}
                        player={player}
                        names={names}
                        onUpdate={(updated, label) => onUpdatePlayer(index, updated, label)}
                        onRename={(name, realName) => onRenamePlayer(index, name, realName)}
                        onRemove={() => onRemovePlayer(index)}
                    />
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
