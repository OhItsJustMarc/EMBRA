/**
 * Fixed, headless contracts for the MVP 0.2A reference electrical facility.
 * They represent topology and static projections only; operational controls
 * belong to MVP 0.2B.
 */
export type Mvp02ElectricalTrain = 'A' | 'B' | 'SHARED';
export type Mvp02VoltageV = 13200 | 480 | 208;
export type Mvp02AssetKind =
  | 'source'
  | 'service'
  | 'feeder'
  | 'breaker'
  | 'bus'
  | 'generator'
  | 'transformer'
  | 'ups'
  | 'switchboard'
  | 'pdu'
  | 'busway'
  | 'rpp'
  | 'tap'
  | 'rack'
  | 'rack-pdu'
  | 'psu'
  | 'sts'
  | 'load'
  | 'mechanical-switchboard';

export type Mvp02SourceId = 'PUBLIC-UTILITY' | 'GEN-A' | 'GEN-B';
export type Mvp02StsSource = 'A' | 'B' | 'NONE';

export interface Mvp02ElectricalRating {
  readonly capacityKw?: number;
  readonly ratingKva?: number;
  readonly ampacityA?: number;
  readonly inputAmpacityA?: number;
  readonly outputAmpacityA?: number;
}

export interface Mvp02ElectricalAsset {
  readonly id: string;
  readonly kind: Mvp02AssetKind;
  readonly train: Mvp02ElectricalTrain;
  readonly inputVoltageV?: Mvp02VoltageV;
  readonly outputVoltageV?: Mvp02VoltageV;
  readonly rating?: Mvp02ElectricalRating;
  readonly normallyOpen?: boolean;
  readonly sourceId?: Mvp02SourceId;
}

export interface Mvp02ElectricalConnection {
  readonly id: string;
  readonly fromAssetId: string;
  readonly toAssetId: string;
  readonly voltageV: Mvp02VoltageV;
  readonly switchAssetId?: string;
  readonly stsSource?: Exclude<Mvp02StsSource, 'NONE'>;
}

export interface Mvp02ElectricalLoad {
  readonly id: string;
  readonly kind: 'dual-cord' | 'single-cord';
  readonly demandKw: number;
  readonly pathAAssetId?: string;
  readonly pathBAssetId?: string;
  readonly outputAssetId?: string;
}

export interface Mvp02ElectricalEngineering {
  readonly definitionId: 'embra-mvp-0.2-reference-facility-electrical';
  readonly nominalMvVoltageV: 13200;
  readonly nominalLvVoltageV: 480;
  readonly nominalItVoltageV: 208;
  readonly facilitySizingPowerFactor: 0.9;
  readonly utilityFeederAmpacityA: 1200;
  readonly generatorCapacityKw: 1000;
  readonly generatorRatingKva: 1250;
  readonly transformerRatingKva: 1500;
  readonly transformerUsableCapacityKw: 1350;
  readonly lvBusAmpacityA: 2000;
  readonly upsCapacityKw: 750;
  readonly upsSwitchboardAmpacityA: 1200;
  readonly pduRatingKva: 625;
  readonly pduPrimaryAmpacityA: 800;
  readonly pduSecondaryAmpacityA: 2000;
  readonly buswayAmpacityA: 1600;
  readonly rppAmpacityA: 225;
  readonly stsAmpacityA: 250;
  readonly pduSingleRatingKva: 150;
  readonly pduSinglePrimaryAmpacityA: 225;
  readonly pduSingleSecondaryAmpacityA: 600;
  readonly rppSingleAmpacityA: 400;
  readonly mechanicalSwitchboardAmpacityA: 600;
  readonly rackCount: 30;
  readonly rackLoadKw: 15;
  readonly rackPduAmpacityA: 60;
  readonly dualCordRackLoadKw: 450;
  readonly dualCordNetworkLoadKw: 50;
  readonly stsSingleCordLoadKw: 100;
  readonly totalItLoadKw: 600;
  readonly normalTrainALoadKw: 350;
  readonly normalTrainBLoadKw: 250;
  /**
   * Frozen 0.2B controls and instrumentation settings. Keeping them alongside
   * the physical/rating definition prevents the runtime and tests from
   * maintaining a second, drifting copy of the reference values.
   */
  readonly controls: {
    readonly breakerMotionMs: 1000;
    readonly breakerDisagreementMs: 500;
    readonly utilityLossValidationMs: 3000;
    readonly utilityRecoveryGoodMs: 5000;
    readonly generatorStartRequestMs: 2000;
    readonly generatorCrankMs: 5000;
    readonly generatorStabilizationMs: 5000;
    readonly generatorMaxAttempts: 3;
    readonly transferVerificationMs: 1000;
    readonly transformerOverloadMs: 10000;
    readonly transformerTripTemperatureC: 200;
    readonly transformerTripTemperatureMs: 5000;
    readonly feederOverloadMs: 5000;
    readonly upsBatteryRuntimeAtFullLoadMs: 600000;
    readonly upsBatteryLowPercent: 20;
    readonly upsNormalOverloadMs: 600000;
    readonly upsSevereOverloadMs: 60000;
    readonly upsInstantOverloadMs: 200;
    readonly stsSourceValidationMs: 20;
    readonly stsSyncValidationMs: 100;
    readonly stsRetransferStableMs: 3000;
    readonly stsTransferInhibitA: 312.5;
    readonly stsTransferInhibitMs: 20;
    readonly stsResetInhibitMs: 3000;
    readonly analogDisagreementMs: 5000;
    readonly meterTolerance: {
      readonly voltagePercent: 0.5;
      readonly currentPercent: 1;
      readonly powerPercent: 1;
      readonly frequencyHz: 0.02;
      readonly phaseAngleDegrees: 1;
      readonly transformerTemperatureC: 2;
    };
  };
}

