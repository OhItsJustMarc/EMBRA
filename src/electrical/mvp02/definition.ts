import type {
  Mvp02ElectricalAsset,
  Mvp02ElectricalConnection,
  Mvp02ElectricalDefinition,
  Mvp02ElectricalEngineering,
  Mvp02ElectricalLoad,
} from '@/electrical/mvp02/types';
import { freezeValue } from '@/simulation/immutable';

/**
 * Sole executable authority for MVP 0.2A electrical engineering values and
 * fixed built-in topology. Solvers and tests consume this object directly.
 * Historical MVP 0.1 JSON/definitions remain separate compatibility records.
 */
export const mvp02ElectricalEngineering = {
  definitionId: 'embra-mvp-0.2-reference-facility-electrical',
  nominalMvVoltageV: 13200,
  nominalLvVoltageV: 480,
  nominalItVoltageV: 208,
  facilitySizingPowerFactor: 0.9,
  utilityFeederAmpacityA: 1200,
  generatorCapacityKw: 1000,
  generatorRatingKva: 1250,
  transformerRatingKva: 1500,
  transformerUsableCapacityKw: 1350,
  lvBusAmpacityA: 2000,
  upsCapacityKw: 750,
  upsSwitchboardAmpacityA: 1200,
  pduRatingKva: 625,
  pduPrimaryAmpacityA: 800,
  pduSecondaryAmpacityA: 2000,
  buswayAmpacityA: 1600,
  rppAmpacityA: 225,
  stsAmpacityA: 250,
  pduSingleRatingKva: 150,
  pduSinglePrimaryAmpacityA: 225,
  pduSingleSecondaryAmpacityA: 600,
  rppSingleAmpacityA: 400,
  mechanicalSwitchboardAmpacityA: 600,
  rackCount: 30,
  rackLoadKw: 15,
  rackPduAmpacityA: 60,
  dualCordRackLoadKw: 450,
  dualCordNetworkLoadKw: 50,
  stsSingleCordLoadKw: 100,
  totalItLoadKw: 600,
  normalTrainALoadKw: 350,
  normalTrainBLoadKw: 250,
  controls: {
    breakerMotionMs: 1_000,
    breakerDisagreementMs: 500,
    utilityLossValidationMs: 3_000,
    utilityRecoveryGoodMs: 5_000,
    generatorStartRequestMs: 2_000,
    generatorCrankMs: 5_000,
    generatorStabilizationMs: 5_000,
    generatorMaxAttempts: 3,
    transferVerificationMs: 1_000,
    transformerOverloadMs: 10_000,
    transformerTripTemperatureC: 200,
    transformerTripTemperatureMs: 5_000,
    feederOverloadMs: 5_000,
    upsBatteryRuntimeAtFullLoadMs: 600_000,
    upsBatteryLowPercent: 20,
    upsNormalOverloadMs: 600_000,
    upsSevereOverloadMs: 60_000,
    upsInstantOverloadMs: 200,
    stsSourceValidationMs: 20,
    stsSyncValidationMs: 100,
    stsRetransferStableMs: 3_000,
    stsTransferInhibitA: 312.5,
    stsTransferInhibitMs: 20,
    stsResetInhibitMs: 3_000,
    analogDisagreementMs: 5_000,
    meterTolerance: {
      voltagePercent: 0.5,
      currentPercent: 1,
      powerPercent: 1,
      frequencyHz: 0.02,
      phaseAngleDegrees: 1,
      transformerTemperatureC: 2,
    },
  },
} as const satisfies Mvp02ElectricalEngineering;

const e = mvp02ElectricalEngineering;
const it = e.nominalItVoltageV;

function asset(assetDefinition: Mvp02ElectricalAsset): Mvp02ElectricalAsset {
  return assetDefinition;
}

function connection(connectionDefinition: Mvp02ElectricalConnection): Mvp02ElectricalConnection {
  return connectionDefinition;
}

function rackId(index: number): string {
  return `RACK-${String(index).padStart(2, '0')}`;
}

