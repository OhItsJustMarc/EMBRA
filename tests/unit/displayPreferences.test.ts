import {
  getInteractionCapabilities,
  resolveInteractionMode,
  resolveMotionMode,
  type InteractionCapabilities,
} from '@/app/displayPreferences';

const desktop: InteractionCapabilities = {
  primaryPointer: 'fine',
  hover: true,
  anyCoarsePointer: false,
  maxTouchPoints: 0,
  viewportWidth: 1920,
  viewportHeight: 1080,
};

describe('display preferences', () => {
  it('resolves Auto interaction from primary input capability rather than an operating system', () => {
    expect(resolveInteractionMode('auto', desktop)).toBe('desktop');
    expect(
      resolveInteractionMode('auto', {
        ...desktop,
        primaryPointer: 'coarse',
        hover: false,
        anyCoarsePointer: true,
        maxTouchPoints: 5,
        viewportWidth: 1280,
        viewportHeight: 800,
      }),
    ).toBe('touch');
    expect(
      resolveInteractionMode('auto', {
        ...desktop,
        anyCoarsePointer: true,
        maxTouchPoints: 10,
      }),
    ).toBe('desktop');
  });

  it('allows a manual interaction override without changing capability input', () => {
    expect(resolveInteractionMode('touch', desktop)).toBe('touch');
    expect(resolveInteractionMode('desktop', { ...desktop, primaryPointer: 'coarse' })).toBe(
      'desktop',
    );
  });

  it('uses reduced presentation motion when the operating system requests it', () => {
    expect(resolveMotionMode('full', false)).toBe('full');
    expect(resolveMotionMode('reduced', false)).toBe('reduced');
    expect(resolveMotionMode('off', false)).toBe('off');
    expect(resolveMotionMode('full', true)).toBe('reduced');
  });

  it('uses safe desktop defaults when optional browser media-query APIs are unavailable', () => {
    expect(getInteractionCapabilities()).toEqual({
      primaryPointer: 'none',
      hover: false,
      anyCoarsePointer: false,
      maxTouchPoints: 0,
      viewportWidth: 0,
      viewportHeight: 0,
    });
  });
});
