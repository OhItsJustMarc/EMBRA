import { checksumValue } from '@/simulation/checksum';
import { freezeValue } from '@/simulation/immutable';

import type {
  Mvp02MechanicalAsset,
  Mvp02MechanicalCrahPathProjection,
  Mvp02MechanicalDefinition,
  Mvp02MechanicalMedium,
  Mvp02MechanicalPumpChillerPathProjection,
  Mvp02MechanicalStaticConditions,
  Mvp02MechanicalStaticProjection,
} from '@/mechanical/mvp02/types';

const pumpIds = ['CHWP-1', 'CHWP-2'] as const;
const chillerIds = ['CHILLER-1', 'CHILLER-2'] as const;
const crahIds = ['CRAH-1', 'CRAH-2'] as const;

function isClosed(
  asset: Mvp02MechanicalAsset,
  conditions: Mvp02MechanicalStaticConditions,
): boolean {
  if (conditions.openAssetIds?.includes(asset.id)) {
    return false;
  }
  if (conditions.closedAssetIds?.includes(asset.id)) {
    return true;
  }
  return !asset.normallyClosed;
}

function hasPath(
  definition: Mvp02MechanicalDefinition,
  medium: Mvp02MechanicalMedium,
  sourceAssetId: string,
  targetAssetId: string,
  availableAssetIds: ReadonlySet<string>,
  conditions: Mvp02MechanicalStaticConditions,
): boolean {
  const pending = [sourceAssetId];
  const visited = new Set<string>();
  const assets = new Map(definition.assets.map((asset) => [asset.id, asset]));

  while (pending.length > 0) {
    const current = pending.shift();
    if (!current || visited.has(current)) {
      continue;
    }
    if (current === targetAssetId) {
      return true;
    }
    visited.add(current);

    for (const connection of definition.connections) {
      if (connection.medium !== medium || connection.fromAssetId !== current) {
        continue;
      }
      if (!availableAssetIds.has(connection.toAssetId)) {
        continue;
      }
      const switchAsset = connection.switchAssetId
        ? assets.get(connection.switchAssetId)
        : undefined;
      if (switchAsset && !isClosed(switchAsset, conditions)) {
        continue;
      }
      pending.push(connection.toAssetId);
    }
  }

  return false;
}

function findElectricallyAvailableAssetIds(
  definition: Mvp02MechanicalDefinition,
  conditions: Mvp02MechanicalStaticConditions,
  unavailableAssetIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const availableBoundaries = new Set(
    conditions.availableElectricalConnectionPointIds ?? ['MECH-SWBD-A', 'MECH-SWBD-B'],
  );
  const available = new Set<string>();
  const pending = [...availableBoundaries].filter((assetId) => !unavailableAssetIds.has(assetId));

  while (pending.length > 0) {
    const current = pending.shift();
    if (!current || available.has(current)) {
      continue;
    }
    available.add(current);
    for (const connection of definition.connections) {
      if (
        connection.medium === 'electrical' &&
        connection.fromAssetId === current &&
        !unavailableAssetIds.has(connection.toAssetId)
      ) {
        pending.push(connection.toAssetId);
      }
    }
  }

  return available;
}

function minimumCapacityStage(
  pumpSupportedCoolingCapacityKw: number,
  chillerCoolingCapacityKw: number,
  crahCoolingCapacityKw: number,
): Mvp02MechanicalStaticProjection['bottleneck'] {
  const values = [pumpSupportedCoolingCapacityKw, chillerCoolingCapacityKw, crahCoolingCapacityKw];
  if (values.some((value) => value === 0)) {
    return 'NO_VALID_PATH';
  }
  const smallest = Math.min(...values);
  const matching = values.filter((value) => value === smallest).length;
  if (matching > 1) {
    return 'BALANCED';
  }
  if (smallest === pumpSupportedCoolingCapacityKw) {
    return 'PUMP_FLOW';
  }
  return smallest === chillerCoolingCapacityKw ? 'CHILLER' : 'CRAH';
}

/**
 * Calculates static topology and capacity from the fixed MVP 0.2C definition.
 * It intentionally does not start equipment, advance timers, emit events, or
 * couple electrical and mechanical runtimes.
 */
