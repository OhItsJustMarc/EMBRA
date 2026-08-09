import { useEffect } from 'react';

const visibleRunnerCadenceMs = 125;
const simulationTickMs = 1_000;

interface SimulationRunnerOptions {
  readonly active: boolean;
  readonly speed: number;
  readonly onAdvance: (durationMs: number) => void;
}

/**
 * Drives the shared kernel with fixed simulation-time commands while the HMI Run
 * control is active. Browser time only determines when the next visible update is
 * requested; it never supplies a simulation duration or changes domain state.
 */
export function useSimulationRunner({ active, speed, onAdvance }: SimulationRunnerOptions): void {
  useEffect(() => {
    if (!active) return undefined;

    const handle = window.setTimeout(() => {
      onAdvance(simulationTickMs * speed);
    }, visibleRunnerCadenceMs);

    return () => window.clearTimeout(handle);
  }, [active, onAdvance, speed]);
}
