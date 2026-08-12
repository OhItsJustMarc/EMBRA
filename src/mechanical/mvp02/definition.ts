import { freezeValue } from '@/simulation/immutable';

import type {
  Mvp02MechanicalAsset,
  Mvp02MechanicalConnection,
  Mvp02MechanicalDefinition,
  Mvp02MechanicalEngineering,
} from '@/mechanical/mvp02/types';

/**
 * Sole executable authority for the MVP 0.2C fixed mechanical architecture
 * and its engineering ratings. It supplements, rather than changes, the
 * released MVP 0.1 fixed-train mechanical definition.
 */
export const mvp02MechanicalEngineering = {
  definitionId: 'embra-mvp-0.2-reference-facility-mechanical',
  designItLoadKw: 600,
  designCoolingLoadKw: 600,
  chillerCapacityKw: 650,
  crahCapacityKw: 650,
  chwpRatedFlowGpm: 350,
  chwpHeadFt: 75,
  chillerMinimumEvaporatorFlowGpm: 210,
  singleChillerBypassTargetGpm: 225,
  twoChillerMinimumAggregateFlowGpm: 420,
  twoChillerBypassTargetGpm: 450,
  chilledWaterSupplySetpointF: 45,
  chilledWaterReturnDesignF: 57,
  chilledWaterDesignDeltaTF: 12,
  remoteDifferentialPressurePsi: 12,
  chiller1CondenserPumpFlowGpm: 550,
  chiller1CondenserPumpHeadFt: 50,
  chiller1CondenserEnteringWaterF: 95,
  chiller1CondenserLeavingWaterF: 85,
  chiller1CondenserWaterRangeF: 10,
  chiller1DesignOutdoorWetBulbF: 78,
  chiller1CoolingTowerApproachF: 7,
  chiller1CoolingTowerHeatRejectionKw: 800,
  chiller2CircuitCapacityKw: 325,
  chiller2ReferenceOutdoorAirF: 95,
  crahDesignAirflowCfm: 105_000,
  crahSupplyAirSetpointF: 72,
  crahReturnAirDesignF: 92,
  crahPicvMaximumFlowGpm: 350,
  mechanicalSwitchboardAmpacityA: 600,
  electrical: {
    chiller1MaximumKw: 120,
    chiller1TypicalAtDesignKw: 111,
    chiller2MaximumKw: 210,
    chiller2TypicalAtDesignKw: 194,
    chwpMaximumKw: 10,
    cwp1MaximumKw: 10,
    coolingTowerFanMaximumKw: 15,
    crahFanMaximumKw: 30,
    controlsAuxiliaryKwPerTrain: 5,
    normalTrainAKw: 154,
    normalTrainBKw: 8,
    trainAOnlyRunningKw: 173,
    trainAOnlySizingKw: 175,
    trainBOnlyRunningKw: 231,
    trainBOnlySizingKw: 235,
    modeledMaximumTrainAKw: 190,
    modeledMaximumTrainBKw: 255,
  },
  ampacity: {
    chiller1A: 225,
    chiller2A: 400,
    mccAA: 100,
    chwp1A: 30,
    cwp1A: 30,
    coolingTowerFanA: 30,
    mccBA: 60,
    chwp2A: 30,
    crahPanelA: 100,
    crahBranchA: 60,
    controlsA: 20,
  },
} as const satisfies Mvp02MechanicalEngineering;

const e = mvp02MechanicalEngineering;

function asset(definition: Mvp02MechanicalAsset): Mvp02MechanicalAsset {
  return definition;
}

function connection(definition: Mvp02MechanicalConnection): Mvp02MechanicalConnection {
  return definition;
}

