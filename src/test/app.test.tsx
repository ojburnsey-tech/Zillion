import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { PUZZLES } from '../data/puzzles';
import { diveForDate } from '../lib/dates';
import { descentDuration } from '../lib/descent';
import { PREVIEW_MS } from '../lib/game';
import { KEYS } from '../lib/storage';
import { tierFor } from '../lib/tiers';

const currentPuzzle = () => {
  const text = document.getElementById('card-heading')?.textContent ?? '';
  const puzzle = PUZZLES.find((p) => p.prompt === text);
  if (!puzzle) throw new Error(`No puzzle for heading "${text}"`);
  return puzzle;
};

const best = () => [...currentPuzzle().answers].sort((a, b) => b.score - a.score)[0];

const type = (text: string) => {
  const input = screen.getByLabelText('Your answer');
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest('form')!);
};

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const finishDescent = (score: number) => advance(descentDuration(tierFor(score).id));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 6, 12, 0, 0));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('App', () => {
  it('hides prompts until the dive starts, then plays a full timed dive', () => {
    const activeDive = render(<App />);
    const hidden = diveForDate('2026-12-06').map((id) => PUZZLES.find((p) => p.id === id)!.prompt);
    for (const prompt of hidden) expect(screen.queryByText(prompt)).toBeNull();
    expect(screen.queryByText('Explore answers')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Start dive/ }));
    expect(screen.getByText('Prompt 1 of 7')).toBeTruthy();
    expect(screen.getByText('Clock starts in', { exact: false, selector: '.dive-preview' })).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.queryByLabelText('Your answer')).toBeNull();
    advance(PREVIEW_MS);
    expect(screen.getByRole('timer').textContent).toBe('25s');
    expect(hidden.slice(1).some((p) => screen.queryByText(p) !== null)).toBe(false);

    const first = best();
    type('   ');
    expect(screen.getByLabelText('Your answer')).toBeTruthy();
    type(first.canonical);
    expect(screen.getByText('Descending to', { exact: false, selector: '.dive-sequence-target' })).toBeTruthy();
    advance(2_500);
    expect(screen.queryByRole('button', { name: 'Next prompt' })).toBeNull();
    expect(screen.queryByText('One in a Zillion', { exact: true })).toBeNull();
    advance(descentDuration(tierFor(first.score).id) - 2_500);
    expect(screen.getAllByText(`+${first.score}`).length).toBeGreaterThan(0);
    expect(screen.getByText(`${(first.score * 10).toLocaleString('en-GB')} m`)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Next prompt/ }));
    expect(screen.getByText('Prompt 2 of 7')).toBeTruthy();
    advance(PREVIEW_MS);
    type('zzzz not an answer');
    expect(screen.getByText('Not on the list. Keep guessing.', { selector: '#guess-feedback' })).toBeTruthy();
    expect(screen.getByText('Prompt 2 of 7')).toBeTruthy();
    advance(5_000);
    type('still not an answer zzz');
    expect(screen.getByRole('timer').textContent).toBe('20s');
    expect(screen.queryByRole('button', { name: 'Next prompt' })).toBeNull();
    const second = best();
    type(second.canonical);
    expect(screen.queryByLabelText('Your answer')).toBeNull();
    finishDescent(second.score);

    fireEvent.click(screen.getByRole('button', { name: /Next prompt/ }));
    advance(PREVIEW_MS + 10_000);
    expect(screen.getByRole('timer').textContent).toBe('15s');
    advance(16_000);
    expect(screen.getByRole('heading', { name: 'Nothing landed' })).toBeTruthy();

    for (let i = 4; i <= 7; i++) {
      fireEvent.click(screen.getByRole('button', { name: /Next prompt/ }));
      expect(screen.getByText(`Prompt ${i} of 7`)).toBeTruthy();
      advance(PREVIEW_MS);
      const answer = best();
      type(answer.canonical);
      expect(screen.queryByRole('dialog', { name: 'Dive results' })).toBeNull();
      finishDescent(answer.score);
    }
    expect(screen.queryByLabelText('Your answer')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Dive results' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Surface' }));
    const results = screen.getByRole('dialog', { name: 'Dive results' });
    expect(within(results).getByRole('img', { name: /plotted against totals for random valid answers/ })).toBeTruthy();
    expect(within(results).getByRole('img', { name: /Depth gained by prompt\. Prompt 1: 1,000 m\. Prompt 2: 1,000 m.*Prompt 7:/ })).toBeTruthy();
    expect(within(results).getByText(/1 miss out of 7/)).toBeTruthy();
    fireEvent.click(within(results).getByRole('button', { name: 'Explore answers' }));
    expect(within(results).getByLabelText('Search answers')).toBeTruthy();
    expect(within(results).getAllByText('Yours')).toHaveLength(1);
    fireEvent.click(within(results).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'View results' })).toBeTruthy();

    const saved = JSON.parse(localStorage.getItem(KEYS.results)!);
    expect(saved.data['2026-12-06']).toMatchObject({ misses: 1 });

    activeDive.unmount();
    render(<App />);
    const reopenedResults = screen.getByRole('dialog', { name: 'Dive results' });
    expect(within(reopenedResults).getByRole('img', { name: /Depth gained by prompt/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'View results' })).toBeNull();
    fireEvent.click(within(reopenedResults).getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset today’s dive' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reset today’s dive' }));
    expect(screen.getByRole('button', { name: /Start dive/ })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(KEYS.results)!).data['2026-12-06']).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Restore today’s saved dive' }));
    expect(screen.getByRole('button', { name: 'View results' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(KEYS.results)!).data['2026-12-06']).toEqual(saved.data['2026-12-06']);
  });

  it('shows a correction above the field and lets players edit or submit again', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start dive/ }));
    advance(PREVIEW_MS);
    type('Nomadlnad');
    const correction = document.getElementById('guess-correction')!;
    expect(within(correction).getByText('“Nomadland”')).toBeTruthy();
    expect(screen.getByLabelText('Your answer')).toHaveProperty('value', 'Nomadlnad');
    expect(screen.queryByRole('button', { name: 'Next prompt' })).toBeNull();
    advance(2_000);
    expect(screen.getByRole('timer').textContent).toBe('23s');

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'Nomadand' } });
    expect(document.getElementById('guess-correction')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Submit answer' }));
    expect(document.getElementById('guess-correction')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm answer' }));
    expect(document.getElementById('guess-correction')).toBeNull();
    finishDescent(60);
    expect(screen.getByRole('button', { name: 'Next prompt' })).toBeTruthy();
  });

  it('keeps the clock running through a refresh and times out an abandoned prompt', () => {
    const view = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start dive/ }));
    view.unmount();
    vi.setSystemTime(new Date(2026, 11, 6, 12, 0, 12));
    const again = render(<App />);
    expect(Number(screen.getByRole('timer').textContent!.replace('s', ''))).toBe(16);
    again.unmount();
    vi.setSystemTime(new Date(2026, 11, 6, 12, 5, 0));
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Nothing landed' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Next prompt/ })).toBeTruthy();
  });

  it('runs practice dives without touching daily stats', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    fireEvent.click(screen.getByRole('button', { name: /Start practice dive/ }));
    for (let i = 1; i <= 7; i++) {
      if (i > 1) fireEvent.click(screen.getByRole('button', { name: /Next prompt/ }));
      advance(PREVIEW_MS);
      const answer = best();
      type(answer.canonical);
      finishDescent(answer.score);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Surface' }));
    const results = screen.getByRole('dialog', { name: 'Dive results' });
    fireEvent.click(within(results).getByRole('button', { name: 'Keep diving' }));
    expect(JSON.parse(localStorage.getItem(KEYS.results) ?? '{"data":{}}').data).toEqual({});

    expect(screen.getByText('Prompt 1 of 7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /New practice dive/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'New dive' }));
    expect(screen.getByText('Prompt 1 of 7')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Daily' }));
    expect(screen.getByRole('button', { name: /Start dive/ })).toBeTruthy();
  });

  it('remembers extra time and mute', () => {
    const view = render(<App />);
    fireEvent.click(screen.getByRole('switch', { name: /Extra time/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn sound off' }));
    view.unmount();
    render(<App />);
    expect(screen.getByRole('switch', { name: /Extra time/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Start dive/ }));
    advance(PREVIEW_MS);
    expect(screen.getByRole('timer').textContent).toBe('60s');
    expect(screen.getByRole('button', { name: 'Turn sound on' })).toBeTruthy();
  });

  it('pauses the preview and answer timer during menus and resumes after refresh', () => {
    const view = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start dive/ }));
    advance(1_000);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    advance(30_000);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    expect(screen.getByText(/Clock starts in/, { selector: '.dive-preview' })).toBeTruthy();
    advance(2_000);
    expect(screen.getByRole('timer').textContent).toBe('25s');
    advance(5_000);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    advance(30_000);
    view.unmount();
    render(<App />);
    expect(screen.getByRole('timer').textContent).toBe('20s');
    advance(17_000);
    expect(screen.getByRole('timer').textContent).toBe('3s');
    expect(screen.getByRole('timer').closest('.timer-urgent')).toBeTruthy();
    advance(3_000);
    expect(screen.getByRole('heading', { name: 'Nothing landed' })).toBeTruthy();
  });

  it('rolls over to a new dive at midnight Eastern', () => {
    vi.setSystemTime(new Date('2026-12-07T04:59:59Z'));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Start dive/ }));
    expect(screen.getByText('Prompt 1 of 7')).toBeTruthy();
    vi.setSystemTime(new Date('2026-12-07T05:00:02Z'));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByRole('button', { name: /Start dive/ })).toBeTruthy();
  });
});
