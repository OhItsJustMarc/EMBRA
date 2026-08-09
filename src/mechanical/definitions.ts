import type { MechanicalFailureId } from '@/mechanical/types';

/**
 * Simplified fixed-train values for MVP training use only. They deliberately avoid
 * pump curves, hydraulic balancing, thermodynamics, and apparent measurement precision.
 */
export const mechanicalEngineering = {
  nominalFlowLps: 45,
  pumpStartDelayMs: 2_000,
  pumpFlowConfirmationMs: 1_000,
  pumpStartTimeoutMs: 6_000,
  valveOpeningDelayMs: 1_000,
  valveClosingDelayMs: 1_000,
  chillerStartDelayMs: 5_000,
  chillerEnableTimeoutMs: 12_000,
  crahFanStartDelayMs: 1_000,
  restartValidationMs: 2_000,
  restartTimeoutMs: 30_000,
  chillerCapacityKw: 900,
  crahCapacityKw: 800,
  capacityLimitedDeratePercent: 50,
  minimumValveOpenPercent: 10,
} as const;

export const mechanicalFailureIds = [
  'pump-failed-to-start',
  'pump-trip',
  'pump-electrical-power-loss',
  'pump-false-running-indication',
  'flow-switch-failed',
  'valve-failed-open',
  'valve-failed-closed',
  'valve-stuck',
  'valve-false-indication',
  'chiller-failed-to-enable',
  'chiller-trip',
  'chiller-capacity-limited',
  'crah-fan-failed',
  'mechanical-control-power-loss',
  'mechanical-restart-timeout',
] as const satisfies readonly MechanicalFailureId[];

export const mechanicalAlarmDefinitions = [
  ['pump-failed-to-start', 'CRITICAL', 'Chilled-Water Pump 1 failed to start'],
  ['pump-tripped', 'CRITICAL', 'Chilled-Water Pump 1 tripped'],
  ['pump-state-disagreement', 'WARNING', 'Chilled-Water Pump 1 state indication disagreement'],
  ['mechanical-power-unavailable', 'WARNING', 'Mechanical distribution power unavailable'],
  ['loss-of-flow', 'CRITICAL', 'Chilled-water flow unavailable'],
  ['flow-indication-disagreement', 'WARNING', 'Flow indication disagreement'],
  ['valve-failure', 'WARNING', 'Chilled-water control valve failure'],
  ['valve-position-disagreement', 'WARNING', 'Valve position disagreement'],
  ['chiller-failed-to-enable', 'CRITICAL', 'Chiller 1 failed to enable'],
  ['chiller-tripped', 'CRITICAL', 'Chiller 1 tripped'],
  ['cooling-capacity-limited', 'WARNING', 'Chilled-water cooling capacity limited'],
  ['crah-airflow-failure', 'WARNING', 'CRAH 1 airflow failure'],
  ['cooling-unavailable', 'CRITICAL', 'CRAH cooling unavailable'],
  ['mechanical-automation-timeout', 'CRITICAL', 'Mechanical restart automation timeout'],
] as const;