const electricalAssets = [
  asset({
    id: 'MECH-SWBD-A',
    kind: 'electrical-boundary',
    train: 'A',
    upstreamElectricalAssetId: 'LV-BUS-A',
    rating: { ampacityA: e.mechanicalSwitchboardAmpacityA },
  }),
  asset({
    id: 'MECH-SWBD-B',
    kind: 'electrical-boundary',
    train: 'B',
    upstreamElectricalAssetId: 'LV-BUS-B',
    rating: { ampacityA: e.mechanicalSwitchboardAmpacityA },
  }),
  asset({ id: 'MCC-A', kind: 'mcc', train: 'A', rating: { ampacityA: e.ampacity.mccAA } }),
  asset({ id: 'MCC-B', kind: 'mcc', train: 'B', rating: { ampacityA: e.ampacity.mccBA } }),
  asset({
    id: 'CRAH-PANEL-A',
    kind: 'electrical-panel',
    train: 'A',
    rating: { ampacityA: e.ampacity.crahPanelA },
  }),
  asset({
    id: 'CRAH-PANEL-B',
    kind: 'electrical-panel',
    train: 'B',
    rating: { ampacityA: e.ampacity.crahPanelA },
  }),
  asset({
    id: 'CONTROLS-A',
    kind: 'controls-panel',
    train: 'A',
    rating: {
      ampacityA: e.ampacity.controlsA,
      electricalKw: e.electrical.controlsAuxiliaryKwPerTrain,
    },
  }),
  asset({
    id: 'CONTROLS-B',
    kind: 'controls-panel',
    train: 'B',
    rating: {
      ampacityA: e.ampacity.controlsA,
      electricalKw: e.electrical.controlsAuxiliaryKwPerTrain,
    },
  }),
] as const;

const equipmentAssets = [
  asset({
    id: 'CHWP-1',
    kind: 'pump',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
    commonLoopPump: true,
    rating: {
      flowGpm: e.chwpRatedFlowGpm,
      headFt: e.chwpHeadFt,
      electricalKw: e.electrical.chwpMaximumKw,
      ampacityA: e.ampacity.chwp1A,
    },
  }),
  asset({
    id: 'CHWP-1-VFD',
    kind: 'vfd',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
  }),
  asset({
    id: 'CHWP-2',
    kind: 'pump',
    train: 'B',
    electricalConnectionPointId: 'MECH-SWBD-B',
    commonLoopPump: true,
    rating: {
      flowGpm: e.chwpRatedFlowGpm,
      headFt: e.chwpHeadFt,
      electricalKw: e.electrical.chwpMaximumKw,
      ampacityA: e.ampacity.chwp2A,
    },
  }),
  asset({
    id: 'CHWP-2-VFD',
    kind: 'vfd',
    train: 'B',
    electricalConnectionPointId: 'MECH-SWBD-B',
  }),
  asset({
    id: 'CHILLER-1',
    kind: 'chiller',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
    defaultLead: true,
    rating: {
      capacityKw: e.chillerCapacityKw,
      electricalKw: e.electrical.chiller1MaximumKw,
      ampacityA: e.ampacity.chiller1A,
    },
  }),
  asset({
    id: 'CHILLER-2',
    kind: 'chiller',
    train: 'B',
    electricalConnectionPointId: 'MECH-SWBD-B',
    rating: {
      capacityKw: e.chillerCapacityKw,
      electricalKw: e.electrical.chiller2MaximumKw,
      ampacityA: e.ampacity.chiller2A,
    },
  }),
  asset({
    id: 'CWP-1',
    kind: 'pump',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
    rating: {
      flowGpm: e.chiller1CondenserPumpFlowGpm,
      headFt: e.chiller1CondenserPumpHeadFt,
      electricalKw: e.electrical.cwp1MaximumKw,
      ampacityA: e.ampacity.cwp1A,
    },
  }),
  asset({ id: 'CWP-1-VFD', kind: 'vfd', train: 'A', electricalConnectionPointId: 'MECH-SWBD-A' }),
  asset({ id: 'CT-1', kind: 'cooling-tower', train: 'A' }),
  asset({
    id: 'CT-1-FAN',
    kind: 'fan-group',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
    rating: {
      electricalKw: e.electrical.coolingTowerFanMaximumKw,
      ampacityA: e.ampacity.coolingTowerFanA,
    },
  }),
  asset({ id: 'CT-1-BASIN', kind: 'basin', train: 'A' }),
  asset({
    id: 'CRAH-1',
    kind: 'crah',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
    rating: {
      capacityKw: e.crahCapacityKw,
      airflowCfm: e.crahDesignAirflowCfm,
      electricalKw: e.electrical.crahFanMaximumKw,
      ampacityA: e.ampacity.crahBranchA,
    },
  }),
  asset({
    id: 'CRAH-2',
    kind: 'crah',
    train: 'B',
    electricalConnectionPointId: 'MECH-SWBD-B',
    rating: {
      capacityKw: e.crahCapacityKw,
      airflowCfm: e.crahDesignAirflowCfm,
      electricalKw: e.electrical.crahFanMaximumKw,
      ampacityA: e.ampacity.crahBranchA,
    },
  }),
  asset({
    id: 'CRAH-1-FAN-VFD',
    kind: 'vfd',
    train: 'A',
    electricalConnectionPointId: 'MECH-SWBD-A',
  }),
  asset({
    id: 'CRAH-2-FAN-VFD',
    kind: 'vfd',
    train: 'B',
    electricalConnectionPointId: 'MECH-SWBD-B',
  }),
  asset({
    id: 'CHILLER-2-CIRCUIT-2A',
    kind: 'circuit',
    train: 'B',
    rating: { capacityKw: e.chiller2CircuitCapacityKw },
  }),
  asset({
    id: 'CHILLER-2-CIRCUIT-2B',
    kind: 'circuit',
    train: 'B',
    rating: { capacityKw: e.chiller2CircuitCapacityKw },
  }),
  asset({ id: 'CHILLER-2-FAN-GROUP-2A', kind: 'fan-group', train: 'B' }),
  asset({ id: 'CHILLER-2-FAN-GROUP-2B', kind: 'fan-group', train: 'B' }),
] as const;

