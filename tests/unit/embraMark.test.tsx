import { renderToStaticMarkup } from 'react-dom/server';

import { EmbraMark } from '@/app/components/EmbraMark';

describe('EmbraMark', () => {
  it('uses the compact open-break cut below 32px', () => {
    const markup = renderToStaticMarkup(<EmbraMark size={16} />);

    expect(markup).toContain('width="16"');
    expect(markup).toContain('aria-label="EMBRA"');
    expect(markup).toContain('x="52" y="35" width="15" height="30"');
  });

  it('separates a live alarm break from the desaturated structure', () => {
    const markup = renderToStaticMarkup(<EmbraMark state="alarm" />);

    expect(markup).toContain('fill="#8A5560"');
    expect(markup).toContain('fill="var(--state-alarm, #FF5C5C)"');
    expect(markup).not.toContain('var(--brand-structure, #FFC233)');
  });
});
