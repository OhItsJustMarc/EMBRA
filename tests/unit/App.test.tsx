import { renderToStaticMarkup } from 'react-dom/server';

import { App } from '@/app/App';

describe('App', () => {
  it('renders the accepted HMI around the live Phase 3 electrical kernel', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('Critical Facilities Lab');
    expect(markup).toContain('EMMA MVP 0.1');
    expect(markup).toContain('Electrical &amp; Mechanical Mastery Application');
    expect(markup).toContain('Electrical Studio');
    expect(markup).toContain('Colorway');
    expect(markup).toContain('Appearance');
    expect(markup).toContain('Command Gold');
    expect(markup).toContain('Indigo Command');
    expect(markup).not.toContain('Matrix Green');
    expect(markup).toContain('Equipment faceplate');
    expect(markup).toContain('Automation');
    expect(markup).toContain('Active alarms');
    expect(markup).toContain('Failure injection');
    expect(markup).toContain('Paused');
    expect(markup).toContain('00:00:00');
    expect(markup).toContain('0 Active');
    expect(markup).not.toContain('Paused · electrical kernel');
    expect(markup).toContain('Electrical simulation initialized');
    expect(markup).toContain('Utility loss');
    expect(markup).toContain('Select Utility A');
    expect(markup).toContain('Fit View');
  });
});