const coreAssets = [
  asset({
    id: 'PUBLIC-UTILITY',
    kind: 'source',
    train: 'SHARED',
    outputVoltageV: e.nominalMvVoltageV,
    sourceId: 'PUBLIC-UTILITY',
  }),
  asset({
    id: 'UTILITY-SERVICE',
    kind: 'service',
    train: 'SHARED',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
  }),
  asset({
    id: 'UTILITY-FEEDER-A',
    kind: 'feeder',
    train: 'A',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'UTILITY-FEEDER-B',
    kind: 'feeder',
    train: 'B',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'CB-UA',
    kind: 'breaker',
    train: 'A',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'CB-UB',
    kind: 'breaker',
    train: 'B',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'MV-BUS-A',
    kind: 'bus',
    train: 'A',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'MV-BUS-B',
    kind: 'bus',
    train: 'B',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'CB-TIE-MV',
    kind: 'breaker',
    train: 'SHARED',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
    normallyOpen: true,
  }),
  asset({
    id: 'GEN-A',
    kind: 'generator',
    train: 'A',
    outputVoltageV: e.nominalMvVoltageV,
    rating: { capacityKw: e.generatorCapacityKw, ratingKva: e.generatorRatingKva },
    sourceId: 'GEN-A',
  }),
  asset({
    id: 'GEN-B',
    kind: 'generator',
    train: 'B',
    outputVoltageV: e.nominalMvVoltageV,
    rating: { capacityKw: e.generatorCapacityKw, ratingKva: e.generatorRatingKva },
    sourceId: 'GEN-B',
  }),
  asset({
    id: 'CB-GA',
    kind: 'breaker',
    train: 'A',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'CB-GB',
    kind: 'breaker',
    train: 'B',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'CB-XA',
    kind: 'breaker',
    train: 'A',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'CB-XB',
    kind: 'breaker',
    train: 'B',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalMvVoltageV,
    rating: { ampacityA: e.utilityFeederAmpacityA },
  }),
  asset({
    id: 'XFMR-A',
    kind: 'transformer',
    train: 'A',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { capacityKw: e.transformerUsableCapacityKw, ratingKva: e.transformerRatingKva },
  }),
  asset({
    id: 'XFMR-B',
    kind: 'transformer',
    train: 'B',
    inputVoltageV: e.nominalMvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { capacityKw: e.transformerUsableCapacityKw, ratingKva: e.transformerRatingKva },
  }),
  asset({
    id: 'CB-LVA',
    kind: 'breaker',
    train: 'A',
    inputVoltageV: e.nominalLvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { ampacityA: e.lvBusAmpacityA },
  }),
  asset({
    id: 'CB-LVB',
    kind: 'breaker',
    train: 'B',
    inputVoltageV: e.nominalLvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { ampacityA: e.lvBusAmpacityA },
  }),
  asset({
    id: 'LV-BUS-A',
    kind: 'bus',
    train: 'A',
    inputVoltageV: e.nominalLvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { ampacityA: e.lvBusAmpacityA },
  }),
  asset({
    id: 'LV-BUS-B',
    kind: 'bus',
    train: 'B',
    inputVoltageV: e.nominalLvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { ampacityA: e.lvBusAmpacityA },
  }),
] as const;

