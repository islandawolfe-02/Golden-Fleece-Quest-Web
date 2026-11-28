import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from '../../src/App';

test('App renders the title', () => {
  render(<App />);

  const heading = screen.getByRole('heading', { name: 'Golden Fleece Quest' });

  expect(heading).toBeTruthy();
});
