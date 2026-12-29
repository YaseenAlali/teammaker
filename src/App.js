import './App.css';
import { useState, useEffect } from 'react';
import TeamBuilder, { SharedView } from './TeamBuilder';
import PlayerManager from './PlayerManager';
import { load, save } from './storage';
import { sortByWeight } from './players';
import { decodeShare } from './share';
import {
  normalizePlayers, normalizeTeams, normalizeBench, normalizeSettings, normalizeHistory,
  pruneTeams, renameInTeams, makeBackup, parseBackup,
} from './state';

const KEYS = {
  players: 'teammaker.players',
  teams: 'teammaker.teams',
  bench: 'teammaker.bench',
  settings: 'teammaker.settings',
  history: 'teammaker.history',
};
const HISTORY_LIMIT = 30;

function usePersisted(key, normalize) {
  const [value, setValue] = useState(() => normalize(load(key, null)));
  useEffect(() => {
    save(key, value);
  }, [key, value]);
  return [value, setValue];
}

function downloadFile(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Editor({ shareError, onDismissShareError }) {
  const [players, setPlayers] = usePersisted(KEYS.players, normalizePlayers);
  const [teams, setTeams] = usePersisted(KEYS.teams, normalizeTeams);
  const [bench, setBench] = usePersisted(KEYS.bench, normalizeBench);
  const [settings, setSettings] = usePersisted(KEYS.settings, normalizeSettings);
  const [history, setHistory] = usePersisted(KEYS.history, normalizeHistory);
  const [building, setBuilding] = useState(false);
  const [showPlayerList, setShowPlayerList] = useState(() => players.length === 0);

  const commit = (label, next) => {
    const nextPlayers = next.players ?? players;
    let nextTeams = next.teams ?? teams;
    let nextBench = next.bench ?? bench;
    if (next.players) ({ teams: nextTeams, bench: nextBench } = pruneTeams(nextTeams, nextBench, nextPlayers));
    setHistory(h => [...h, { label, players, teams, bench }].slice(-HISTORY_LIMIT));
    setPlayers(nextPlayers);
    setTeams(nextTeams);
    setBench(nextBench);
  };

  const undo = () => {
    if (building || !history.length) return;
    const last = history[history.length - 1];
    setHistory(history.slice(0, -1));
    setPlayers(last.players);
    setTeams(last.teams);
    setBench(last.bench);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const target = e.target;
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const updateSettings = (patch) => setSettings(s => normalizeSettings({ ...s, ...patch }));

  const addPlayers = (newPlayers) => commit(
    newPlayers.length === 1 ? `add ${newPlayers[0].name}` : `add ${newPlayers.length} players`,
    { players: [...players, ...newPlayers] }
  );

  const replacePlayers = (newPlayers, label) => commit(label, { players: newPlayers });

  const updatePlayer = (index, updatedPlayer, label) => {
    const updatedPlayers = [...players];
    updatedPlayers[index] = updatedPlayer;
    commit(label, { players: updatedPlayers });
  };

  const renamePlayer = (index, name, realName) => {
    const from = players[index].name;
    const updated = { ...players[index], name };
    if (realName) updated.realName = realName;
    else delete updated.realName;
    const updatedPlayers = [...players];
    updatedPlayers[index] = updated;
    commit(`rename ${from}`, { players: updatedPlayers, ...renameInTeams(teams, bench, from, name) });
  };

  const removePlayer = (index) => commit(`remove ${players[index].name}`, { players: players.filter((_, i) => i !== index) });

  const downloadBackup = () => {
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(`teammaker-backup-${date}.json`, makeBackup({ players, teams, bench, settings }));
  };

  const loadBackup = (text) => {
    const backup = parseBackup(text);
    commit('load backup', { players: backup.players, teams: backup.teams, bench: backup.bench });
    setSettings(backup.settings);
    return backup.players.length;
  };

  const undoLabel = history.length ? history[history.length - 1].label : null;

  return (
    <div className={`app${settings.streamView ? ' stream' : ''}`}>
      {shareError && (
        <div className="notice" style={{ margin: '20px 20px 0' }}>
          That share link couldn't be read.
          <button onClick={onDismissShareError}>OK</button>
        </div>
      )}
      <TeamBuilder
        players={players}
        teams={teams}
        bench={bench}
        settings={settings}
        onSettings={updateSettings}
        building={building}
        setBuilding={setBuilding}
        onCommit={commit}
        undoLabel={undoLabel}
        onUndo={undo}
        showPlayerList={showPlayerList}
        onTogglePlayerList={() => setShowPlayerList(!showPlayerList)}
      />

      {showPlayerList && !settings.streamView &&
        <PlayerManager
          players={players}
          onAddPlayers={addPlayers}
          onReplacePlayers={replacePlayers}
          onUpdatePlayer={updatePlayer}
          onRenamePlayer={renamePlayer}
          onRemovePlayer={removePlayer}
          onSort={() => commit('sort by weight', { players: sortByWeight(players) })}
          onDownloadBackup={downloadBackup}
          onLoadBackup={loadBackup}
        />
      }
    </div>
  );
}

function App() {
  const [hash, setHash] = useState(() => window.location.hash);

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const leaveShared = () => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setHash('');
  };

  const useSharedPlayers = (players) => {
    if (!window.confirm(`Replace your player list with these ${players.length} players?`)) return;
    const before = {
      players: normalizePlayers(load(KEYS.players, null)),
      teams: normalizeTeams(load(KEYS.teams, null)),
      bench: normalizeBench(load(KEYS.bench, null)),
    };
    const history = normalizeHistory(load(KEYS.history, null));
    const pruned = pruneTeams(before.teams, before.bench, players);
    save(KEYS.history, [...history, { label: 'use shared player list', ...before }].slice(-HISTORY_LIMIT));
    save(KEYS.players, players);
    save(KEYS.teams, pruned.teams);
    save(KEYS.bench, pruned.bench);
    leaveShared();
  };

  const shared = decodeShare(hash);
  if (shared && !shared.error) return <SharedView shared={shared} onExit={leaveShared} onUsePlayers={useSharedPlayers} />;
  return <Editor shareError={Boolean(shared && shared.error)} onDismissShareError={leaveShared} />;
}

export default App;