function createUpsTrainAssets(train: 'A' | 'B'): readonly Mvp02ElectricalAsset[] {
  const suffix = train;
  const id = (name: string) => `${name}-${suffix}`;
  return [
    asset({
      id: id('UPS'),
      kind: 'ups',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { capacityKw: e.upsCapacityKw },
    }),
    asset({
      id: id('UIB'),
      kind: 'breaker',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.upsSwitchboardAmpacityA },
    }),
    asset({
      id: id('BIB'),
      kind: 'breaker',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.upsSwitchboardAmpacityA },
      normallyOpen: true,
    }),
    asset({ id: id('BCB'), kind: 'breaker', train, normallyOpen: true }),
    asset({
      id: id('SSIB'),
      kind: 'breaker',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.upsSwitchboardAmpacityA },
      normallyOpen: true,
    }),
    asset({
      id: id('UOB'),
      kind: 'breaker',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.upsSwitchboardAmpacityA },
    }),
    asset({
      id: id('MBB'),
      kind: 'breaker',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.upsSwitchboardAmpacityA },
      normallyOpen: true,
    }),
    asset({
      id: id('UPS-OUT-SWBD'),
      kind: 'switchboard',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.upsSwitchboardAmpacityA },
    }),
    asset({
      id: id('PDU'),
      kind: 'pdu',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalItVoltageV,
      rating: {
        ratingKva: e.pduRatingKva,
        inputAmpacityA: e.pduPrimaryAmpacityA,
        outputAmpacityA: e.pduSecondaryAmpacityA,
      },
    }),
    asset({
      id: id('BUSWAY'),
      kind: 'busway',
      train,
      inputVoltageV: e.nominalItVoltageV,
      outputVoltageV: e.nominalItVoltageV,
      rating: { ampacityA: e.buswayAmpacityA },
    }),
    asset({
      id: id('RPP'),
      kind: 'rpp',
      train,
      inputVoltageV: e.nominalItVoltageV,
      outputVoltageV: e.nominalItVoltageV,
      rating: { ampacityA: e.rppAmpacityA },
    }),
    asset({
      id: id('MECH-SWBD'),
      kind: 'mechanical-switchboard',
      train,
      inputVoltageV: e.nominalLvVoltageV,
      outputVoltageV: e.nominalLvVoltageV,
      rating: { ampacityA: e.mechanicalSwitchboardAmpacityA },
    }),
  ];
}

const upsTrainAssets = [...createUpsTrainAssets('A'), ...createUpsTrainAssets('B')];

function createRackAssets(index: number): readonly Mvp02ElectricalAsset[] {
  const rack = rackId(index);
  return [
    asset({
      id: `TAP-A-${rack}`,
      kind: 'tap',
      train: 'A',
      inputVoltageV: it,
      outputVoltageV: it,
    }),
    asset({
      id: `RACK-PDU-A-${rack}`,
      kind: 'rack-pdu',
      train: 'A',
      inputVoltageV: it,
      outputVoltageV: it,
      rating: { ampacityA: e.rackPduAmpacityA },
    }),
    asset({
      id: `PSU-A-${rack}`,
      kind: 'psu',
      train: 'A',
      inputVoltageV: it,
      outputVoltageV: it,
    }),
    asset({
      id: `TAP-B-${rack}`,
      kind: 'tap',
      train: 'B',
      inputVoltageV: it,
      outputVoltageV: it,
    }),
    asset({
      id: `RACK-PDU-B-${rack}`,
      kind: 'rack-pdu',
      train: 'B',
      inputVoltageV: it,
      outputVoltageV: it,
      rating: { ampacityA: e.rackPduAmpacityA },
    }),
    asset({
      id: `PSU-B-${rack}`,
      kind: 'psu',
      train: 'B',
      inputVoltageV: it,
      outputVoltageV: it,
    }),
    asset({ id: rack, kind: 'rack', train: 'SHARED' }),
  ];
}

const rackAssets = Array.from({ length: e.rackCount }, (_, index) =>
  createRackAssets(index + 1),
).flat();

const sharedDistributionAssets = [
  asset({
    id: 'STS-1',
    kind: 'sts',
    train: 'SHARED',
    inputVoltageV: e.nominalLvVoltageV,
    outputVoltageV: e.nominalLvVoltageV,
    rating: { ampacityA: e.stsAmpacityA },
  }),
  asset({
    id: 'PDU-S',
    kind: 'pdu',
    train: 'SHARED',
    inputVoltageV: e.nominalLvVoltageV,
    outputVoltageV: e.nominalItVoltageV,
    rating: {
      ratingKva: e.pduSingleRatingKva,
      inputAmpacityA: e.pduSinglePrimaryAmpacityA,
      outputAmpacityA: e.pduSingleSecondaryAmpacityA,
    },
  }),
  asset({
    id: 'RPP-S',
    kind: 'rpp',
    train: 'SHARED',
    inputVoltageV: e.nominalItVoltageV,
    outputVoltageV: e.nominalItVoltageV,
    rating: { ampacityA: e.rppSingleAmpacityA },
  }),
  asset({
    id: 'SINGLE-CORD-IT-LOAD',
    kind: 'load',
    train: 'SHARED',
    inputVoltageV: e.nominalItVoltageV,
  }),
  asset({ id: 'NETWORK-AUX-LOAD-A', kind: 'load', train: 'A', inputVoltageV: e.nominalItVoltageV }),
  asset({ id: 'NETWORK-AUX-LOAD-B', kind: 'load', train: 'B', inputVoltageV: e.nominalItVoltageV }),
] as const;

