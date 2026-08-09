import { electricalEngineering } from '@/electrical/definitions';
import type {
  ElectricalDerivedState,
  ElectricalDomainState,
  ElectricalFailureId,
} from '@/electrical/types';

export type ElectricalFailureStates = Readonly<Record<ElectricalFailureId, boolean>>;

function isClosed(state: ElectricalDomainState, breakerId: 'MAIN-A' | 'GEN-BREAKER-A'): boolean {
  return state.breakers[breakerId].physicalState === 'closed';
}

/** Fixed-topology, steady-state energized-path calculation. */
export function solveElectricalTopology(
  state: ElectricalDomainState,
  failures: ElectricalFailureStates,
): ElectricalDerivedState {
  const utilityAvailable =
    state.utility.commandedState === 'available' && !failures['utility-unavailable'];
  const generatorAvailable = ['AVAILABLE', 'LOADED'].includes(state.generator.state);
  const utilityConducting = utilityAvailable && isClosed(state, 'MAIN-A');
  const utilityPathConducting =
    utilityConducting && state.transformer.physicalState === 'energized';
  const generatorConducting = generatorAvailable && isClosed(state, 'GEN-BREAKER-A');
  const prohibitedParallel = utilityPathConducting && generatorConducting;
  const criticalBusEnergized =
    !prohibitedParallel && (utilityPathConducting || generatorConducting);
  const activeSource = criticalBusEnergized
    ? utilityPathConducting
      ? 'Utility A'
      : 'Generator A'
    : 'None';
  const criticalLoadConnected = state.ups.outputAvailable;
  const mechanicalDistributionEnergized = criticalBusEnergized;
  const connectedLoadKw =
    (criticalLoadConnected ? electricalEngineering.criticalLoadKw : 0) +
    (mechanicalDistributionEnergized ? electricalEngineering.mechanicalDistributionKw : 0);
  const normalCapacity =
    activeSource === 'Utility A'
      ? electricalEngineering.utilityCapacityKw
      : activeSource === 'Generator A'
        ? electricalEngineering.generatorCapacityKw
        : 0;
  const availableCapacityKw = failures['electrical-source-overload']
    ? Math.min(normalCapacity, 500)
    : normalCapacity;
  const loadingPercent =
    availableCapacityKw === 0 ? 0 : Math.round((connectedLoadKw / availableCapacityKw) * 100);

  return {
    utilityAvailable,
    utilityConducting,
    generatorAvailable,
    generatorConducting,
    prohibitedParallel,
    criticalBusEnergized,
    activeSource,
    connectedLoadKw,
    availableCapacityKw,
    loadingPercent,
    sourceOverload: connectedLoadKw > availableCapacityKw && availableCapacityKw > 0,
    upsInputAvailable: criticalBusEnergized,
    criticalLoadEnergized: criticalLoadConnected,
    mechanicalDistributionEnergized,
  };
}
