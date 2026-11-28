import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from '../../src/App';

test('App renders the title as the level 1 heading', () => {
  render(<App />);

  const heading = screen.getByRole('heading', { level: 1, name: 'Golden Fleece Quest' });

  expect(heading).toBeTruthy();
});

test('App renders only one title when rendered a second time in the same file', () => {
  render(<App />);

  const headings = screen.getAllByRole('heading', { level: 1 });

  expect(headings.length).toBe(1);
});
