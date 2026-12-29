import { render, screen, fireEvent, act, within } from '@testing-library/react';
import App from './App';
import { parsePlayers } from './players';

beforeEach(() => localStorage.clear());

test('parsePlayers keeps valid entries and reports the rest', () => {
  const { players, errors } = parsePlayers(JSON.stringify([
    { name: ' A ', tier: 1, rating: '2' },
    { name: 'B', tier: 5, rating: 1 },
    { name: 'a', tier: 2, rating: 2 },
    { tier: 1, rating: 1 },
    { name: 'C', tier: 4, rating: 4, extra: true },
  ]), ['C']);
  expect(players).toEqual([{ name: 'A', tier: 1, rating: 2 }]);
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

  const card = screen.getByText('P0').closest('div');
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
