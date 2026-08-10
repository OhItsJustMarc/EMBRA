import { getFaceplateStateDivergences, getFailurePresentationLabel } from '@/app/hmiPresentation';

describe('getFailurePresentationLabel', () => {
  it('uses only the existing operator failure-control wording', () => {
    expect(getFailurePresentationLabel('valve-false-indication')).toBe('Valve false indication');
    expect(getFailurePresentationLabel('utility-unavailable')).toBe('Utility loss');
    expect(getFailurePresentationLabel('unmapped-failure')).toBeUndefined();
  });
});

describe('getFaceplateStateDivergences', () => {
  it('keeps a healthy UPS state matrix restrained when all sources agree', () => {
    expect(
      getFaceplateStateDivergences({
        id: 'UPS-A',
        commandedState: 'online',
        physicalState: 'ONLINE',
        indicatedState: 'Online',
        controllerObservedState: 'ONLINE',
      }),
    ).toEqual([]);
  });

  it('identifies a commanded and physical breaker disagreement', () => {
    expect(
      getFaceplateStateDivergences({
        id: 'MAIN-A',
        commandedState: 'open',
        physicalState: 'closed',
        indicatedState: 'closed',
        controllerObservedState: 'closed',
      }),
    ).toEqual([
      {
        id: 'commanded-physical',
        fields: ['commanded', 'physical'],
        label: 'Commanded differs from Physical',
      },
    ]);
  });

  it('identifies a physical and indicated valve disagreement after normalizing positions', () => {
    expect(
      getFaceplateStateDivergences({
        id: 'CHW-VALVE-1',
        commandedState: '100% open',
        physicalState: '100% OPEN',
        indicatedState: '0% open',
        controllerObservedState: '100% open',
      }),
    ).toEqual([
      {
        id: 'physical-indicated',
        fields: ['physical', 'indicated'],
        label: 'Physical differs from Indicated',
      },
    ]);
  });

  it('orders multiple meaningful divergences deterministically', () => {
    expect(
      getFaceplateStateDivergences({
        id: 'GEN-BREAKER-A',
        commandedState: 'open',
        physicalState: 'closed',
        indicatedState: 'open',
        controllerObservedState: 'open',
      }),
    ).toEqual([
      {
        id: 'commanded-physical',
        fields: ['commanded', 'physical'],
        label: 'Commanded differs from Physical',
      },
      {
        id: 'physical-indicated',
        fields: ['physical', 'indicated'],
        label: 'Physical differs from Indicated',
      },
      {
        id: 'controller-observed-physical',
        fields: ['controller-observed', 'physical'],
        label: 'Controller observed differs from Physical',
      },
    ]);
  });

  it('ignores a utility commanded placeholder rather than reporting a false divergence', () => {
    expect(
      getFaceplateStateDivergences({
        id: 'UTILITY-A',
        commandedState: 'available',
        physicalState: 'unavailable',
        indicatedState: 'unavailable',
        controllerObservedState: 'unavailable',
      }),
    ).toEqual([]);
  });
});
