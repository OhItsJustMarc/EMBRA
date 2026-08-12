import { checksumValue } from '@/simulation/checksum';
import type { JsonValue } from '@/simulation/types';
import type {
  Mvp02ElectricalAsset,
  Mvp02ElectricalAssetProjection,
  Mvp02ElectricalConnection,
  Mvp02ElectricalDefinition,
  Mvp02ElectricalLoad,
  Mvp02ElectricalLoadProjection,
  Mvp02ElectricalStaticConditions,
  Mvp02ElectricalStaticProjection,
  Mvp02ElectricalTrainProjection,
  Mvp02SourceId,
} from '@/electrical/mvp02/types';

const defaultSourceAvailability: Readonly<Record<Mvp02SourceId, boolean>> = {
  'PUBLIC-UTILITY': true,
  'GEN-A': false,
  'GEN-B': false,
};

function assetMap(
  definition: Mvp02ElectricalDefinition,
): ReadonlyMap<string, Mvp02ElectricalAsset> {
  return new Map(definition.assets.map((asset) => [asset.id, asset]));
}

function isConnectionActive(
  connection: Mvp02ElectricalConnection,
  assets: ReadonlyMap<string, Mvp02ElectricalAsset>,
  conditions: Mvp02ElectricalStaticConditions,
): boolean {
  if (
    conditions.unavailableAssetIds?.includes(connection.fromAssetId) ||
    conditions.unavailableAssetIds?.includes(connection.toAssetId)
  ) {
    return false;
  }
  if (connection.stsSource !== undefined) {
    return (conditions.stsSelectedSource ?? 'A') === connection.stsSource;
  }

  if (connection.switchAssetId === undefined) {
    return true;
  }

  if (conditions.openSwitchAssetIds?.includes(connection.switchAssetId)) {
    return false;
  }

  if (conditions.closedSwitchAssetIds?.includes(connection.switchAssetId)) {
    return true;
  }

  return !assets.get(connection.switchAssetId)?.normallyOpen;
}

interface EnergizationState {
  readonly suppliedBy: ReadonlyMap<string, readonly Mvp02SourceId[]>;
  readonly sourceConflictAssetIds: readonly string[];
}

/**
 * Resolves the directed supply graph. If an asset is reachable from more than
 * one independent available source, it is deliberately not energized. This is
 * the minimum 0.2A invariant preventing a topology-only solver from asserting
 * an impossible parallel source; operational interlocks remain 0.2B work.
 */
function solveEnergization(
  definition: Mvp02ElectricalDefinition,
  conditions: Mvp02ElectricalStaticConditions,
): EnergizationState {
  const assets = assetMap(definition);
  const adjacency = new Map<string, string[]>();
  for (const asset of definition.assets) adjacency.set(asset.id, []);

  for (const connection of definition.connections) {
    if (!isConnectionActive(connection, assets, conditions)) continue;
    adjacency.get(connection.fromAssetId)?.push(connection.toAssetId);
  }

  const sourceAvailability = { ...defaultSourceAvailability, ...conditions.availableSources };
  const reachableSources = new Map<string, Set<Mvp02SourceId>>();
  const queue: Array<{ readonly assetId: string; readonly sourceId: Mvp02SourceId }> = [];
  for (const asset of definition.assets) {
    if (
      asset.sourceId !== undefined &&
      sourceAvailability[asset.sourceId] &&
      !conditions.unavailableAssetIds?.includes(asset.id)
    ) {
      queue.push({ assetId: asset.id, sourceId: asset.sourceId });
    }
  }

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) continue;
    const sourceSet = reachableSources.get(current.assetId) ?? new Set<Mvp02SourceId>();
    if (sourceSet.has(current.sourceId)) continue;
    sourceSet.add(current.sourceId);
    reachableSources.set(current.assetId, sourceSet);
    for (const nextAssetId of adjacency.get(current.assetId) ?? []) {
      queue.push({ assetId: nextAssetId, sourceId: current.sourceId });
    }
  }

  const suppliedBy = new Map<string, readonly Mvp02SourceId[]>();
  const sourceConflictAssetIds: string[] = [];
  for (const asset of definition.assets) {
    const sources = [...(reachableSources.get(asset.id) ?? [])].sort((left, right) =>
      left.localeCompare(right),
    ) as readonly Mvp02SourceId[];
    if (sources.length > 1) {
      sourceConflictAssetIds.push(asset.id);
      suppliedBy.set(asset.id, []);
    } else {
      suppliedBy.set(asset.id, sources);
    }
  }

  return { suppliedBy, sourceConflictAssetIds };
}

function projectedAssetState(
  asset: Mvp02ElectricalAsset,
  suppliedBy: readonly Mvp02SourceId[],
): Mvp02ElectricalAssetProjection {
  const energized = suppliedBy.length > 0;
  return {
    assetId: asset.id,
    energized,
    nominalVoltageV: energized ? (asset.outputVoltageV ?? asset.inputVoltageV) : undefined,
    suppliedBy,
  };
}

function trainCapacity(
  train: 'A' | 'B',
  assets: Readonly<Record<string, Mvp02ElectricalAssetProjection>>,
  definition: Mvp02ElectricalDefinition,
): number {
  const transformer = assets[`XFMR-${train}`];
  const upsOutput = assets[`UPS-OUT-SWBD-${train}`];
  if (transformer?.energized !== true || upsOutput?.energized !== true) return 0;
  return Math.min(
    definition.engineering.transformerUsableCapacityKw,
    definition.engineering.upsCapacityKw,
  );
}

function isEnergized(
  assets: Readonly<Record<string, Mvp02ElectricalAssetProjection>>,
  assetId: string | undefined,
): boolean {
  return assetId !== undefined && assets[assetId]?.energized === true;
}

