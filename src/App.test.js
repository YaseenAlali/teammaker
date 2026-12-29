import { render, screen, fireEvent, act, within, cleanup as cleanupAll } from '@testing-library/react';
import App from './App';
import { parsePlayers } from './players';
import { encodeShare, decodeShare } from './share';
import { makeBackup, parseBackup } from './state';

const roster = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, tier: 1 + (i % 4), rating: 1 + ((i * 3) % 4), rated: true, ...extra }));

function buildWith(players, settings) {
  jest.useFakeTimers();
  localStorage.setItem('teammaker.players', JSON.stringify(players));
  if (settings) localStorage.setItem('teammaker.settings', JSON.stringify(settings));
  const utils = render(<App />);
  fireEvent.click(screen.getByText('Start Team Building'));
  act(() => { jest.advanceTimersByTime(500 * (players.length + 2)); });
  return utils;
}

const teamTexts = container => [...container.querySelectorAll('.team')].map(t => t.textContent);

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

beforeEach(() => localStorage.clear());

test('parsePlayers keeps valid entries and reports the rest', () => {
  const { players, errors } = parsePlayers(JSON.stringify([
    { name: ' A ', tier: 1, rating: '2' },
    { name: 'B', tier: 5, rating: 1 },
    { name: 'a', tier: 2, rating: 2 },
    { tier: 1, rating: 1 },
    { name: 'C', tier: 4, rating: 4, extra: true },
  ]), ['C']);
  expect(players).toEqual([{ name: 'A', tier: 1, rating: 2, rated: false }]);
  expect(errors).toHaveLength(4);
  expect(parsePlayers('not json').errors[0]).toMatch(/Not valid JSON/);
  expect(parsePlayers('{"name":"Solo","tier":2,"rating":3}').players).toHaveLength(1);
});

