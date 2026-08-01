import { renderToStaticMarkup } from 'react-dom/server';

import { App } from '@/app/App';

describe('App', () => {
  it('renders the Phase 1 engineering HMI with read-only mock state', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('Critical Facilities Lab');
    expect(markup).toContain('Electrical Studio');
    expect(markup).toContain('Appearance');
    expect(markup).toContain('Follow system');
    expect(markup).toContain('Cobalt Control');
    expect(markup).toContain('Technical Paper');
    expect(markup).toContain('Equipment faceplate');
    expect(markup).toContain('Automation');
    expect(markup).toContain('Active alarms');
    expect(markup).toContain('Failure injection');
    expect(markup).toContain('read-only mocked state');
    expect(markup).toContain('Select Utility A');
    expect(markup).toContain('Fit View');
  });
});
