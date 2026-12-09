// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import Playground from './Playground.svelte';

vi.mock('./markdown', () => ({
  renderMarkdown: () => {
    throw new Error('renderer exploded');
  },
}));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

test('reports a render failure as a display error, not a network error', async () => {
  const user = userEvent.setup();
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ success: true, data: { markdown: '# Hi' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    ),
  );
  render(Playground, {
    props: {
      init: { endpoint: '/crawl', exampleUrls: ['https://example.com'] },
      baseUrl: 'http://localhost:3000',
    },
  });

  await user.type(screen.getByLabelText('Page URL'), 'https://example.com');
  await user.click(screen.getByRole('button', { name: 'Start crawling' }));

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Display error');
  expect(alert).toHaveTextContent('could not be displayed');
  expect(alert).not.toHaveTextContent('Network');
});
