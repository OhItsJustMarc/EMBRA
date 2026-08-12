import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  mvp02ElectricalDefinition,
  mvp02ElectricalEngineering,
  solveMvp02ElectricalTopology,
} from '@/electrical';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('MVP 0.2A fixed electrical architecture', () => {
  it('aligns the legacy facility UPS metadata with the frozen 750 kW authority', async () => {
    const facility = JSON.parse(
      await readFile(resolve(projectRoot, 'content/facilities/mvp01-facility.json'), 'utf8'),
    ) as { readonly equipment: readonly { readonly id: string; readonly ratingKw?: number }[] };
    const ups = facility.equipment.find((equipment) => equipment.id === 'UPS-A');

    expect(ups?.ratingKw).toBe(mvp02ElectricalEngineering.upsCapacityKw);
    expect(mvp02ElectricalEngineering.upsCapacityKw).toBe(750);
  });

  it('initializes the expanded fixed topology with stable unique IDs without React', () => {
    expect(globalThis.document).toBeUndefined();

    const ids = mvp02ElectricalDefinition.assets.map((asset) => asset.id);
    expect(mvp02ElectricalDefinition.id).toBe('embra-mvp-0.2-reference-facility-electrical');
    expect(Object.isFrozen(mvp02ElectricalDefinition)).toBe(true);
    expect(Object.isFrozen(mvp02ElectricalDefinition.assets)).toBe(true);
    expect(Object.isFrozen(mvp02ElectricalDefinition.assets[0])).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        'PUBLIC-UTILITY',
        'UTILITY-FEEDER-A',
        'UTILITY-FEEDER-B',
        'CB-UA',
        'CB-UB',
        'MV-BUS-A',
        'MV-BUS-B',
        'GEN-A',
        'GEN-B',
        'CB-GA',
        'CB-GB',
        'CB-TIE-MV',
        'XFMR-A',
        'XFMR-B',
        'LV-BUS-A',
        'LV-BUS-B',
        'UPS-A',
        'UPS-B',
        'UPS-OUT-SWBD-A',
        'UPS-OUT-SWBD-B',
        'PDU-A',
        'PDU-B',
        'BUSWAY-A',
        'BUSWAY-B',
        'RPP-A',
        'RPP-B',
        'STS-1',
        'PDU-S',
        'RPP-S',
        'MECH-SWBD-A',
        'MECH-SWBD-B',
        'RACK-01',
        'RACK-30',
      ]),
    );
    expect(ids.filter((id) => /^RACK-\d{2}$/.test(id))).toHaveLength(30);
  });

  it('keeps the MV tie normally open and both electrical trains independent', () => {
    const tie = mvp02ElectricalDefinition.assets.find((asset) => asset.id === 'CB-TIE-MV');
    expect(tie).toMatchObject({ normallyOpen: true, train: 'SHARED', inputVoltageV: 13200 });

    const normal = solveMvp02ElectricalTopology(mvp02ElectricalDefinition);
    const trainALoss = solveMvp02ElectricalTopology(mvp02ElectricalDefinition, {
      openSwitchAssetIds: ['CB-UA'],
    });

    expect(normal.assets['MV-BUS-A']).toMatchObject({ energized: true, nominalVoltageV: 13200 });
    expect(normal.assets['MV-BUS-B']).toMatchObject({ energized: true, nominalVoltageV: 13200 });
    expect(trainALoss.assets['MV-BUS-A']?.energized).toBe(false);
    expect(trainALoss.assets['LV-BUS-A']?.energized).toBe(false);
    expect(trainALoss.assets['MV-BUS-B']?.energized).toBe(true);
    expect(trainALoss.assets['LV-BUS-B']?.energized).toBe(true);
    expect(trainALoss.assets['CB-TIE-MV']?.energized).toBe(false);
  });

  it('propagates 13.2 kV through each transformer to 480 V and each PDU to 208Y/120 V', () => {
    const projection = solveMvp02ElectricalTopology(mvp02ElectricalDefinition);

    expect(projection.assets['XFMR-A']).toMatchObject({ energized: true, nominalVoltageV: 480 });
    expect(projection.assets['XFMR-B']).toMatchObject({ energized: true, nominalVoltageV: 480 });
    expect(projection.assets['LV-BUS-A']).toMatchObject({ energized: true, nominalVoltageV: 480 });
    expect(projection.assets['LV-BUS-B']).toMatchObject({ energized: true, nominalVoltageV: 480 });
    expect(projection.assets['PDU-A']).toMatchObject({ energized: true, nominalVoltageV: 208 });
    expect(projection.assets['PDU-B']).toMatchObject({ energized: true, nominalVoltageV: 208 });
    expect(projection.assets['PDU-S']).toMatchObject({ energized: true, nominalVoltageV: 208 });
  });

  it('represents UPS, PDU, busway, RPP, rack, STS, single-cord, and mechanical paths', () => {
    const pathIds = new Set(mvp02ElectricalDefinition.connections.map((path) => path.id));
    const stsPaths = mvp02ElectricalDefinition.connections.filter(
      (path) => path.toAssetId === 'STS-1',
    );
    const projection = solveMvp02ElectricalTopology(mvp02ElectricalDefinition);

    const requiredPathIds = [
      'PATH-OUT-SWBD-PDU-A',
      'PATH-PDU-BUSWAY-A',
      'PATH-PDU-RPP-A',
      'PATH-BUSWAY-A-TAP-RACK-01',
      'PATH-RACK-PDU-A-PSU-RACK-01',
      'PATH-STS-PDU-S',
      'PATH-PDU-S-RPP-S',
      'PATH-RPP-S-SINGLE-CORD-LOAD',
      'PATH-LV-MECH-SWBD-A',
      'PATH-LV-MECH-SWBD-B',
    ];
    expect(requiredPathIds.every((pathId) => pathIds.has(pathId))).toBe(true);
    expect(stsPaths).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'PATH-OUT-SWBD-STS-A', voltageV: 480, stsSource: 'A' }),
        expect.objectContaining({ id: 'PATH-OUT-SWBD-STS-B', voltageV: 480, stsSource: 'B' }),
      ]),
    );
    expect(projection.assets['PSU-A-RACK-01']?.energized).toBe(true);
    expect(projection.assets['PSU-B-RACK-01']?.energized).toBe(true);
    expect(projection.assets['RPP-S']).toMatchObject({ energized: true, nominalVoltageV: 208 });
    expect(projection.assets['MECH-SWBD-A']).toMatchObject({
      energized: true,
      nominalVoltageV: 480,
    });
    expect(projection.assets['MECH-SWBD-B']).toMatchObject({
      energized: true,
      nominalVoltageV: 480,
    });
  });

  it('uses the exact 500 kW dual-cord plus 100 kW STS accounting and normal 350/250 split', () => {
    const projection = solveMvp02ElectricalTopology(mvp02ElectricalDefinition);
    const dualCordDemandKw = projection.loads
      .filter((load) => load.loadId !== 'LOAD-STS-SINGLE-CORD')
      .reduce((total, load) => total + load.demandKw, 0);
    const stsLoad = projection.loads.find((load) => load.loadId === 'LOAD-STS-SINGLE-CORD');

    expect(mvp02ElectricalEngineering.dualCordRackLoadKw).toBe(450);
    expect(mvp02ElectricalEngineering.dualCordNetworkLoadKw).toBe(50);
    expect(mvp02ElectricalEngineering.stsSingleCordLoadKw).toBe(100);
    expect(dualCordDemandKw).toBe(500);
    expect(stsLoad).toMatchObject({ servedKw: 100, availability: 'SINGLE_PATH_A' });
    expect(projection).toMatchObject({
      totalItDemandKw: 600,
      deliveredItLoadKw: 600,
      unservedItLoadKw: 0,
      trains: {
        A: { connectedLoadKw: 350, availableCapacityKw: 750 },
        B: { connectedLoadKw: 250, availableCapacityKw: 750 },
      },
    });
  });

  it('redistributes every dual-cord load to the surviving path without double counting', () => {
    const projection = solveMvp02ElectricalTopology(mvp02ElectricalDefinition, {
      openSwitchAssetIds: ['UOB-A'],
      stsSelectedSource: 'B',
    });

    const dualCordLoads = projection.loads.filter((load) => load.loadId !== 'LOAD-STS-SINGLE-CORD');
    expect(dualCordLoads.every((load) => load.availability === 'SINGLE_PATH_B')).toBe(true);
    expect(dualCordLoads.reduce((total, load) => total + load.servedKw, 0)).toBe(500);
    expect(dualCordLoads.reduce((total, load) => total + load.allocatedKw.A, 0)).toBe(0);
    expect(dualCordLoads.reduce((total, load) => total + load.allocatedKw.B, 0)).toBe(500);
    expect(projection).toMatchObject({
      deliveredItLoadKw: 600,
      unservedItLoadKw: 0,
      trains: { A: { connectedLoadKw: 0 }, B: { connectedLoadKw: 600 } },
    });
  });

  it('de-energizes paths from an open source breaker and suppresses a static independent-source parallel', () => {
    const isolated = solveMvp02ElectricalTopology(mvp02ElectricalDefinition, {
      openSwitchAssetIds: ['CB-LVA'],
    });
    const parallelSource = solveMvp02ElectricalTopology(mvp02ElectricalDefinition, {
      availableSources: { 'GEN-A': true },
    });

    expect(isolated.assets['MV-BUS-A']?.energized).toBe(true);
    expect(isolated.assets['LV-BUS-A']?.energized).toBe(false);
    expect(isolated.trains.A).toMatchObject({ availableCapacityKw: 0, connectedLoadKw: 0 });
    expect(parallelSource.assets['MV-BUS-A']?.energized).toBe(false);
    expect(parallelSource.sourceConflictAssetIds).toContain('MV-BUS-A');
    expect(parallelSource.trains.B).toMatchObject({ energized: true, connectedLoadKw: 500 });
  });

  it('produces the same static projection and checksum for repeated runs', () => {
    const first = solveMvp02ElectricalTopology(mvp02ElectricalDefinition);
    const second = solveMvp02ElectricalTopology(mvp02ElectricalDefinition);

    expect(first).toEqual(second);
    expect(first.checksum).toBe(second.checksum);
  });
});