const coreConnections = [
  connection({
    id: 'PATH-PUBLIC-UTILITY-SERVICE',
    fromAssetId: 'PUBLIC-UTILITY',
    toAssetId: 'UTILITY-SERVICE',
    voltageV: 13200,
  }),
  connection({
    id: 'PATH-SERVICE-FEEDER-A',
    fromAssetId: 'UTILITY-SERVICE',
    toAssetId: 'UTILITY-FEEDER-A',
    voltageV: 13200,
  }),
  connection({
    id: 'PATH-SERVICE-FEEDER-B',
    fromAssetId: 'UTILITY-SERVICE',
    toAssetId: 'UTILITY-FEEDER-B',
    voltageV: 13200,
  }),
  connection({
    id: 'PATH-FEEDER-A-CB-UA',
    fromAssetId: 'UTILITY-FEEDER-A',
    toAssetId: 'CB-UA',
    voltageV: 13200,
    switchAssetId: 'CB-UA',
  }),
  connection({
    id: 'PATH-FEEDER-B-CB-UB',
    fromAssetId: 'UTILITY-FEEDER-B',
    toAssetId: 'CB-UB',
    voltageV: 13200,
    switchAssetId: 'CB-UB',
  }),
  connection({
    id: 'PATH-CB-UA-MV-A',
    fromAssetId: 'CB-UA',
    toAssetId: 'MV-BUS-A',
    voltageV: 13200,
    switchAssetId: 'CB-UA',
  }),
  connection({
    id: 'PATH-CB-UB-MV-B',
    fromAssetId: 'CB-UB',
    toAssetId: 'MV-BUS-B',
    voltageV: 13200,
    switchAssetId: 'CB-UB',
  }),
  connection({
    id: 'PATH-GEN-A-CB-GA',
    fromAssetId: 'GEN-A',
    toAssetId: 'CB-GA',
    voltageV: 13200,
    switchAssetId: 'CB-GA',
  }),
  connection({
    id: 'PATH-GEN-B-CB-GB',
    fromAssetId: 'GEN-B',
    toAssetId: 'CB-GB',
    voltageV: 13200,
    switchAssetId: 'CB-GB',
  }),
  connection({
    id: 'PATH-CB-GA-MV-A',
    fromAssetId: 'CB-GA',
    toAssetId: 'MV-BUS-A',
    voltageV: 13200,
    switchAssetId: 'CB-GA',
  }),
  connection({
    id: 'PATH-CB-GB-MV-B',
    fromAssetId: 'CB-GB',
    toAssetId: 'MV-BUS-B',
    voltageV: 13200,
    switchAssetId: 'CB-GB',
  }),
  connection({
    id: 'PATH-MV-A-TIE',
    fromAssetId: 'MV-BUS-A',
    toAssetId: 'CB-TIE-MV',
    voltageV: 13200,
    switchAssetId: 'CB-TIE-MV',
  }),
  connection({
    id: 'PATH-TIE-MV-B',
    fromAssetId: 'CB-TIE-MV',
    toAssetId: 'MV-BUS-B',
    voltageV: 13200,
    switchAssetId: 'CB-TIE-MV',
  }),
  connection({
    id: 'PATH-MV-A-CB-XA',
    fromAssetId: 'MV-BUS-A',
    toAssetId: 'CB-XA',
    voltageV: 13200,
    switchAssetId: 'CB-XA',
  }),
  connection({
    id: 'PATH-MV-B-CB-XB',
    fromAssetId: 'MV-BUS-B',
    toAssetId: 'CB-XB',
    voltageV: 13200,
    switchAssetId: 'CB-XB',
  }),
  connection({
    id: 'PATH-CB-XA-XFMR-A',
    fromAssetId: 'CB-XA',
    toAssetId: 'XFMR-A',
    voltageV: 13200,
    switchAssetId: 'CB-XA',
  }),
  connection({
    id: 'PATH-CB-XB-XFMR-B',
    fromAssetId: 'CB-XB',
    toAssetId: 'XFMR-B',
    voltageV: 13200,
    switchAssetId: 'CB-XB',
  }),
  connection({
    id: 'PATH-XFMR-A-CB-LVA',
    fromAssetId: 'XFMR-A',
    toAssetId: 'CB-LVA',
    voltageV: 480,
    switchAssetId: 'CB-LVA',
  }),
  connection({
    id: 'PATH-XFMR-B-CB-LVB',
    fromAssetId: 'XFMR-B',
    toAssetId: 'CB-LVB',
    voltageV: 480,
    switchAssetId: 'CB-LVB',
  }),
  connection({
    id: 'PATH-CB-LVA-LV-A',
    fromAssetId: 'CB-LVA',
    toAssetId: 'LV-BUS-A',
    voltageV: 480,
    switchAssetId: 'CB-LVA',
  }),
  connection({
    id: 'PATH-CB-LVB-LV-B',
    fromAssetId: 'CB-LVB',
    toAssetId: 'LV-BUS-B',
    voltageV: 480,
    switchAssetId: 'CB-LVB',
  }),
] as const;