const waterAndControlAssets = [
  asset({ id: 'CHW-RETURN-HEADER', kind: 'header', train: 'COMMON' }),
  asset({ id: 'CHW-PUMP-DISCHARGE-HEADER', kind: 'header', train: 'COMMON' }),
  asset({ id: 'CHW-SUPPLY-HEADER', kind: 'header', train: 'COMMON' }),
  asset({ id: 'CHILLER-1-EVAP-ISO-IN', kind: 'isolation-valve', train: 'A' }),
  asset({ id: 'CHILLER-1-EVAP-ISO-OUT', kind: 'isolation-valve', train: 'A' }),
  asset({ id: 'CHILLER-2-EVAP-ISO-IN', kind: 'isolation-valve', train: 'B' }),
  asset({ id: 'CHILLER-2-EVAP-ISO-OUT', kind: 'isolation-valve', train: 'B' }),
  asset({ id: 'CRAH-1-ISOLATION', kind: 'isolation-valve', train: 'A' }),
  asset({ id: 'CRAH-2-ISOLATION', kind: 'isolation-valve', train: 'B' }),
  asset({
    id: 'CRAH-1-PICV',
    kind: 'picv',
    train: 'A',
    rating: { flowGpm: e.crahPicvMaximumFlowGpm },
  }),
  asset({
    id: 'CRAH-2-PICV',
    kind: 'picv',
    train: 'B',
    rating: { flowGpm: e.crahPicvMaximumFlowGpm },
  }),
  asset({
    id: 'CHW-MIN-FLOW-BYPASS',
    kind: 'minimum-flow-bypass',
    train: 'COMMON',
    normallyClosed: true,
  }),
  asset({ id: 'CHILLER-1-CONDENSER', kind: 'condenser', train: 'A' }),
  asset({ id: 'CHILLER-1-COND-ISO-IN', kind: 'isolation-valve', train: 'A' }),
  asset({ id: 'CHILLER-1-COND-ISO-OUT', kind: 'isolation-valve', train: 'A' }),
  asset({ id: 'CHW-PLANT-CONTROLLER', kind: 'controller', train: 'COMMON' }),
  asset({ id: 'CRAH-1-AIRFLOW-PATH', kind: 'air-path', train: 'A' }),
  asset({ id: 'CRAH-2-AIRFLOW-PATH', kind: 'air-path', train: 'B' }),
  asset({ id: 'SENSOR-CHWS-TEMPERATURE', kind: 'sensor', train: 'COMMON' }),
  asset({ id: 'SENSOR-CHWR-TEMPERATURE', kind: 'sensor', train: 'COMMON' }),
  asset({ id: 'SENSOR-SYSTEM-FLOW', kind: 'sensor', train: 'COMMON' }),
  asset({ id: 'SENSOR-REMOTE-DP', kind: 'sensor', train: 'COMMON' }),
  asset({ id: 'SENSOR-CHILLER-1-EVAP-FLOW', kind: 'sensor', train: 'A' }),
  asset({ id: 'SENSOR-CHILLER-2-EVAP-FLOW', kind: 'sensor', train: 'B' }),
  asset({ id: 'SENSOR-CRAH-1-BRANCH-FLOW', kind: 'sensor', train: 'A' }),
  asset({ id: 'SENSOR-CRAH-2-BRANCH-FLOW', kind: 'sensor', train: 'B' }),
  asset({ id: 'SENSOR-CRAH-1-SUPPLY-AIR-TEMPERATURE', kind: 'sensor', train: 'A' }),
  asset({ id: 'SENSOR-CRAH-2-SUPPLY-AIR-TEMPERATURE', kind: 'sensor', train: 'B' }),
  asset({ id: 'SENSOR-CONDENSER-WATER-FLOW', kind: 'sensor', train: 'A' }),
  asset({ id: 'SENSOR-CHILLER-1-ECWT', kind: 'sensor', train: 'A' }),
  asset({ id: 'SENSOR-CHILLER-1-LCWT', kind: 'sensor', train: 'A' }),
] as const;