test('starts empty, adds and imports players, and keeps them after a reload', () => {
  const { unmount } = render(<App />);
  expect(screen.getByText('Players (0)')).toBeInTheDocument();
  expect(screen.getByText('Start Team Building')).toBeDisabled();

  fireEvent.change(screen.getByPlaceholderText('New player name'), { target: { value: 'Typed' } });
  fireEvent.change(screen.getByLabelText('New player tier'), { target: { value: '2' } });
  fireEvent.submit(screen.getByPlaceholderText('New player name').closest('form'));
  fireEvent.change(screen.getByPlaceholderText('New player name'), { target: { value: 'typed' } });
  fireEvent.submit(screen.getByPlaceholderText('New player name').closest('form'));
  expect(screen.getByText('"typed" is already in the list')).toBeInTheDocument();

  const list = Array.from({ length: 35 }, (_, i) => ({ name: `P${i}`, tier: 1 + (i % 4), rating: 1 + ((i * 3) % 4) }));
  fireEvent.change(document.querySelector('textarea'), { target: { value: JSON.stringify(list) } });
  fireEvent.click(screen.getByText('Add to list'));
  expect(screen.getByText('Players (36)')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('teammaker.players'))).toHaveLength(36);

  unmount();
  render(<App />);
  expect(screen.queryByText(/Players \(/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Show player list'));
  expect(screen.getByText('Players (36)')).toBeInTheDocument();
  expect(screen.getByLabelText('Typed tier')).toHaveValue('2');
});

test('builds 9+ teams with distinct colours and restores them after a reload', () => {
  jest.useFakeTimers();
  const list = Array.from({ length: 40 }, (_, i) => ({ name: `P${i}`, tier: 1 + (i % 4), rating: 1 + ((i * 3) % 4) }));
  localStorage.setItem('teammaker.players', JSON.stringify(list));
  const { unmount, container } = render(<App />);
  fireEvent.click(screen.getByText('Start Team Building'));
  act(() => { jest.advanceTimersByTime(500 * 45); });
  const teams = container.querySelectorAll('.team');
  expect(teams).toHaveLength(10);
  const colours = [...teams].map(t => t.style.borderColor || t.style.border);
  expect(new Set(colours).size).toBe(10);
  expect(screen.getByText(/Gap between strongest and weakest team: \d+/)).toBeInTheDocument();
  const before = [...teams].map(t => t.textContent);

  unmount();
  const again = render(<App />);
  expect([...again.container.querySelectorAll('.team')].map(t => t.textContent)).toEqual(before);
  expect(within(again.container).getByText(/Gap between/)).toBeInTheDocument();
  jest.useRealTimers();
});

test('only full teams of 4 are made; the rest sit out and stay out after a reload', () => {
  jest.useFakeTimers();
  const list = Array.from({ length: 14 }, (_, i) => ({ name: `P${i}`, tier: 1 + (i % 4), rating: 1 + ((i * 3) % 4) }));
  localStorage.setItem('teammaker.players', JSON.stringify(list));
  const { unmount, container } = render(<App />);
  fireEvent.click(screen.getByText('Start Team Building'));
  act(() => { jest.advanceTimersByTime(500 * 20); });
  const teams = container.querySelectorAll('.team');
  expect(teams).toHaveLength(3);
  teams.forEach(t => expect(t.querySelectorAll('li')).toHaveLength(4));
  const bench = container.querySelector('.bench').textContent;
  expect(bench).toMatch(/^Sitting out \(2\):/);

  unmount();
  const again = render(<App />);
  expect(again.container.querySelector('.bench').textContent).toBe(bench);
  jest.useRealTimers();
});

test('Start needs at least 4 players', () => {
  localStorage.setItem('teammaker.players', JSON.stringify([
    { name: 'A', tier: 1, rating: 1 }, { name: 'B', tier: 1, rating: 1 }, { name: 'C', tier: 1, rating: 1 },
  ]));
  render(<App />);
  expect(screen.getByText('Start Team Building')).toBeDisabled();
});

test('Sort by weight orders the player list strongest first and saves it', () => {
  localStorage.setItem('teammaker.players', JSON.stringify([
    { name: 'b', tier: 3, rating: 3 }, { name: 'Top', tier: 1, rating: 1 }, { name: 'a', tier: 3, rating: 3 }, { name: 'Low', tier: 4, rating: 4 },
  ]));
  render(<App />);
  fireEvent.click(screen.getByText('Show player list'));
  fireEvent.click(screen.getByText('Sort by weight'));
  expect(JSON.parse(localStorage.getItem('teammaker.players')).map(p => p.name)).toEqual(['Top', 'a', 'b', 'Low']);
  expect(screen.getAllByText(/^Weight: \d+$/).map(e => e.textContent)).toEqual(['Weight: 100', 'Weight: 50', 'Weight: 50', 'Weight: 25']);
});

test('Rename changes the name in the list, the teams and the saved data', () => {
  jest.useFakeTimers();
  localStorage.setItem('teammaker.players', JSON.stringify(
    Array.from({ length: 4 }, (_, i) => ({ name: `P${i}`, tier: 1 + i, rating: 1 }))
  ));
  const { container } = render(<App />);
  fireEvent.click(screen.getByText('Start Team Building'));
  act(() => { jest.advanceTimersByTime(500 * 10); });
  fireEvent.click(screen.getByText('Show player list'));

  const card = screen.getByRole('heading', { name: 'P0' }).closest('div');
  fireEvent.click(within(card).getByText('Rename'));
  const input = screen.getByLabelText('New name for P0');
  fireEvent.change(input, { target: { value: 'p1' } });
  fireEvent.submit(input.closest('form'));
  expect(screen.getByText('"p1" is already in the list')).toBeInTheDocument();
  fireEvent.change(input, { target: { value: '  ' } });
  fireEvent.submit(input.closest('form'));
  expect(screen.getByText("Name can't be empty")).toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'New Name' } });
  fireEvent.submit(input.closest('form'));

  expect(screen.getByRole('heading', { name: 'New Name' })).toBeInTheDocument();
  expect(container.querySelector('.team').textContent).toContain('New Name');
  expect(JSON.parse(localStorage.getItem('teammaker.players')).map(p => p.name)).toContain('New Name');
  expect(JSON.stringify(JSON.parse(localStorage.getItem('teammaker.teams')))).toContain('New Name');

  fireEvent.click(within(screen.getByRole('heading', { name: 'P1' }).closest('div')).getByText('Rename'));
  fireEvent.keyDown(screen.getByLabelText('New name for P1'), { key: 'Escape' });
  expect(screen.queryByLabelText('New name for P1')).not.toBeInTheDocument();
  jest.useRealTimers();
});


