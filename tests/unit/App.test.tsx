import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';

function renderApp(): void {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

test('App renders the title as the level 1 heading', () => {
  renderApp();

  const heading = screen.getByRole('heading', { level: 1, name: 'Golden Fleece Quest' });

  expect(heading).toBeTruthy();
});

test('App renders only one title when rendered a second time in the same file', () => {
  renderApp();

  const headings = screen.getAllByRole('heading', { level: 1 });

  expect(headings.length).toBe(1);
});
