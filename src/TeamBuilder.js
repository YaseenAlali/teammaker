import React, { useState, useEffect, useRef } from 'react';
import { balanceTeams, shuffle } from './balance';
import { load, save } from './storage';
import { calculateWeight } from './players';

const TEAMS_KEY = 'teammaker.teams';
const BENCH_KEY = 'teammaker.bench';

const teamColor = index => `hsl(${Math.round(index * 137.508) % 360}, 70%, 38%)`;

function loadTeams() {
    const stored = load(TEAMS_KEY, []);
    return Array.isArray(stored) && stored.every(t => t && Array.isArray(t.team)) ? stored : [];
}

function loadBench() {
    const stored = load(BENCH_KEY, []);
    return Array.isArray(stored) && stored.every(p => p && typeof p.name === 'string') ? stored : [];
}

function TeamBuilder({ players, lastRename, teamSize = 4, toggleShowPlayerList, ShowPlayerList }) {
    const [teams, setTeams] = useState(loadTeams);
    const [bench, setBench] = useState(loadBench);

    useEffect(() => {
        if (!lastRename) return;
        const rename = p => (p.name === lastRename.from ? { ...p, name: lastRename.to } : p);
        setTeams(current => current.map(t => ({ ...t, team: t.team.map(rename) })));
        setBench(current => current.map(rename));
    }, [lastRename]);
    const [isBuildingTeams, setIsBuildingTeams] = useState(false);
    const [timeoutValue, setTimeoutValue] = useState(500);
    const [selectedPlayers, setSelectedPlayers] = useState([]);
    const [IsPaused, SetIsPaused] = useState(false);
    const [result, setResult] = useState(null);
    const cba = useRef(false);
    const intervalRef = useRef();

    useEffect(() => {
        cba.current = IsPaused;
    }, [IsPaused]);

    useEffect(() => {
        if (!isBuildingTeams) {
            save(TEAMS_KEY, teams);
            save(BENCH_KEY, bench);
        }
    }, [teams, bench, isBuildingTeams]);

    useEffect(() => {
        setTeams(currentTeams => currentTeams.map(team => {
            const updatedTeamPlayers = team.team.map(playerInTeam => {
                const updatedPlayer = players.find(p => p.name === playerInTeam.name);
                return updatedPlayer
                    ? {
                        ...playerInTeam,
                        tier: updatedPlayer.tier,
                        rating: updatedPlayer.rating,
                        weight: calculateWeight(updatedPlayer.tier, updatedPlayer.rating)
                    }
                    : playerInTeam;
            });

            const updatedTeamWeight = updatedTeamPlayers.reduce((sum, player) => sum + player.weight, 0);

            return {
                ...team,
                team: updatedTeamPlayers,
                weight: updatedTeamWeight,
            };
        }));
    }, [players]);

    const startTeamBuilding = () => {
        setTeams([]);
        setBench([]);
        setResult(null);
        setIsBuildingTeams(true);
        setSelectedPlayers([]);
    };
    const buildTeams = () => {
        const { teams: finalTeams, bench: sittingOut, gap, optimal } = balanceTeams(
            players, teamSize, p => calculateWeight(p.tier, p.rating)
        );
        setResult({ gap, optimal });
        setBench(sittingOut);

        const reveal = shuffle(finalTeams
            .flatMap((team, teamIndex) => team.map(player => ({ player, teamIndex }))))
            .sort((a, b) => b.player.weight - a.player.weight);
        const shownTeams = finalTeams.map(() => ({ team: [], weight: 0 }));

        let revealIndex = 0;

        const revealNextPlayer = () => {
            if (revealIndex >= reveal.length) {
                clearInterval(intervalRef.current);
                setIsBuildingTeams(false);
                return;
            }

            if (!cba.current) {
                const { player, teamIndex } = reveal[revealIndex];
                const team = shownTeams[teamIndex];
                team.team.push(player);
                team.weight += player.weight;
                revealIndex++;

                setTeams(shownTeams.map(t => ({ ...t, team: [...t.team] })));
            }
        };

        intervalRef.current = setInterval(revealNextPlayer, timeoutValue);
    };

    useEffect(() => {
        if (isBuildingTeams) {
            buildTeams();
        }
    }, [isBuildingTeams]);

    const handlePlayerClick = (teamIndex, playerIndex) => {
        if (selectedPlayers.length === 1 && selectedPlayers[0].teamIndex === teamIndex && selectedPlayers[0].playerIndex === playerIndex) {
            setSelectedPlayers([]);
            return;
        }

        const newSelection = { teamIndex, playerIndex };
        setSelectedPlayers([...selectedPlayers, newSelection]);

        if (selectedPlayers.length === 1) {
            swapPlayers(selectedPlayers[0], newSelection);
            setSelectedPlayers([]);
        }
    };

    const togglePause = () => {
        SetIsPaused(!IsPaused)
    }

    const swapPlayers = (firstSelection, secondSelection) => {
        const newTeams = [...teams];

        const teamA = newTeams[firstSelection.teamIndex];
        const teamB = newTeams[secondSelection.teamIndex];

        const playerA = teamA.team[firstSelection.playerIndex];
        const playerB = teamB.team[secondSelection.playerIndex];

        teamA.team[firstSelection.playerIndex] = playerB;
        teamB.team[secondSelection.playerIndex] = playerA;

        teamA.weight = teamA.team.reduce((total, player) => total + player.weight, 0);
        teamB.weight = teamB.team.reduce((total, player) => total + player.weight, 0);

        setTeams(newTeams);
    };

    return (
        <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif' }}>
            <h1>Team Builder</h1>
            <label>
                Timeout Value (ms):
                <input
                    type="number"
                    value={timeoutValue}
                    onChange={(e) => setTimeoutValue(Number(e.target.value))}
                    style={{ margin: '0 10px', padding: '5px' }}
                />
            </label>
            <div style={{ marginTop: '10px' }}>
                <button onClick={startTeamBuilding} disabled={isBuildingTeams || players.length < teamSize} style={{ padding: '10px 15px', marginRight: '10px' }}>
                    {isBuildingTeams ? 'Building Teams...' : 'Start Team Building'}
                </button>
                <button onClick={togglePause} disabled={!isBuildingTeams} style={{ padding: '10px 15px', marginRight: '10px' }}>
                    {IsPaused ? 'Resume' : 'Pause'}
                </button>
                <button onClick={toggleShowPlayerList} style={{ padding: '10px 15px', marginRight: '10px' }}>
                    {ShowPlayerList ? 'Hide player list' : 'Show player list'}
                </button>
            </div>

            {!isBuildingTeams && teams.length > 1 && (() => {
                const gap = Math.max(...teams.map(t => t.weight)) - Math.min(...teams.map(t => t.weight));
                const note = !result || gap !== result.gap ? ''
                    : result.optimal ? ' (most even split possible)'
                    : ' (search hit its time limit; may not be the most even)';
                return (
                    <p style={{ marginTop: '10px' }}>
                        Gap between strongest and weakest team: {gap}{note}
                    </p>
                );
            })()}

            {bench.length > 0 && (
                <p className="bench" style={{ marginTop: '10px', padding: '8px 12px', border: '2px dashed #999', borderRadius: '8px', display: 'inline-block' }}>
                    <strong>Sitting out ({bench.length}):</strong> {bench.map(p => p.name).join(', ')}
                </p>
            )}

            <div className="teams" style={{ display: 'flex', gap: '20px', marginTop: '20px', flexWrap: 'wrap' }}>
                {teams.map((team, index) => {
                    const maxWeight = Math.max(...team.team.map(player => player.weight));

                    return (
                        <div
                            key={index}
                            className="team"
                            style={{
                                border: `3px solid ${teamColor(index)}`,
                                padding: '10px',
                                borderRadius: '8px',
                                width: '200px',
                                backgroundColor: '#f9f9f9',
                                boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.1)'
                            }}
                        >
                            <h3 style={{ color: teamColor(index) }}>Team {index + 1}</h3>
                            <ul style={{ padding: '0', listStyle: 'none' }}>
                                {team.team.map((player, i) => {
                                    const isSelected = selectedPlayers.some(selection =>
                                        selection.teamIndex === index && selection.playerIndex === i
                                    );
                                    return (
                                        <li
                                            key={i}
                                            onClick={() => handlePlayerClick(index, i)}
                                            style={{
                                                fontWeight: player.weight === maxWeight ? 'bold' : 'normal',
                                                color: player.weight === maxWeight ? teamColor(index) : '#333',
                                                padding: '5px 0',
                                                cursor: 'pointer',
                                                backgroundColor: isSelected ? 'rgba(255, 215, 0, 0.3)' : 'transparent'
                                            }}
                                        >
                                            {player.name} (Weight: {player.weight})
                                        </li>
                                    );
                                })}
                            </ul>
                            <p style={{ fontWeight: 'bold', marginTop: '10px' }}>Total Weight: {team.weight}</p>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default TeamBuilder;