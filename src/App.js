import './App.css';
import TeamBuilder from './TeamBuilder';
import PlayerManager from './PlayerManager';
import { useState, useEffect } from 'react';
import { load, save } from './storage';
import { normalizePlayer } from './players';

const PLAYERS_KEY = 'teammaker.players';

function loadPlayers() {
  const stored = load(PLAYERS_KEY, []);
  return Array.isArray(stored) ? stored.map(normalizePlayer).filter(Boolean) : [];
}

function App() {
  const [players, setPlayers] = useState(loadPlayers);
  const [ShowPlayerList, SetShowPlayerList] = useState(() => players.length === 0);

  useEffect(() => {
    save(PLAYERS_KEY, players);
  }, [players]);

  const toggleShowPlayerList = () => SetShowPlayerList(!ShowPlayerList);

  const addPlayers = (newPlayers) => setPlayers(current => [...current, ...newPlayers]);

  const replacePlayers = (newPlayers) => setPlayers(newPlayers);

  const updatePlayer = (index, updatedPlayer) => {
    const updatedPlayers = [...players];
    updatedPlayers[index] = updatedPlayer;
    setPlayers(updatedPlayers);
  };

  const [lastRename, setLastRename] = useState(null);

  const renamePlayer = (index, name) => {
    const from = players[index].name;
    updatePlayer(index, { ...players[index], name });
    setLastRename({ from, to: name });
  };

  const removePlayer = (index) => setPlayers(players.filter((_, i) => i !== index));

  return (
    <div>
      <TeamBuilder players={players} lastRename={lastRename} ShowPlayerList={ShowPlayerList} toggleShowPlayerList={toggleShowPlayerList} />

      {ShowPlayerList &&
        <PlayerManager
          players={players}
          onAddPlayers={addPlayers}
          onReplacePlayers={replacePlayers}
          onUpdatePlayer={updatePlayer}
          onRenamePlayer={renamePlayer}
          onRemovePlayer={removePlayer}
        />
      }
    </div>
  );
}

export default App;