const electricalConnections = [
  connection({
    id: 'PATH-MECH-SWBD-A-MCC-A',
    fromAssetId: 'MECH-SWBD-A',
    toAssetId: 'MCC-A',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-A-CHILLER-1',
    fromAssetId: 'MECH-SWBD-A',
    toAssetId: 'CHILLER-1',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MCC-A-CHWP-1',
    fromAssetId: 'MCC-A',
    toAssetId: 'CHWP-1',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MCC-A-CWP-1',
    fromAssetId: 'MCC-A',
    toAssetId: 'CWP-1',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MCC-A-CT-1-FAN',
    fromAssetId: 'MCC-A',
    toAssetId: 'CT-1-FAN',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-A-CRAH-PANEL-A',
    fromAssetId: 'MECH-SWBD-A',
    toAssetId: 'CRAH-PANEL-A',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-CRAH-PANEL-A-CRAH-1',
    fromAssetId: 'CRAH-PANEL-A',
    toAssetId: 'CRAH-1',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-A-CONTROLS-A',
    fromAssetId: 'MECH-SWBD-A',
    toAssetId: 'CONTROLS-A',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-B-MCC-B',
    fromAssetId: 'MECH-SWBD-B',
    toAssetId: 'MCC-B',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-B-CHILLER-2',
    fromAssetId: 'MECH-SWBD-B',
    toAssetId: 'CHILLER-2',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MCC-B-CHWP-2',
    fromAssetId: 'MCC-B',
    toAssetId: 'CHWP-2',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-B-CRAH-PANEL-B',
    fromAssetId: 'MECH-SWBD-B',
    toAssetId: 'CRAH-PANEL-B',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-CRAH-PANEL-B-CRAH-2',
    fromAssetId: 'CRAH-PANEL-B',
    toAssetId: 'CRAH-2',
    medium: 'electrical',
  }),
  connection({
    id: 'PATH-MECH-SWBD-B-CONTROLS-B',
    fromAssetId: 'MECH-SWBD-B',
    toAssetId: 'CONTROLS-B',
    medium: 'electrical',
  }),
] as const;