function loadProjection(
  load: Mvp02ElectricalLoad,
  assets: Readonly<Record<string, Mvp02ElectricalAssetProjection>>,
  remainingCapacity: Record<'A' | 'B', number>,
  stsSelectedSource: 'A' | 'B' | 'NONE',
): Mvp02ElectricalLoadProjection {
  if (load.kind === 'single-cord') {
    const selectedTrain = stsSelectedSource === 'NONE' ? undefined : stsSelectedSource;
    const canServe =
      selectedTrain !== undefined &&
      isEnergized(assets, load.outputAssetId) &&
      remainingCapacity[selectedTrain] >= load.demandKw;
    if (canServe && selectedTrain !== undefined) {
      remainingCapacity[selectedTrain] -= load.demandKw;
      return {
        loadId: load.id,
        demandKw: load.demandKw,
        servedKw: load.demandKw,
        unservedKw: 0,
        availability: selectedTrain === 'A' ? 'SINGLE_PATH_A' : 'SINGLE_PATH_B',
        allocatedKw: {
          A: selectedTrain === 'A' ? load.demandKw : 0,
          B: selectedTrain === 'B' ? load.demandKw : 0,
        },
      };
    }
    return {
      loadId: load.id,
      demandKw: load.demandKw,
      servedKw: 0,
      unservedKw: load.demandKw,
      availability: 'NO_VALID_PATH',
      allocatedKw: { A: 0, B: 0 },
    };
  }

  const pathAValid = isEnergized(assets, load.pathAAssetId);
  const pathBValid = isEnergized(assets, load.pathBAssetId);
  const splitDemandKw = load.demandKw / 2;
  if (
    pathAValid &&
    pathBValid &&
    remainingCapacity.A >= splitDemandKw &&
    remainingCapacity.B >= splitDemandKw
  ) {
    remainingCapacity.A -= splitDemandKw;
    remainingCapacity.B -= splitDemandKw;
    return {
      loadId: load.id,
      demandKw: load.demandKw,
      servedKw: load.demandKw,
      unservedKw: 0,
      availability: 'DUAL_PATH',
      allocatedKw: { A: splitDemandKw, B: splitDemandKw },
    };
  }
  if (pathAValid && remainingCapacity.A >= load.demandKw) {
    remainingCapacity.A -= load.demandKw;
    return {
      loadId: load.id,
      demandKw: load.demandKw,
      servedKw: load.demandKw,
      unservedKw: 0,
      availability: 'SINGLE_PATH_A',
      allocatedKw: { A: load.demandKw, B: 0 },
    };
  }
  if (pathBValid && remainingCapacity.B >= load.demandKw) {
    remainingCapacity.B -= load.demandKw;
    return {
      loadId: load.id,
      demandKw: load.demandKw,
      servedKw: load.demandKw,
      unservedKw: 0,
      availability: 'SINGLE_PATH_B',
      allocatedKw: { A: 0, B: load.demandKw },
    };
  }
  return {
    loadId: load.id,
    demandKw: load.demandKw,
    servedKw: 0,
    unservedKw: load.demandKw,
    availability: 'NO_VALID_PATH',
    allocatedKw: { A: 0, B: 0 },
  };
}

function trainProjection(
  train: 'A' | 'B',
  capacityKw: number,
  connectedLoadKw: number,
): Mvp02ElectricalTrainProjection {
  return {
    train,
    energized: capacityKw > 0,
    connectedLoadKw,
    availableCapacityKw: capacityKw,
    loadingPercent:
      capacityKw === 0 ? 0 : Number(((connectedLoadKw / capacityKw) * 100).toFixed(3)),
  };
}

/**
 * Solves the immutable 0.2A definition without React, commands, timers, or
 * controller state. It is deliberately a static topology/capacity projection.
 */
export function solveMvp02ElectricalTopology(
  definition: Mvp02ElectricalDefinition,
  conditions: Mvp02ElectricalStaticConditions = {},
): Mvp02ElectricalStaticProjection {
  const energization = solveEnergization(definition, conditions);
  const assets = Object.fromEntries(
    definition.assets.map((asset) => [
      asset.id,
      projectedAssetState(asset, energization.suppliedBy.get(asset.id) ?? []),
    ]),
  ) as Readonly<Record<string, Mvp02ElectricalAssetProjection>>;

  const capacities = {
    A: trainCapacity('A', assets, definition),
    B: trainCapacity('B', assets, definition),
  };
  const remainingCapacity = { ...capacities };
  const stsSelectedSource = conditions.stsSelectedSource ?? 'A';
  const loads = definition.loads.map((load) =>
    loadProjection(load, assets, remainingCapacity, stsSelectedSource),
  );
  const connectedLoad = loads.reduce(
    (result, load) => ({
      A: result.A + load.allocatedKw.A,
      B: result.B + load.allocatedKw.B,
    }),
    { A: 0, B: 0 },
  );
  const trains = {
    A: trainProjection('A', capacities.A, connectedLoad.A),
    B: trainProjection('B', capacities.B, connectedLoad.B),
  };
  const totalItDemandKw = loads.reduce((total, load) => total + load.demandKw, 0);
  const deliveredItLoadKw = loads.reduce((total, load) => total + load.servedKw, 0);
  const unservedItLoadKw = totalItDemandKw - deliveredItLoadKw;
  const checksumInput = {
    definitionId: definition.id,
    assets,
    loads,
    trains,
    totalItDemandKw,
    deliveredItLoadKw,
    unservedItLoadKw,
    sourceConflictAssetIds: energization.sourceConflictAssetIds,
  };

  return {
    ...checksumInput,
    checksum: checksumValue(checksumInput as unknown as JsonValue),
  };
}