test('Start asks before replacing teams; Undo reverses a swap and a rebuild, also after a reload', () => {
  const { container, unmount } = buildWith(roster(8));
  const built = teamTexts(container);

  jest.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByText('Start Team Building'));
  expect(window.confirm).toHaveBeenCalledWith('Replace the current teams?');
  expect(teamTexts(container)).toEqual(built);

  const [a, b] = container.querySelectorAll('.team');
  fireEvent.click(a.querySelector('li'));
  fireEvent.click(b.querySelector('li'));
  const swapped = teamTexts(container);
  expect(swapped).not.toEqual(built);
  expect(screen.getByText(/^Undo: swap /)).toBeInTheDocument();

  unmount();
  const again = render(<App />);
  expect(teamTexts(again.container)).toEqual(swapped);
  fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
  expect(teamTexts(again.container)).toEqual(built);
  expect(screen.getByText('Undo: build teams')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Undo: build teams'));
  expect(again.container.querySelectorAll('.team')).toHaveLength(0);
});

test('team size 3 and 2 make full teams and the rest sit out', () => {
  const { container, unmount } = buildWith(roster(11), { teamSize: 3 });
  expect(container.querySelectorAll('.team')).toHaveLength(3);
  container.querySelectorAll('.team').forEach(t => expect(t.querySelectorAll('li')).toHaveLength(3));
  expect(container.querySelector('.bench').textContent).toMatch(/^Sitting out \(2\):/);
  unmount();
  localStorage.clear();
  const two = buildWith(roster(7), { teamSize: 2 });
  expect(two.container.querySelectorAll('.team')).toHaveLength(3);
  expect(screen.getByLabelText(/Players per team/)).toHaveValue('2');
});