const chilledWaterConnections = [
  connection({
    id: 'PATH-CHWR-CHWP-1',
    fromAssetId: 'CHW-RETURN-HEADER',
    toAssetId: 'CHWP-1',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHWR-CHWP-2',
    fromAssetId: 'CHW-RETURN-HEADER',
    toAssetId: 'CHWP-2',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHWP-1-DISCHARGE',
    fromAssetId: 'CHWP-1',
    toAssetId: 'CHW-PUMP-DISCHARGE-HEADER',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHWP-2-DISCHARGE',
    fromAssetId: 'CHWP-2',
    toAssetId: 'CHW-PUMP-DISCHARGE-HEADER',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-DISCHARGE-CHILLER-1-ISO-IN',
    fromAssetId: 'CHW-PUMP-DISCHARGE-HEADER',
    toAssetId: 'CHILLER-1-EVAP-ISO-IN',
    medium: 'chilled-water',
    switchAssetId: 'CHILLER-1-EVAP-ISO-IN',
  }),
  connection({
    id: 'PATH-CHILLER-1-ISO-IN-CHILLER',
    fromAssetId: 'CHILLER-1-EVAP-ISO-IN',
    toAssetId: 'CHILLER-1',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHILLER-1-ISO-OUT',
    fromAssetId: 'CHILLER-1',
    toAssetId: 'CHILLER-1-EVAP-ISO-OUT',
    medium: 'chilled-water',
    switchAssetId: 'CHILLER-1-EVAP-ISO-OUT',
  }),
  connection({
    id: 'PATH-CHILLER-1-TO-CHWS',
    fromAssetId: 'CHILLER-1-EVAP-ISO-OUT',
    toAssetId: 'CHW-SUPPLY-HEADER',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-DISCHARGE-CHILLER-2-ISO-IN',
    fromAssetId: 'CHW-PUMP-DISCHARGE-HEADER',
    toAssetId: 'CHILLER-2-EVAP-ISO-IN',
    medium: 'chilled-water',
    switchAssetId: 'CHILLER-2-EVAP-ISO-IN',
  }),
  connection({
    id: 'PATH-CHILLER-2-ISO-IN-CHILLER',
    fromAssetId: 'CHILLER-2-EVAP-ISO-IN',
    toAssetId: 'CHILLER-2',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHILLER-2-ISO-OUT',
    fromAssetId: 'CHILLER-2',
    toAssetId: 'CHILLER-2-EVAP-ISO-OUT',
    medium: 'chilled-water',
    switchAssetId: 'CHILLER-2-EVAP-ISO-OUT',
  }),
  connection({
    id: 'PATH-CHILLER-2-TO-CHWS',
    fromAssetId: 'CHILLER-2-EVAP-ISO-OUT',
    toAssetId: 'CHW-SUPPLY-HEADER',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHWS-CRAH-1-ISOLATION',
    fromAssetId: 'CHW-SUPPLY-HEADER',
    toAssetId: 'CRAH-1-ISOLATION',
    medium: 'chilled-water',
    switchAssetId: 'CRAH-1-ISOLATION',
  }),
  connection({
    id: 'PATH-CRAH-1-ISOLATION-PICV',
    fromAssetId: 'CRAH-1-ISOLATION',
    toAssetId: 'CRAH-1-PICV',
    medium: 'chilled-water',
    switchAssetId: 'CRAH-1-PICV',
  }),
  connection({
    id: 'PATH-CRAH-1-PICV-COIL',
    fromAssetId: 'CRAH-1-PICV',
    toAssetId: 'CRAH-1',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CRAH-1-TO-CHWR',
    fromAssetId: 'CRAH-1',
    toAssetId: 'CHW-RETURN-HEADER',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHWS-CRAH-2-ISOLATION',
    fromAssetId: 'CHW-SUPPLY-HEADER',
    toAssetId: 'CRAH-2-ISOLATION',
    medium: 'chilled-water',
    switchAssetId: 'CRAH-2-ISOLATION',
  }),
  connection({
    id: 'PATH-CRAH-2-ISOLATION-PICV',
    fromAssetId: 'CRAH-2-ISOLATION',
    toAssetId: 'CRAH-2-PICV',
    medium: 'chilled-water',
    switchAssetId: 'CRAH-2-PICV',
  }),
  connection({
    id: 'PATH-CRAH-2-PICV-COIL',
    fromAssetId: 'CRAH-2-PICV',
    toAssetId: 'CRAH-2',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CRAH-2-TO-CHWR',
    fromAssetId: 'CRAH-2',
    toAssetId: 'CHW-RETURN-HEADER',
    medium: 'chilled-water',
  }),
  connection({
    id: 'PATH-CHWS-MIN-FLOW-BYPASS',
    fromAssetId: 'CHW-SUPPLY-HEADER',
    toAssetId: 'CHW-MIN-FLOW-BYPASS',
    medium: 'chilled-water',
    switchAssetId: 'CHW-MIN-FLOW-BYPASS',
  }),
  connection({
    id: 'PATH-MIN-FLOW-BYPASS-CHWR',
    fromAssetId: 'CHW-MIN-FLOW-BYPASS',
    toAssetId: 'CHW-RETURN-HEADER',
    medium: 'chilled-water',
  }),
] as const;

