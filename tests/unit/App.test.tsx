import { renderToStaticMarkup } from 'react-dom/server';

import { App } from '@/app/App';

describe('App', () => {
  it('renders the Phase 0 smoke-test page', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('Offline foundation ready');
    expect(markup).toContain('local persistence');
  });
});