function createUpsTrainConnections(train: 'A' | 'B'): readonly Mvp02ElectricalConnection[] {
  const suffix = train;
  const id = (name: string) => `${name}-${suffix}`;
  return [
    connection({
      id: `PATH-LV-${suffix}-UIB`,
      fromAssetId: `LV-BUS-${suffix}`,
      toAssetId: id('UIB'),
      voltageV: 480,
      switchAssetId: id('UIB'),
    }),
    connection({
      id: `PATH-UIB-UPS-${suffix}`,
      fromAssetId: id('UIB'),
      toAssetId: id('UPS'),
      voltageV: 480,
      switchAssetId: id('UIB'),
    }),
    connection({
      id: `PATH-UPS-UOB-${suffix}`,
      fromAssetId: id('UPS'),
      toAssetId: id('UOB'),
      voltageV: 480,
      switchAssetId: id('UOB'),
    }),
    connection({
      id: `PATH-UOB-OUT-SWBD-${suffix}`,
      fromAssetId: id('UOB'),
      toAssetId: id('UPS-OUT-SWBD'),
      voltageV: 480,
      switchAssetId: id('UOB'),
    }),
    connection({
      id: `PATH-LV-${suffix}-BIB`,
      fromAssetId: `LV-BUS-${suffix}`,
      toAssetId: id('BIB'),
      voltageV: 480,
      switchAssetId: id('BIB'),
    }),
    connection({
      id: `PATH-BIB-SSIB-${suffix}`,
      fromAssetId: id('BIB'),
      toAssetId: id('SSIB'),
      voltageV: 480,
      switchAssetId: id('SSIB'),
    }),
    connection({
      id: `PATH-SSIB-OUT-SWBD-${suffix}`,
      fromAssetId: id('SSIB'),
      toAssetId: id('UPS-OUT-SWBD'),
      voltageV: 480,
      switchAssetId: id('SSIB'),
    }),
    connection({
      id: `PATH-BIB-MBB-${suffix}`,
      fromAssetId: id('BIB'),
      toAssetId: id('MBB'),
      voltageV: 480,
      switchAssetId: id('MBB'),
    }),
    connection({
      id: `PATH-MBB-OUT-SWBD-${suffix}`,
      fromAssetId: id('MBB'),
      toAssetId: id('UPS-OUT-SWBD'),
      voltageV: 480,
      switchAssetId: id('MBB'),
    }),
    connection({
      id: `PATH-OUT-SWBD-PDU-${suffix}`,
      fromAssetId: id('UPS-OUT-SWBD'),
      toAssetId: id('PDU'),
      voltageV: 480,
    }),
    connection({
      id: `PATH-PDU-BUSWAY-${suffix}`,
      fromAssetId: id('PDU'),
      toAssetId: id('BUSWAY'),
      voltageV: 208,
    }),
    connection({
      id: `PATH-PDU-RPP-${suffix}`,
      fromAssetId: id('PDU'),
      toAssetId: id('RPP'),
      voltageV: 208,
    }),
    connection({
      id: `PATH-LV-MECH-SWBD-${suffix}`,
      fromAssetId: `LV-BUS-${suffix}`,
      toAssetId: id('MECH-SWBD'),
      voltageV: 480,
    }),
    connection({
      id: `PATH-OUT-SWBD-STS-${suffix}`,
      fromAssetId: id('UPS-OUT-SWBD'),
      toAssetId: 'STS-1',
      voltageV: 480,
      stsSource: suffix,
    }),
    connection({
      id: `PATH-RPP-NETWORK-AUX-${suffix}`,
      fromAssetId: id('RPP'),
      toAssetId: `NETWORK-AUX-LOAD-${suffix}`,
      voltageV: 208,
    }),
  ];
}

