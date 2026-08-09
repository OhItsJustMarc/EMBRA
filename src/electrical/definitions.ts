import type { ElectricalFailureId } from '@/electrical/types';

/**
 * Simplified, deterministic engineering values for MVP 0.1. They are not intended
 * for design calculations or protection studies.
 */
export const electricalEngineering = {
  utilityCapacityKw: 2500,
  generatorCapacityKw: 2000,
  transformerCapacityKw: 2500,
  criticalLoadKw: 600,
  mechanicalDistributionKw: 300,
  upsCapacityKw: 750,
  upsBatteryRuntimeAtCriticalLoadMs: 600_000,
  upsBatteryLowPercent: 20,
  breakerOpeningDelayMs: 1_000,
  breakerClosingDelayMs: 1_000,
  mainOpenValidationMs: 1_000,
  utilityLossValidationMs: 3_000,
  generatorStartRequestDelayMs: 2_000,
  generatorCrankMs: 5_000,
  generatorStabilizationMs: 5_000,
  generatorCooldownMs: 10_000,
  generatorMaximumStartAttempts: 3,
  transferTimeoutMs: 45_000,
} as const;

export const electricalFailureIds = [
  'utility-unavailable',
  'generator-failed-to-start',
  'main-breaker-failed-to-open',
  'main-breaker-failed-to-close',
  'generator-breaker-failed-to-open',
  'generator-breaker-failed-to-close',
  'breaker-control-power-loss',
  'main-breaker-false-open',
  'main-breaker-false-closed',
  'generator-breaker-false-open',
  'generator-breaker-false-closed',
  'breaker-trip-lockout',
  'ups-battery-low',
  'ups-battery-depleted',
  'ups-overload',
  'ups-failed',
  'electrical-source-overload',
  'transfer-automation-timeout',
] as const satisfies readonly ElectricalFailureId[];

export const electricalAlarmDefinitions = [
  ['utility-source-unavailable', 'CRITICAL', 'Utility source unavailable'],
  ['critical-bus-deenergized', 'CRITICAL', 'Critical Bus A de-energized'],
  ['generator-failed-to-start', 'CRITICAL', 'Generator failed to start'],
  ['generator-unavailable-during-transfer', 'WARNING', 'Generator unavailable during transfer'],
  ['main-breaker-failed-to-open', 'CRITICAL', 'Main breaker failed to open'],
  ['generator-breaker-failed-to-close', 'CRITICAL', 'Generator breaker failed to close'],
  ['breaker-position-disagreement', 'WARNING', 'Breaker position disagreement'],
  ['breaker-control-power-unavailable', 'WARNING', 'Breaker control power unavailable'],
  ['breaker-trip-lockout', 'CRITICAL', 'Breaker trip or lockout'],
  ['prohibited-parallel-close-attempt', 'CRITICAL', 'Prohibited parallel close attempt'],
  ['ups-on-battery', 'ADVISORY', 'UPS on battery'],
  ['ups-battery-low', 'WARNING', 'UPS battery low'],
  ['ups-battery-depleted', 'CRITICAL', 'UPS battery depleted'],
  ['ups-overload', 'WARNING', 'UPS overload'],
  ['electrical-overload', 'WARNING', 'Electrical source overload'],
  ['transfer-sequence-timeout', 'CRITICAL', 'Transfer sequence timeout'],
] as const;
