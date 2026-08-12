import { mvp02ElectricalDefinition } from '@/electrical';
import {
  mvp02MechanicalDefinition,
  mvp02MechanicalEngineering,
  solveMvp02MechanicalTopology,
} from '@/mechanical';

describe('MVP 0.2C fixed mechanical architecture', () => {
  it('initializes a frozen, stable, unique fixed definition without React', () => {
    expect(globalThis.document).toBeUndefined();

    const ids = mvp02MechanicalDefinition.assets.map((asset) => asset.id);
    expect(mvp02MechanicalDefinition.id).toBe('embra-mvp-0.2-reference-facility-mechanical');
    expect(Object.isFrozen(mvp02MechanicalDefinition)).toBe(true);
    expect(Object.isFrozen(mvp02MechanicalDefinition.assets)).toBe(true);
    expect(Object.isFrozen(mvp02MechanicalDefinition.assets[0])).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        'MECH-SWBD-A',
        'MECH-SWBD-B',
        'MCC-A',
        'MCC-B',
        'CHWP-1',
        'CHWP-2',
        'CHILLER-1',
        'CHILLER-2',
        'CWP-1',
        'CT-1',
        'CRAH-1',
        'CRAH-2',
        'CHW-PLANT-CONTROLLER',
      ]),
    );
  });

  it('uses the fixed LV Bus A/B mechanical switchboard interfaces with no mechanical tie', () => {
    const electricalIds = new Set(mvp02ElectricalDefinition.assets.map((asset) => asset.id));
    const boundaries = mvp02MechanicalDefinition.assets.filter(
      (asset) => asset.kind === 'electrical-boundary',
    );
    const electricalPaths = mvp02MechanicalDefinition.connections.filter(
      (connection) => connection.medium === 'electrical',
    );

    expect(boundaries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'MECH-SWBD-A', upstreamElectricalAssetId: 'LV-BUS-A' }),
        expect.objectContaining({ id: 'MECH-SWBD-B', upstreamElectricalAssetId: 'LV-BUS-B' }),
      ]),
    );
    expect(boundaries.every((boundary) => electricalIds.has(boundary.id))).toBe(true);
    expect(
      mvp02MechanicalDefinition.assets
        .filter((asset) => asset.electricalConnectionPointId === 'MECH-SWBD-A')
        .every((asset) => asset.train === 'A'),
    ).toBe(true);
    expect(
      mvp02MechanicalDefinition.assets
        .filter((asset) => asset.electricalConnectionPointId === 'MECH-SWBD-B')
        .every((asset) => asset.train === 'B'),
    ).toBe(true);
    expect(
      electricalPaths.some(
        (path) =>
          (path.fromAssetId === 'MECH-SWBD-A' && path.toAssetId.includes('-B')) ||
          (path.fromAssetId === 'MECH-SWBD-B' && path.toAssetId.includes('-A')),
      ),
    ).toBe(false);
  });

  it('keeps train electrical availability independent while the physical CHW loop remains common', () => {
    const trainBOnly = solveMvp02MechanicalTopology(mvp02MechanicalDefinition, {
      availableElectricalConnectionPointIds: ['MECH-SWBD-B'],
    });

    expect(trainBOnly.assets['CHWP-1']).toMatchObject({
      electricallyAvailable: false,
      available: false,
    });
    expect(trainBOnly.assets['CHILLER-1']).toMatchObject({
      electricallyAvailable: false,
      available: false,
    });
    expect(trainBOnly.assets['CHWP-2']).toMatchObject({
      electricallyAvailable: true,
      available: true,
    });
    expect(trainBOnly.assets['CHILLER-2']).toMatchObject({
      electricallyAvailable: true,
      available: true,
    });
    expect(trainBOnly.availablePumpIds).toEqual(['CHWP-2']);
    expect(trainBOnly.availableChillerIds).toEqual(['CHILLER-2']);
    expect(trainBOnly.availableCrahIds).toEqual(['CRAH-2']);
  });

  it('represents the common return, parallel pumps and chillers, common supply, and parallel CRAH branches', () => {
    const connectionIds = new Set(
      mvp02MechanicalDefinition.connections.map((connection) => connection.id),
    );
    const projection = solveMvp02MechanicalTopology(mvp02MechanicalDefinition);

    expect(
      [
        'PATH-CHWR-CHWP-1',
        'PATH-CHWR-CHWP-2',
        'PATH-CHWP-1-DISCHARGE',
        'PATH-CHWP-2-DISCHARGE',
        'PATH-CHILLER-1-TO-CHWS',
        'PATH-CHILLER-2-TO-CHWS',
        'PATH-CHWS-CRAH-1-ISOLATION',
        'PATH-CHWS-CRAH-2-ISOLATION',
        'PATH-CRAH-1-TO-CHWR',
        'PATH-CRAH-2-TO-CHWR',
      ].every((id) => connectionIds.has(id)),
    ).toBe(true);
    expect(projection.pumpChillerPaths.every((path) => path.valid)).toBe(true);
    expect(projection.crahPaths.every((path) => path.valid)).toBe(true);
    expect(
      mvp02MechanicalDefinition.connections
        .filter((connection) => connection.fromAssetId === 'CHW-PUMP-DISCHARGE-HEADER')
        .map((connection) => connection.toAssetId),
    ).toEqual(['CHILLER-1-EVAP-ISO-IN', 'CHILLER-2-EVAP-ISO-IN']);
    expect(
      mvp02MechanicalDefinition.connections
        .filter((connection) => connection.toAssetId === 'CHW-SUPPLY-HEADER')
        .map((connection) => connection.fromAssetId),
    ).toEqual(['CHILLER-1-EVAP-ISO-OUT', 'CHILLER-2-EVAP-ISO-OUT']);
    expect(
      mvp02MechanicalDefinition.connections
        .filter((connection) => connection.fromAssetId === 'CHW-SUPPLY-HEADER')
        .map((connection) => connection.toAssetId),
    ).toEqual(['CRAH-1-ISOLATION', 'CRAH-2-ISOLATION', 'CHW-MIN-FLOW-BYPASS']);
  });

  it('allows either pump to serve either chiller through the common loop', () => {
    const projection = solveMvp02MechanicalTopology(mvp02MechanicalDefinition);

    expect(projection.pumpChillerPaths).toEqual([
      { pumpId: 'CHWP-1', chillerId: 'CHILLER-1', valid: true },
      { pumpId: 'CHWP-1', chillerId: 'CHILLER-2', valid: true },
      { pumpId: 'CHWP-2', chillerId: 'CHILLER-1', valid: true },
      { pumpId: 'CHWP-2', chillerId: 'CHILLER-2', valid: true },
    ]);
  });

  it('represents Chiller 1 condenser-water equipment as a closed physical loop', () => {
    const condenserPaths = mvp02MechanicalDefinition.connections
      .filter((connection) => connection.medium === 'condenser-water')
      .map((connection) => connection.id);

    expect(condenserPaths).toEqual([
      'PATH-CT-1-BASIN-COND-ISO-IN',
      'PATH-COND-ISO-IN-CWP-1',
      'PATH-CWP-1-CHILLER-1-CONDENSER',
      'PATH-CHILLER-1-CONDENSER-ISO-OUT',
      'PATH-COND-ISO-OUT-CT-1',
      'PATH-CT-1-BASIN-RETURN',
    ]);
  });

  it('defines Chiller 2 as two 325 kW logical circuits with distinct fan groups', () => {
    const assets = new Map(mvp02MechanicalDefinition.assets.map((asset) => [asset.id, asset]));

    expect(assets.get('CHILLER-2-CIRCUIT-2A')).toMatchObject({ rating: { capacityKw: 325 } });
    expect(assets.get('CHILLER-2-CIRCUIT-2B')).toMatchObject({ rating: { capacityKw: 325 } });
    expect(assets.get('CHILLER-2-FAN-GROUP-2A')).toMatchObject({ kind: 'fan-group' });
    expect(assets.get('CHILLER-2-FAN-GROUP-2B')).toMatchObject({ kind: 'fan-group' });
  });

  it('contains the fixed isolation, PICV, normally closed bypass, sensors, VFDs, and plant-control interfaces', () => {
    const assets = new Map(mvp02MechanicalDefinition.assets.map((asset) => [asset.id, asset]));

    expect(assets.get('CHW-MIN-FLOW-BYPASS')).toMatchObject({ normallyClosed: true });
    expect(
      mvp02MechanicalDefinition.connections
        .filter((connection) => connection.switchAssetId === 'CHW-MIN-FLOW-BYPASS')
        .map((connection) => [connection.fromAssetId, connection.toAssetId]),
    ).toEqual([['CHW-SUPPLY-HEADER', 'CHW-MIN-FLOW-BYPASS']]);
    expect(assets.get('CRAH-1-PICV')).toMatchObject({ rating: { flowGpm: 350 } });
    expect(assets.get('CRAH-2-PICV')).toMatchObject({ rating: { flowGpm: 350 } });
    expect(assets.get('CHWP-1-VFD')).toMatchObject({ kind: 'vfd' });
    expect(assets.get('CHWP-2-VFD')).toMatchObject({ kind: 'vfd' });
    expect(assets.get('CWP-1-VFD')).toMatchObject({ kind: 'vfd' });
    expect(assets.get('CRAH-1-FAN-VFD')).toMatchObject({ kind: 'vfd' });
    expect(assets.get('CRAH-2-FAN-VFD')).toMatchObject({ kind: 'vfd' });
    expect(assets.get('CHILLER-1')).toMatchObject({ defaultLead: true });
    expect(assets.get('CHWP-1')).toMatchObject({ commonLoopPump: true });
    expect(assets.get('CHWP-2')).toMatchObject({ commonLoopPump: true });
    expect(assets.get('CRAH-1-AIRFLOW-PATH')).toMatchObject({ kind: 'air-path' });
    expect(assets.get('CRAH-2-AIRFLOW-PATH')).toMatchObject({ kind: 'air-path' });
    expect(assets.get('CHW-PLANT-CONTROLLER')).toMatchObject({ kind: 'controller' });
    expect(
      [
        'SENSOR-CHWS-TEMPERATURE',
        'SENSOR-CHWR-TEMPERATURE',
        'SENSOR-SYSTEM-FLOW',
        'SENSOR-REMOTE-DP',
        'SENSOR-CHILLER-1-EVAP-FLOW',
        'SENSOR-CHILLER-2-EVAP-FLOW',
        'SENSOR-CRAH-1-BRANCH-FLOW',
        'SENSOR-CRAH-2-BRANCH-FLOW',
        'SENSOR-CRAH-1-SUPPLY-AIR-TEMPERATURE',
        'SENSOR-CRAH-2-SUPPLY-AIR-TEMPERATURE',
        'SENSOR-CONDENSER-WATER-FLOW',
        'SENSOR-CHILLER-1-ECWT',
        'SENSOR-CHILLER-1-LCWT',
      ].every((id) => assets.get(id)?.kind === 'sensor'),
    ).toBe(true);
  });

  it('derives capacity from valid serial stages instead of summing unrelated cooling equipment', () => {
    const projection = solveMvp02MechanicalTopology(mvp02MechanicalDefinition);

    expect(projection).toMatchObject({
      availablePumpFlowGpm: 700,
      pumpSupportedCoolingCapacityKw: 1300,
      chillerCoolingCapacityKw: 1300,
      crahCoolingCapacityKw: 1300,
      availableCoolingCapacityKw: 1300,
      servedDesignCoolingKw: 600,
      bottleneck: 'BALANCED',
    });
    expect(projection.availableCoolingCapacityKw).not.toBe(2600);
  });

  it('removes a chiller path and its capacity when a fixed evaporator isolation is open', () => {
    const projection = solveMvp02MechanicalTopology(mvp02MechanicalDefinition, {
      openAssetIds: ['CHILLER-1-EVAP-ISO-IN'],
    });

    expect(
      projection.pumpChillerPaths
        .filter((path) => path.chillerId === 'CHILLER-1')
        .every((path) => !path.valid),
    ).toBe(true);
    expect(projection.availableChillerIds).toEqual(['CHILLER-2']);
    expect(projection.availableCoolingCapacityKw).toBe(650);
  });

  it('requires Chiller 1 condenser loop availability before it contributes static cooling capacity', () => {
    const projection = solveMvp02MechanicalTopology(mvp02MechanicalDefinition, {
      unavailableAssetIds: ['CWP-1'],
    });

    expect(
      projection.pumpChillerPaths
        .filter((path) => path.chillerId === 'CHILLER-1')
        .every((path) => !path.valid),
    ).toBe(true);
    expect(projection.availableChillerIds).toEqual(['CHILLER-2']);
    expect(projection.availableCoolingCapacityKw).toBe(650);
  });

  it('limits one-pump static operation to one chiller minimum-flow allocation', () => {
    const projection = solveMvp02MechanicalTopology(mvp02MechanicalDefinition, {
      unavailableAssetIds: ['CHWP-2'],
    });

    expect(projection.availablePumpIds).toEqual(['CHWP-1']);
    expect(projection.availablePumpFlowGpm).toBe(350);
    expect(projection.availableChillerIds).toEqual(['CHILLER-1']);
    expect(projection.availableCoolingCapacityKw).toBe(650);
  });

  it('keeps the frozen ratings as executable authority rather than copyable runtime constants', () => {
    expect(mvp02MechanicalEngineering).toMatchObject({
      designItLoadKw: 600,
      designCoolingLoadKw: 600,
      chillerCapacityKw: 650,
      crahCapacityKw: 650,
      chwpRatedFlowGpm: 350,
      chwpHeadFt: 75,
      chillerMinimumEvaporatorFlowGpm: 210,
      twoChillerMinimumAggregateFlowGpm: 420,
      twoChillerBypassTargetGpm: 450,
      chilledWaterSupplySetpointF: 45,
      chilledWaterReturnDesignF: 57,
      chiller1CondenserWaterRangeF: 10,
      chiller1DesignOutdoorWetBulbF: 78,
      chiller1CoolingTowerApproachF: 7,
      crahDesignAirflowCfm: 105000,
      crahPicvMaximumFlowGpm: 350,
      electrical: { chiller1MaximumKw: 120, chiller2MaximumKw: 210 },
      ampacity: { chiller1A: 225, chiller2A: 400, crahBranchA: 60 },
    });
  });

  it('produces an identical static mechanical projection and checksum for repeated inputs', () => {
    const first = solveMvp02MechanicalTopology(mvp02MechanicalDefinition);
    const second = solveMvp02MechanicalTopology(mvp02MechanicalDefinition);

    expect(first).toEqual(second);
    expect(first.checksum).toBe(second.checksum);
  });
});