const condenserWaterConnections = [
  connection({
    id: 'PATH-CT-1-BASIN-COND-ISO-IN',
    fromAssetId: 'CT-1-BASIN',
    toAssetId: 'CHILLER-1-COND-ISO-IN',
    medium: 'condenser-water',
    switchAssetId: 'CHILLER-1-COND-ISO-IN',
  }),
  connection({
    id: 'PATH-COND-ISO-IN-CWP-1',
    fromAssetId: 'CHILLER-1-COND-ISO-IN',
    toAssetId: 'CWP-1',
    medium: 'condenser-water',
  }),
  connection({
    id: 'PATH-CWP-1-CHILLER-1-CONDENSER',
    fromAssetId: 'CWP-1',
    toAssetId: 'CHILLER-1-CONDENSER',
    medium: 'condenser-water',
  }),
  connection({
    id: 'PATH-CHILLER-1-CONDENSER-ISO-OUT',
    fromAssetId: 'CHILLER-1-CONDENSER',
    toAssetId: 'CHILLER-1-COND-ISO-OUT',
    medium: 'condenser-water',
    switchAssetId: 'CHILLER-1-COND-ISO-OUT',
  }),
  connection({
    id: 'PATH-COND-ISO-OUT-CT-1',
    fromAssetId: 'CHILLER-1-COND-ISO-OUT',
    toAssetId: 'CT-1',
    medium: 'condenser-water',
  }),
  connection({
    id: 'PATH-CT-1-BASIN-RETURN',
    fromAssetId: 'CT-1',
    toAssetId: 'CT-1-BASIN',
    medium: 'condenser-water',
  }),
] as const;

const controlConnections = [
  connection({
    id: 'PATH-CONTROLS-A-PLANT-CONTROLLER',
    fromAssetId: 'CONTROLS-A',
    toAssetId: 'CHW-PLANT-CONTROLLER',
    medium: 'control',
  }),
  connection({
    id: 'PATH-CRAH-1-AIRFLOW',
    fromAssetId: 'CRAH-1',
    toAssetId: 'CRAH-1-AIRFLOW-PATH',
    medium: 'air',
  }),
  connection({
    id: 'PATH-CRAH-2-AIRFLOW',
    fromAssetId: 'CRAH-2',
    toAssetId: 'CRAH-2-AIRFLOW-PATH',
    medium: 'air',
  }),
  connection({
    id: 'PATH-CONTROLS-B-PLANT-CONTROLLER',
    fromAssetId: 'CONTROLS-B',
    toAssetId: 'CHW-PLANT-CONTROLLER',
    medium: 'control',
  }),
  connection({
    id: 'PATH-CHILLER-2-CIRCUIT-2A',
    fromAssetId: 'CHILLER-2',
    toAssetId: 'CHILLER-2-CIRCUIT-2A',
    medium: 'control',
  }),
  connection({
    id: 'PATH-CHILLER-2-CIRCUIT-2B',
    fromAssetId: 'CHILLER-2',
    toAssetId: 'CHILLER-2-CIRCUIT-2B',
    medium: 'control',
  }),
  connection({
    id: 'PATH-CHILLER-2-CIRCUIT-2A-FANS',
    fromAssetId: 'CHILLER-2-CIRCUIT-2A',
    toAssetId: 'CHILLER-2-FAN-GROUP-2A',
    medium: 'control',
  }),
  connection({
    id: 'PATH-CHILLER-2-CIRCUIT-2B-FANS',
    fromAssetId: 'CHILLER-2-CIRCUIT-2B',
    toAssetId: 'CHILLER-2-FAN-GROUP-2B',
    medium: 'control',
  }),
] as const;

export const mvp02MechanicalDefinition = freezeValue({
  id: e.definitionId,
  engineering: e,
  assets: [...electricalAssets, ...equipmentAssets, ...waterAndControlAssets],
  connections: [
    ...electricalConnections,
    ...chilledWaterConnections,
    ...condenserWaterConnections,
    ...controlConnections,
  ],
} satisfies Mvp02MechanicalDefinition);