function createRackConnections(index: number): readonly Mvp02ElectricalConnection[] {
  const rack = rackId(index);
  return [
    connection({
      id: `PATH-BUSWAY-A-TAP-${rack}`,
      fromAssetId: 'BUSWAY-A',
      toAssetId: `TAP-A-${rack}`,
      voltageV: 208,
    }),
    connection({
      id: `PATH-TAP-A-PDU-${rack}`,
      fromAssetId: `TAP-A-${rack}`,
      toAssetId: `RACK-PDU-A-${rack}`,
      voltageV: 208,
    }),
    connection({
      id: `PATH-RACK-PDU-A-PSU-${rack}`,
      fromAssetId: `RACK-PDU-A-${rack}`,
      toAssetId: `PSU-A-${rack}`,
      voltageV: 208,
    }),
    connection({
      id: `PATH-BUSWAY-B-TAP-${rack}`,
      fromAssetId: 'BUSWAY-B',
      toAssetId: `TAP-B-${rack}`,
      voltageV: 208,
    }),
    connection({
      id: `PATH-TAP-B-PDU-${rack}`,
      fromAssetId: `TAP-B-${rack}`,
      toAssetId: `RACK-PDU-B-${rack}`,
      voltageV: 208,
    }),
    connection({
      id: `PATH-RACK-PDU-B-PSU-${rack}`,
      fromAssetId: `RACK-PDU-B-${rack}`,
      toAssetId: `PSU-B-${rack}`,
      voltageV: 208,
    }),
  ];
}

const distributionConnections = [
  ...createUpsTrainConnections('A'),
  ...createUpsTrainConnections('B'),
  connection({ id: 'PATH-STS-PDU-S', fromAssetId: 'STS-1', toAssetId: 'PDU-S', voltageV: 480 }),
  connection({ id: 'PATH-PDU-S-RPP-S', fromAssetId: 'PDU-S', toAssetId: 'RPP-S', voltageV: 208 }),
  connection({
    id: 'PATH-RPP-S-SINGLE-CORD-LOAD',
    fromAssetId: 'RPP-S',
    toAssetId: 'SINGLE-CORD-IT-LOAD',
    voltageV: 208,
  }),
  ...Array.from({ length: e.rackCount }, (_, index) => createRackConnections(index + 1)).flat(),
] as const;

const loads: readonly Mvp02ElectricalLoad[] = [
  ...Array.from({ length: e.rackCount }, (_, index) => {
    const rack = rackId(index + 1);
    return {
      id: `LOAD-${rack}`,
      kind: 'dual-cord' as const,
      demandKw: e.rackLoadKw,
      pathAAssetId: `PSU-A-${rack}`,
      pathBAssetId: `PSU-B-${rack}`,
    };
  }),
  {
    id: 'LOAD-NETWORK-AUX',
    kind: 'dual-cord',
    demandKw: e.dualCordNetworkLoadKw,
    pathAAssetId: 'NETWORK-AUX-LOAD-A',
    pathBAssetId: 'NETWORK-AUX-LOAD-B',
  },
  {
    id: 'LOAD-STS-SINGLE-CORD',
    kind: 'single-cord',
    demandKw: e.stsSingleCordLoadKw,
    outputAssetId: 'SINGLE-CORD-IT-LOAD',
  },
];

/** Immutable fixed built-in definition; no facility authoring surface exists. */
export const mvp02ElectricalDefinition: Mvp02ElectricalDefinition = freezeValue({
  id: e.definitionId,
  engineering: e,
  assets: [...coreAssets, ...upsTrainAssets, ...sharedDistributionAssets, ...rackAssets],
  connections: [...coreConnections, ...distributionConnections],
  loads,
});