export function solveMvp02MechanicalTopology(
  definition: Mvp02MechanicalDefinition,
  conditions: Mvp02MechanicalStaticConditions = {},
): Mvp02MechanicalStaticProjection {
  const unavailableAssetIds = new Set(conditions.unavailableAssetIds);
  const electricallyAvailableAssetIds = findElectricallyAvailableAssetIds(
    definition,
    conditions,
    unavailableAssetIds,
  );
  const assetById = new Map(definition.assets.map((asset) => [asset.id, asset]));
  const availableAssetIds = new Set(
    definition.assets
      .filter((asset) => {
        if (unavailableAssetIds.has(asset.id)) {
          return false;
        }
        return !asset.electricalConnectionPointId || electricallyAvailableAssetIds.has(asset.id);
      })
      .map((asset) => asset.id),
  );
  const assets = Object.fromEntries(
    definition.assets.map((asset) => [
      asset.id,
      {
        assetId: asset.id,
        electricallyAvailable: electricallyAvailableAssetIds.has(asset.id),
        available: availableAssetIds.has(asset.id),
      },
    ]),
  );

  const chiller1CondenserLoopAvailable =
    availableAssetIds.has('CWP-1') &&
    availableAssetIds.has('CT-1-FAN') &&
    hasPath(
      definition,
      'condenser-water',
      'CT-1-BASIN',
      'CHILLER-1-CONDENSER',
      availableAssetIds,
      conditions,
    ) &&
    hasPath(
      definition,
      'condenser-water',
      'CHILLER-1-CONDENSER',
      'CT-1-BASIN',
      availableAssetIds,
      conditions,
    );

  const pumpChillerPaths = pumpIds.flatMap((pumpId) =>
    chillerIds.map((chillerId) => {
      const valid =
        availableAssetIds.has(pumpId) &&
        availableAssetIds.has(chillerId) &&
        hasPath(
          definition,
          'chilled-water',
          'CHW-RETURN-HEADER',
          pumpId,
          availableAssetIds,
          conditions,
        ) &&
        hasPath(definition, 'chilled-water', pumpId, chillerId, availableAssetIds, conditions) &&
        hasPath(
          definition,
          'chilled-water',
          chillerId,
          'CHW-SUPPLY-HEADER',
          availableAssetIds,
          conditions,
        ) &&
        (chillerId !== 'CHILLER-1' || chiller1CondenserLoopAvailable);
      return { pumpId, chillerId, valid } satisfies Mvp02MechanicalPumpChillerPathProjection;
    }),
  );
  const availablePumpIds = pumpIds.filter((pumpId) =>
    pumpChillerPaths.some((path) => path.pumpId === pumpId && path.valid),
  );
  const availablePumpFlowGpm = availablePumpIds.reduce(
    (total, pumpId) => total + (assetById.get(pumpId)?.rating?.flowGpm ?? 0),
    0,
  );
  const maximumChillerCountSupportedByFlow = Math.min(
    chillerIds.length,
    Math.floor(availablePumpFlowGpm / definition.engineering.chillerMinimumEvaporatorFlowGpm),
  );
  const availableChillerIds = chillerIds
    .filter((chillerId) =>
      pumpChillerPaths.some((path) => path.chillerId === chillerId && path.valid),
    )
    .slice(0, maximumChillerCountSupportedByFlow);

  const crahPaths = crahIds.map((crahId) => {
    const valid =
      availableAssetIds.has(crahId) &&
      hasPath(
        definition,
        'chilled-water',
        'CHW-SUPPLY-HEADER',
        crahId,
        availableAssetIds,
        conditions,
      ) &&
      hasPath(
        definition,
        'chilled-water',
        crahId,
        'CHW-RETURN-HEADER',
        availableAssetIds,
        conditions,
      );
    return { crahId, valid } satisfies Mvp02MechanicalCrahPathProjection;
  });
  const availableCrahIds = crahPaths.filter((path) => path.valid).map((path) => path.crahId);
  const pumpSupportedCoolingCapacityKw =
    maximumChillerCountSupportedByFlow * definition.engineering.chillerCapacityKw;
  const chillerCoolingCapacityKw =
    availableChillerIds.length * definition.engineering.chillerCapacityKw;
  const crahCoolingCapacityKw = availableCrahIds.length * definition.engineering.crahCapacityKw;
  const availableCoolingCapacityKw = Math.min(
    pumpSupportedCoolingCapacityKw,
    chillerCoolingCapacityKw,
    crahCoolingCapacityKw,
  );
  const resultWithoutChecksum = {
    definitionId: definition.id,
    assets,
    pumpChillerPaths,
    crahPaths,
    availablePumpIds,
    availableChillerIds,
    availableCrahIds,
    availablePumpFlowGpm,
    pumpSupportedCoolingCapacityKw,
    chillerCoolingCapacityKw,
    crahCoolingCapacityKw,
    availableCoolingCapacityKw,
    servedDesignCoolingKw: Math.min(
      availableCoolingCapacityKw,
      definition.engineering.designCoolingLoadKw,
    ),
    bottleneck: minimumCapacityStage(
      pumpSupportedCoolingCapacityKw,
      chillerCoolingCapacityKw,
      crahCoolingCapacityKw,
    ),
  } as const;

  return freezeValue({
    ...resultWithoutChecksum,
    checksum: checksumValue(resultWithoutChecksum),
  });
}
