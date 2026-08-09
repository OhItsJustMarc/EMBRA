import { mechanicalEngineering } from '@/mechanical/definitions';
import type {
  MechanicalDerivedState,
  MechanicalDomainState,
  MechanicalFailureId,
} from '@/mechanical/types';

export type MechanicalFailureStates = Readonly<Record<MechanicalFailureId, boolean>>;

/** Deterministic boolean-gated fixed topology solver; it is not a hydraulic calculation. */
export function solveMechanicalTopology(
  state: MechanicalDomainState,
  electricalPowerAvailable: boolean,
  failures: MechanicalFailureStates,
): MechanicalDerivedState {
  const pumpPower = electricalPowerAvailable && !failures['pump-electrical-power-loss'];
  const pumpRunning = state.pump.state === 'RUNNING' && pumpPower && !failures['pump-trip'];
  const valvePosition = failures['valve-failed-open']
    ? 100
    : failures['valve-failed-closed']
      ? 0
      : state.valve.physicalPositionPercent;
  const valvePathOpen = valvePosition >= mechanicalEngineering.minimumValveOpenPercent;
  const flowIndicated = pumpRunning && state.pump.flowConfirmed && !failures['flow-switch-failed'];
  const flowAvailable = flowIndicated && valvePathOpen;
  const chillerAvailable =
    ['AVAILABLE', 'LOADED', 'LIMITED'].includes(state.chiller.state) &&
    electricalPowerAvailable &&
    !failures['chiller-trip'];
  const crahAirflowAvailable =
    state.crah.fanRunning && electricalPowerAvailable && !failures['crah-fan-failed'];
  const crahCoolingAvailable = crahAirflowAvailable && flowAvailable && chillerAvailable;
  const nominalCoolingCapacityKw = Math.min(
    mechanicalEngineering.chillerCapacityKw,
    mechanicalEngineering.crahCapacityKw,
  );
  const availableCoolingCapacityKw = crahCoolingAvailable
    ? failures['chiller-capacity-limited']
      ? (nominalCoolingCapacityKw * mechanicalEngineering.capacityLimitedDeratePercent) / 100
      : nominalCoolingCapacityKw
    : 0;
  const blockingDependency = !electricalPowerAvailable
    ? 'Mechanical Distribution electrical power is unavailable.'
    : !pumpRunning
      ? 'Chilled-Water Pump 1 is not running.'
      : !state.pump.flowConfirmed || failures['flow-switch-failed']
        ? 'Flow confirmation is unavailable.'
        : !valvePathOpen
          ? 'Control Valve does not provide the required path.'
          : !chillerAvailable
            ? 'Chiller 1 is not available.'
            : !crahAirflowAvailable
              ? 'CRAH 1 airflow is not available.'
              : 'All fixed-train dependencies are available.';

  return {
    electricalPowerAvailable,
    pumpAvailable:
      pumpPower && !['TRIPPED', 'FAILED_TO_START', 'UNAVAILABLE'].includes(state.pump.state),
    pumpRunning,
    flowIndicated,
    flowAvailable,
    supplyHeaderAvailable: flowAvailable,
    returnHeaderAvailable: flowAvailable,
    valvePathOpen,
    validChilledWaterPath: flowAvailable,
    chillerAvailable,
    availableCoolingCapacityKw,
    crahAirflowAvailable,
    crahCoolingAvailable,
    flowLps: flowAvailable ? mechanicalEngineering.nominalFlowLps : 0,
    blockingDependency,
    operatingStatus:
      crahCoolingAvailable && !failures['chiller-capacity-limited']
        ? 'NORMAL'
        : crahAirflowAvailable || flowAvailable
          ? 'LIMITED'
          : 'UNAVAILABLE',
  };
}