export interface Mvp02ElectricalDefinition {
  readonly id: Mvp02ElectricalEngineering['definitionId'];
  readonly engineering: Mvp02ElectricalEngineering;
  readonly assets: readonly Mvp02ElectricalAsset[];
  readonly connections: readonly Mvp02ElectricalConnection[];
  readonly loads: readonly Mvp02ElectricalLoad[];
}

/**
 * Static fixture inputs, not commands. They support topology/capacity proving
 * in 0.2A without introducing 0.2B controller or transfer behavior.
 */
export interface Mvp02ElectricalStaticConditions {
  readonly availableSources?: Partial<Readonly<Record<Mvp02SourceId, boolean>>>;
  readonly openSwitchAssetIds?: readonly string[];
  readonly closedSwitchAssetIds?: readonly string[];
  /** Dynamic controls may make a fixed asset unavailable without changing topology. */
  readonly unavailableAssetIds?: readonly string[];
  readonly stsSelectedSource?: Mvp02StsSource;
}

export interface Mvp02ElectricalAssetProjection {
  readonly assetId: string;
  readonly energized: boolean;
  readonly nominalVoltageV?: Mvp02VoltageV;
  readonly suppliedBy: readonly Mvp02SourceId[];
}

export interface Mvp02ElectricalLoadProjection {
  readonly loadId: string;
  readonly demandKw: number;
  readonly servedKw: number;
  readonly unservedKw: number;
  readonly availability: 'DUAL_PATH' | 'SINGLE_PATH_A' | 'SINGLE_PATH_B' | 'NO_VALID_PATH';
  readonly allocatedKw: Readonly<Record<'A' | 'B', number>>;
}

export interface Mvp02ElectricalTrainProjection {
  readonly train: 'A' | 'B';
  readonly energized: boolean;
  readonly connectedLoadKw: number;
  readonly availableCapacityKw: number;
  readonly loadingPercent: number;
}

export interface Mvp02ElectricalStaticProjection {
  readonly definitionId: Mvp02ElectricalDefinition['id'];
  readonly assets: Readonly<Record<string, Mvp02ElectricalAssetProjection>>;
  readonly loads: readonly Mvp02ElectricalLoadProjection[];
  readonly trains: Readonly<Record<'A' | 'B', Mvp02ElectricalTrainProjection>>;
  readonly totalItDemandKw: number;
  readonly deliveredItLoadKw: number;
  readonly unservedItLoadKw: number;
  readonly sourceConflictAssetIds: readonly string[];
  readonly checksum: string;
}