test('teams are named after their captain, and a custom name is kept', () => {
  const { container, unmount } = buildWith([
    { name: 'Cow', tier: 1, rating: 1, rated: true }, { name: 'B', tier: 3, rating: 3, rated: true },
    { name: 'C', tier: 2, rating: 1, rated: true }, { name: 'D', tier: 4, rating: 4, rated: true },
  ]);
  expect(container.querySelector('.team h3').textContent).toBe('Team Cow');
  expect(container.querySelector('.team-footer').textContent).toBe('Total 255 · Avg 64');
  fireEvent.click(container.querySelector('.team h3'));
  const input = screen.getByLabelText('Name for Team Cow');
  fireEvent.change(input, { target: { value: 'The Herd' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(container.querySelector('.team h3').textContent).toBe('The Herd');
  unmount();
  const again = render(<App />);
  expect(again.container.querySelector('.team h3').textContent).toBe('The Herd');
});

test('Copy teams as text lists every team and who sits out', async () => {
  const writeText = jest.fn(() => Promise.resolve());
  Object.assign(navigator, { clipboard: { writeText } });
  buildWith([
    { name: 'Cow', realName: 'Yaseen', tier: 1, rating: 1, rated: true }, { name: 'B', tier: 3, rating: 3, rated: true },
    { name: 'C', tier: 2, rating: 1, rated: true }, { name: 'D', tier: 4, rating: 4, rated: true },
    { name: 'E', tier: 4, rating: 4, rated: true },
  ]);
  const benched = JSON.parse(localStorage.getItem('teammaker.bench'))[0];
  await act(async () => { fireEvent.click(screen.getByText('Copy teams as text')); });
  const text = writeText.mock.calls[0][0];
  const lines = text.split('\n');
  expect(lines).toHaveLength(2);
  if (benched !== 'Cow') expect(lines[0]).toMatch(/^Team Cow \(\d+\): Cow \(Yaseen\) 100, /);
  expect(lines[0].match(/, /g)).toHaveLength(3);
  expect(lines[1]).toMatch(new RegExp(`^Sitting out: ${benched}( \\(Yaseen\\))? \\d+$`));
  expect(screen.getByText('Copied the teams as text')).toBeInTheDocument();
});

test('a share link opens a read-only view and does not touch saved data', async () => {
  const writeText = jest.fn(() => Promise.resolve());
  Object.assign(navigator, { clipboard: { writeText } });
  buildWith([...roster(8), { name: 'Ünïcødé ✓', realName: 'Ω', tier: 4, rating: 4, rated: true }]);
  await act(async () => { fireEvent.click(screen.getByText('Share link')); });
  const link = writeText.mock.calls[0][0];
  const hash = link.slice(link.indexOf('#'));
  const decoded = decodeShare(hash);
  expect(decoded.teams).toHaveLength(2);
  expect(decoded.bench).toHaveLength(1);
  expect(decoded.players).toEqual([]);
  const everyone = [...decoded.teams.flatMap(t => t.members), ...decoded.bench];
  expect(everyone).toHaveLength(9);
  expect(everyone).toContainEqual({ name: 'Ünïcødé ✓', realName: 'Ω', weight: 25 });
  expect(decoded.teams[0].title).toMatch(/^Team /);
  expect(decodeShare('#t=not-valid')).toEqual({ error: true });
  expect(decodeShare('#something')).toBeNull();

  cleanupAll();
  localStorage.clear();
  window.history.replaceState(null, '', '/' + hash);
  const setItem = jest.spyOn(Storage.prototype, 'setItem');
  const { container } = render(<App />);
  expect(screen.getByText('Shared teams (read-only)')).toBeInTheDocument();
  expect(container.querySelectorAll('.team')).toHaveLength(2);
  expect(screen.queryByText('Start Team Building')).not.toBeInTheDocument();
  expect(setItem).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Open my own editor'));
  expect(screen.getByText('Start Team Building')).toBeInTheDocument();
});

test('a broken share link shows a message and the normal editor', () => {
  window.history.replaceState(null, '', '/#t=%%%');
  render(<App />);
  expect(screen.getByText("That share link couldn't be read.")).toBeInTheDocument();
  expect(screen.getByText('Start Team Building')).toBeInTheDocument();
});

test('real names import, show on cards and survive a rename', () => {
  render(<App />);
  fireEvent.change(document.querySelector('textarea'), { target: { value: JSON.stringify([
    { name: 'Alias', realName: 'Someone', tier: 2, rating: 2 },
  ]) } });
  fireEvent.click(screen.getByText('Add to list'));
  expect(screen.getByRole('heading', { name: 'Alias (Someone)' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('Rename'));
  fireEvent.change(screen.getByLabelText('Real name for Alias'), { target: { value: 'Someone Else' } });
  fireEvent.submit(screen.getByLabelText('New name for Alias').closest('form'));
  expect(screen.getByRole('heading', { name: 'Alias (Someone Else)' })).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('teammaker.players'))[0].realName).toBe('Someone Else');
});

test('imported players start unrated; changing tier, rating or the checkbox rates them', () => {
  render(<App />);
  fireEvent.change(document.querySelector('textarea'), { target: { value: JSON.stringify([
    { name: 'A', tier: 3, rating: 3 }, { name: 'B', tier: 3, rating: 3 }, { name: 'C', tier: 1, rating: 1, rated: true },
  ]) } });
  fireEvent.click(screen.getByText('Add to list'));
  expect(screen.getByText('1 of 3 rated')).toBeInTheDocument();
  expect(screen.getAllByText('not rated')).toHaveLength(2);
  fireEvent.change(screen.getByLabelText('A tier'), { target: { value: '2' } });
  expect(screen.getByText('2 of 3 rated')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Show unrated only'));
  expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toContain('B');
  expect(screen.queryByRole('heading', { name: 'A' })).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('heading', { name: 'B' }).closest('div')).getByLabelText('Rated'));
  expect(screen.getByText('3 of 3 rated')).toBeInTheDocument();
  expect(screen.getByText('Everyone is rated.')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
  expect(screen.getByText('2 of 3 rated')).toBeInTheDocument();
});

test('a backup round-trips players, teams and settings, and loading it can be undone', async () => {
  const { container } = buildWith(roster(6), { teamSize: 3 });
  const backup = makeBackup({
    players: JSON.parse(localStorage.getItem('teammaker.players')),
    teams: JSON.parse(localStorage.getItem('teammaker.teams')),
    bench: JSON.parse(localStorage.getItem('teammaker.bench')),
    settings: JSON.parse(localStorage.getItem('teammaker.settings')),
  });
  const parsed = parseBackup(backup);
  expect(parsed.players).toHaveLength(6);
  expect(parsed.teams).toHaveLength(2);
  expect(parsed.settings.teamSize).toBe(3);
  expect(() => parseBackup('{"hello":1}')).toThrow('This is not a Team Maker backup file');

  const other = makeBackup({ players: roster(4, { name: undefined }).map((p, i) => ({ ...p, name: `Q${i}` })), teams: [], bench: [], settings: { teamSize: 2 } });
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  fireEvent.click(screen.getByText('Show player list'));
  const file = new File([other], 'backup.json', { type: 'application/json' });
  file.text = () => Promise.resolve(other);
  await act(async () => { fireEvent.change(screen.getByLabelText('Backup file'), { target: { files: [file] } }); });
  expect(screen.getByText('Loaded the backup: 4 players')).toBeInTheDocument();
  expect(container.querySelectorAll('.team')).toHaveLength(0);
  expect(JSON.parse(localStorage.getItem('teammaker.settings')).teamSize).toBe(2);
  fireEvent.click(screen.getByText('Undo: load backup'));
  expect(container.querySelectorAll('.team')).toHaveLength(2);
});

test('stream view hides the editor and is remembered', () => {
  localStorage.setItem('teammaker.players', JSON.stringify(roster(4)));
  const { container, unmount } = render(<App />);
  fireEvent.click(screen.getByText('Show player list'));
  expect(screen.getByText(/^Players \(/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Stream view'));
  expect(container.firstChild).toHaveClass('stream');
  expect(screen.queryByText(/^Players \(/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Players per team/)).not.toBeInTheDocument();
  unmount();
  const again = render(<App />);
  expect(again.container.firstChild).toHaveClass('stream');
  fireEvent.click(screen.getByText('Exit stream view'));
  expect(again.container.firstChild).not.toHaveClass('stream');
});

test('Clear teams removes the teams and sitting-out list but keeps the players; Undo brings them back', () => {
  const { container } = buildWith(roster(10));
  const built = teamTexts(container);
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByText('Clear teams'));
  expect(teamTexts(container)).toEqual(built);

  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByText('Clear teams'));
  expect(container.querySelectorAll('.team')).toHaveLength(0);
  expect(container.querySelector('.bench')).toBeNull();
  expect(screen.getByText('Clear teams')).toBeDisabled();
  expect(JSON.parse(localStorage.getItem('teammaker.players'))).toHaveLength(10);
  expect(JSON.parse(localStorage.getItem('teammaker.teams'))).toEqual([]);

  fireEvent.click(screen.getByText('Undo: clear teams'));
  expect(teamTexts(container)).toEqual(built);
  expect(container.querySelector('.bench')).not.toBeNull();
});

test('with no teams, Share link shares the player list; the streamer can take it into their editor and undo that', async () => {
  const writeText = jest.fn(() => Promise.resolve());
  Object.assign(navigator, { clipboard: { writeText } });
  localStorage.setItem('teammaker.players', JSON.stringify([
    { name: 'Low', tier: 4, rating: 4, rated: true },
    { name: 'Alias', realName: 'Real ✓', tier: 1, rating: 2, rated: false },
  ]));
  render(<App />);
  expect(screen.getByText('Share link')).not.toBeDisabled();
  await act(async () => { fireEvent.click(screen.getByText('Share link')); });
  expect(screen.getByText('Copied a share link to the player list')).toBeInTheDocument();
  const link = writeText.mock.calls[0][0];
  const hash = link.slice(link.indexOf('#'));
  expect(decodeShare(hash).players).toEqual([
    { name: 'Low', tier: 4, rating: 4, rated: true },
    { name: 'Alias', realName: 'Real ✓', tier: 1, rating: 2, rated: false },
  ]);

  cleanupAll();
  localStorage.clear();
  localStorage.setItem('teammaker.players', JSON.stringify([{ name: 'Mine', tier: 2, rating: 2, rated: true }]));
  window.history.replaceState(null, '', '/' + hash);
  const setItem = jest.spyOn(Storage.prototype, 'setItem');
  const { container } = render(<App />);
  expect(screen.getByText(/Shared player list \(read-only\)/)).toBeInTheDocument();
  expect([...container.querySelectorAll('.shared-players li')].map(li => li.textContent)).toEqual([
    'Alias (Real ✓)T1 R2not rated95', 'LowT4 R425',
  ]);
  expect(setItem).not.toHaveBeenCalled();

  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  fireEvent.click(screen.getByText('Use these players in my editor'));
  expect(setItem).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByText('Use these players in my editor'));
  expect(screen.getByText('Start Team Building')).toBeInTheDocument();
  expect(window.location.hash).toBe('');
  expect(JSON.parse(localStorage.getItem('teammaker.players')).map(p => p.name)).toEqual(['Low', 'Alias']);
  fireEvent.click(screen.getByText('Undo: use shared player list'));
  expect(JSON.parse(localStorage.getItem('teammaker.players')).map(p => p.name)).toEqual(['Mine']);
});

test('Share link is disabled only when there are no players and no teams', () => {
  render(<App />);
  expect(screen.getByText('Share link')).toBeDisabled();
});
