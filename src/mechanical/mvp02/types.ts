/**
 * Fixed, headless contracts for the MVP 0.2C reference mechanical facility.
 * They represent architecture and static capacity only. Plant automation,
 * instrumentation behavior, failures, and cross-domain demand feedback are
 * intentionally deferred to later approved MVP 0.2 phases.
 */
export type Mvp02MechanicalTrain = 'A' | 'B' | 'COMMON';

export type Mvp02MechanicalAssetKind =
  | 'electrical-boundary'
  | 'switchboard'
  | 'mcc'
  | 'electrical-panel'
  | 'controls-panel'
  | 'pump'
  | 'vfd'
  | 'chiller'
  | 'condenser'
  | 'cooling-tower'
  | 'basin'
  | 'crah'
  | 'air-path'
  | 'header'
  | 'isolation-valve'
  | 'picv'
  | 'minimum-flow-bypass'
  | 'sensor'
  | 'controller'
  | 'circuit'
  | 'fan-group';

export type Mvp02MechanicalMedium =
  'electrical' | 'chilled-water' | 'condenser-water' | 'air' | 'control';

export interface Mvp02MechanicalRating {
  readonly capacityKw?: number;
  readonly flowGpm?: number;
  readonly headFt?: number;
  readonly airflowCfm?: number;
  readonly electricalKw?: number;
  readonly ampacityA?: number;
}

export interface Mvp02MechanicalAsset {
  readonly id: string;
  readonly kind: Mvp02MechanicalAssetKind;
  readonly train: Mvp02MechanicalTrain;
  readonly rating?: Mvp02MechanicalRating;
  /** The matching fixed MVP 0.2 electrical asset; this is an interface, not a runtime coupling. */
  readonly upstreamElectricalAssetId?: 'LV-BUS-A' | 'LV-BUS-B';
  /** Mechanical equipment is statically supplied from this fixed switchboard boundary. */
  readonly electricalConnectionPointId?: 'MECH-SWBD-A' | 'MECH-SWBD-B';
  readonly defaultLead?: boolean;
  readonly commonLoopPump?: boolean;
  /** A normally closed bypass is intentionally excluded from the normal flow path. */
  readonly normallyClosed?: boolean;
}

export interface Mvp02MechanicalConnection {
  readonly id: string;
  readonly fromAssetId: string;
  readonly toAssetId: string;
  readonly medium: Mvp02MechanicalMedium;
  /** When set, the connection follows the referenced physical valve position. */
  readonly switchAssetId?: string;
}

export interface Mvp02MechanicalEngineering {
  readonly definitionId: 'embra-mvp-0.2-reference-facility-mechanical';
  readonly designItLoadKw: 600;
  readonly designCoolingLoadKw: 600;
  readonly chillerCapacityKw: 650;
  readonly crahCapacityKw: 650;
  readonly chwpRatedFlowGpm: 350;
  readonly chwpHeadFt: 75;
  readonly chillerMinimumEvaporatorFlowGpm: 210;
  readonly singleChillerBypassTargetGpm: 225;
  readonly twoChillerMinimumAggregateFlowGpm: 420;
  readonly twoChillerBypassTargetGpm: 450;
  readonly chilledWaterSupplySetpointF: 45;
  readonly chilledWaterReturnDesignF: 57;
  readonly chilledWaterDesignDeltaTF: 12;
  readonly remoteDifferentialPressurePsi: 12;
  readonly chiller1CondenserPumpFlowGpm: 550;
  readonly chiller1CondenserPumpHeadFt: 50;
  readonly chiller1CondenserEnteringWaterF: 95;
  readonly chiller1CondenserLeavingWaterF: 85;
  readonly chiller1CondenserWaterRangeF: 10;
  readonly chiller1DesignOutdoorWetBulbF: 78;
  readonly chiller1CoolingTowerApproachF: 7;
  readonly chiller1CoolingTowerHeatRejectionKw: 800;
  readonly chiller2CircuitCapacityKw: 325;
  readonly chiller2ReferenceOutdoorAirF: 95;
  readonly crahDesignAirflowCfm: 105000;
  readonly crahSupplyAirSetpointF: 72;
  readonly crahReturnAirDesignF: 92;
  readonly crahPicvMaximumFlowGpm: 350;
  readonly mechanicalSwitchboardAmpacityA: 600;
  /** Frozen MVP 0.2D dynamic values; controls import this authority directly. */
  readonly controls: {
    readonly pumpMinimumSpeedPercent: 30;
    readonly pumpStartupSpeedPercent: 60;
    readonly pumpMaximumSpeedPercent: 100;
    readonly pumpRampPercentPerSecond: 10;
    readonly pumpFlowProofMs: 3000;
    readonly pumpLowFlowTripMs: 5000;
    readonly chillerFlowProofMs: 3000;
    readonly chillerLowFlowTripMs: 5000;
    readonly chillerStartMs: 15000;
    readonly chillerStartTimeoutMs: 20000;
    readonly chillerHighChwsDelayMs: 10000;
    readonly chillerStageDelayMs: 10000;
    readonly chillerDestageStableMs: 120000;
    readonly chillerPostFlowMs: 30000;
    readonly chillerLoadingKwPerSecond: 10;
    readonly chillerUnloadingKwPerSecond: 25;
    readonly condenserFlowProofGpm: 450;
    readonly condenserFlowProofMs: 3000;
    readonly condenserLowFlowTripMs: 5000;
    readonly condenserHighWarningMs: 10000;
    readonly condenserHighTripMs: 10000;
    readonly basinLowPercent: 30;
    readonly basinLowLowPercent: 15;
    readonly basinLowWarningMs: 10000;
    readonly basinLowLowTripMs: 5000;
    readonly chiller2CircuitStageMs: 10000;
    readonly chiller2CircuitDestageMs: 60000;
    readonly highAmbientWarningMs: 10000;
    readonly highAmbientTripMs: 30000;
    readonly crahMinimumFanSpeedPercent: 30;
    readonly crahFanRampPercentPerSecond: 15;
    readonly crahStartTimeoutMs: 10000;
    readonly crahAirflowProofMs: 3000;
    readonly crahMinimumAirflowCfm: 25000;
    readonly crahValveRampPercentPerSecond: 20;
    readonly crahValveDisagreementMs: 5000;
    readonly crahCoolingLimitedMs: 10000;
  };
  readonly electrical: {
    readonly chiller1MaximumKw: 120;
    readonly chiller1TypicalAtDesignKw: 111;
    readonly chiller2MaximumKw: 210;
    readonly chiller2TypicalAtDesignKw: 194;
    readonly chwpMaximumKw: 10;
    readonly cwp1MaximumKw: 10;
    readonly coolingTowerFanMaximumKw: 15;
    readonly crahFanMaximumKw: 30;
    readonly controlsAuxiliaryKwPerTrain: 5;
    readonly normalTrainAKw: 154;
    readonly normalTrainBKw: 8;
    readonly trainAOnlyRunningKw: 173;
    readonly trainAOnlySizingKw: 175;
    readonly trainBOnlyRunningKw: 231;
    readonly trainBOnlySizingKw: 235;
    readonly modeledMaximumTrainAKw: 190;
    readonly modeledMaximumTrainBKw: 255;
  };
  readonly ampacity: {
    readonly chiller1A: 225;
    readonly chiller2A: 400;
    readonly mccAA: 100;
    readonly chwp1A: 30;
    readonly cwp1A: 30;
    readonly coolingTowerFanA: 30;
    readonly mccBA: 60;
    readonly chwp2A: 30;
    readonly crahPanelA: 100;
    readonly crahBranchA: 60;
    readonly controlsA: 20;
  };
}

