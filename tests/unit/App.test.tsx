import { renderToStaticMarkup } from 'react-dom/server';

import { App } from '@/app/App';

describe('App', () => {
  it('renders the accepted HMI around the live Phase 3 electrical kernel', () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('EMBRA');
    expect(markup).toContain('Electrical Studio');
    expect(markup).toContain('Settings');
    expect(markup).toContain('Clear');
    expect(markup).toContain('No active alarms');
    expect(markup).not.toContain('Colorway');
    expect(markup).not.toContain('Display');
    expect(markup).not.toContain('Command Gold');
    expect(markup).not.toContain('Indigo Command');
    expect(markup).not.toContain('Matrix Green');
    expect(markup).toContain('Utility A');
    expect(markup).toContain('Operating state');
    expect(markup).not.toContain('Inspection detail');
    expect(markup).toContain('Automation');
    expect(markup).toContain('Active alarms');
    expect(markup).toContain('Failure injection');
    expect(markup).toContain('Paused');
    expect(markup).toContain('00:00:00');
    expect(markup).toContain('0 Active');
    expect(markup).not.toContain('Resolved:');
    expect(markup).not.toContain('Active: full');
    expect(markup).not.toContain('EMMA');
    expect(markup).not.toContain('Appearance');
    expect(markup).not.toContain('Light');
    expect(markup).not.toContain('System');
    expect(markup).not.toContain('Paused · electrical kernel');
    expect(markup).toContain('Electrical simulation initialized');
    expect(markup).toContain('Utility loss');
    expect(markup).toContain('Select Utility A');
    expect(markup).toContain('Fit View');
  });
});