export interface Mvp02MechanicalDefinition {
  readonly id: Mvp02MechanicalEngineering['definitionId'];
  readonly engineering: Mvp02MechanicalEngineering;
  readonly assets: readonly Mvp02MechanicalAsset[];
  readonly connections: readonly Mvp02MechanicalConnection[];
}

/**
 * Static fixture inputs for architectural proving. They are not commands,
 * failure injection, or a replacement for the shared Phase 2 runtime.
 */
export interface Mvp02MechanicalStaticConditions {
  readonly availableElectricalConnectionPointIds?: readonly ('MECH-SWBD-A' | 'MECH-SWBD-B')[];
  readonly unavailableAssetIds?: readonly string[];
  readonly openAssetIds?: readonly string[];
  readonly closedAssetIds?: readonly string[];
}

export interface Mvp02MechanicalAssetProjection {
  readonly assetId: string;
  readonly electricallyAvailable: boolean;
  readonly available: boolean;
}

export interface Mvp02MechanicalPumpChillerPathProjection {
  readonly pumpId: 'CHWP-1' | 'CHWP-2';
  readonly chillerId: 'CHILLER-1' | 'CHILLER-2';
  readonly valid: boolean;
}

export interface Mvp02MechanicalCrahPathProjection {
  readonly crahId: 'CRAH-1' | 'CRAH-2';
  readonly valid: boolean;
}

export interface Mvp02MechanicalStaticProjection {
  readonly definitionId: Mvp02MechanicalDefinition['id'];
  readonly assets: Readonly<Record<string, Mvp02MechanicalAssetProjection>>;
  readonly pumpChillerPaths: readonly Mvp02MechanicalPumpChillerPathProjection[];
  readonly crahPaths: readonly Mvp02MechanicalCrahPathProjection[];
  readonly availablePumpIds: readonly ('CHWP-1' | 'CHWP-2')[];
  readonly availableChillerIds: readonly ('CHILLER-1' | 'CHILLER-2')[];
  readonly availableCrahIds: readonly ('CRAH-1' | 'CRAH-2')[];
  readonly availablePumpFlowGpm: number;
  readonly pumpSupportedCoolingCapacityKw: number;
  readonly chillerCoolingCapacityKw: number;
  readonly crahCoolingCapacityKw: number;
  readonly availableCoolingCapacityKw: number;
  readonly servedDesignCoolingKw: number;
  readonly bottleneck: 'PUMP_FLOW' | 'CHILLER' | 'CRAH' | 'BALANCED' | 'NO_VALID_PATH';
  readonly checksum: string;
}
