import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import type { InteractionMode, MotionMode } from '@/app/displayPreferences';
import {
  getEquipmentMeasurement,
  getEquipmentNameLines,
  getEquipmentStateLines,
  getEquipmentTag,
} from '@/app/hmiPresentation';
import type { DiagramConnection, MockEquipment, MockStudio } from '@/app/mockStudio';

interface StudioDiagramProps {
  readonly studio: MockStudio;
  readonly selectedEquipmentId: string;
  readonly onSelectEquipment: (equipmentId: string) => void;
  readonly simulationStatus: 'running' | 'paused';
  readonly motionMode: MotionMode;
  readonly interactionMode: InteractionMode;
  readonly inspectorCollapsed: boolean;
}

interface NodePlacement {
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
}

const diagramWidth = 1280;
const diagramHeight = 680;
const nodeWidth = 168;
const nodeHeight = 154;
const labelHeight = 96;
const defaultFitZoom = 0.86;
const electricalFitZoom = 0.94;
const maxZoom = 1.5;
const zoomIncrement = 0.16;

interface DiagramViewBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const fullDiagramBounds: DiagramViewBounds = {
  x: 0,
  y: 0,
  width: diagramWidth,
  height: diagramHeight,
};

/**
 * The fixed electrical geometry occupies a narrower engineering envelope than
 * the shared canvas. Tightening only its resting viewport gives the one-line
 * the priority it needs without moving a symbol or changing topology.
 */
const electricalViewBounds: DiagramViewBounds = {
  x: 34,
  y: -14,
  width: 1204,
  height: 642,
};

/**
 * The mechanical train occupies the lower, process-focused portion of the
 * shared canvas. Its resting view removes unused upper-canvas space while
 * retaining the complete fixed P&ID, including both header labels.
 */
const mechanicalViewBounds: DiagramViewBounds = {
  x: 0,
  y: 112,
  width: 1280,
  height: 568,
};

const electricalLayout: Readonly<Record<string, NodePlacement>> = {
  'CRITICAL-BUS-A': { x: 620, y: 122, width: 168, height: 450 },
  'CRITICAL-LOAD': { x: 1060, y: 230 },
  'GEN-BREAKER-A': { x: 350, y: 440 },
  'GENERATOR-A': { x: 100, y: 440 },
  'MAIN-A': { x: 240, y: 230 },
  'MECHANICAL-DISTRIBUTION': { x: 1060, y: 18 },
  'TRANSFORMER-A': { x: 440, y: 230 },
  'UPS-A': { x: 840, y: 230 },
  'UTILITY-A': { x: 40, y: 230 },
};

const mechanicalLayout: Readonly<Record<string, NodePlacement>> = {
  'CHILLER-1': { x: 480, y: 285 },
  'CHW-RETURN': { x: 720, y: 500 },
  'CHW-SUPPLY': { x: 720, y: 185 },
  'CHW-VALVE-1': { x: 950, y: 185 },
  'CRAH-1': { x: 1060, y: 345 },
  'CHWP-1': { x: 230, y: 285 },
  'MECH-DIST': { x: 30, y: 285 },
};

const diagramLegend = [
  ['normal', 'Normal / static'],
  ['energized', 'Energized'],
  ['de-energized', 'De-energized'],
  ['warning', 'Warning'],
  ['alarm', 'Alarm / trip'],
  ['unavailable', 'Unavailable'],
] as const;

const motionGuidance =
  'Moving markers show an energized path or confirmed flow; static emphasis remains when paused or Motion is Off.';

function handleNodeKeyDown(
  event: KeyboardEvent<SVGGElement>,
  equipmentId: string,
  onSelectEquipment: (selectedEquipmentId: string) => void,
): void {
  if (event.key !== 'Enter' && event.key !== ' ') {
    return;
  }

  event.preventDefault();
  onSelectEquipment(equipmentId);
}

function getPlacement(studio: MockStudio, equipment: MockEquipment): NodePlacement {
  const layout = studio.id === 'electrical' ? electricalLayout : mechanicalLayout;
  return layout[equipment.id] ?? equipment.diagram;
}

function getNodeCenter(placement: NodePlacement): { readonly x: number; readonly y: number } {
  return {
    x: placement.x + (placement.width ?? nodeWidth) / 2,
    y: placement.y + 116,
  };
}

function ElectricalSymbol({
  equipment,
  center,
}: {
  readonly equipment: MockEquipment;
  readonly center: { readonly x: number; readonly y: number };
}): React.JSX.Element {
  const breakerOpen = equipment.status.toLowerCase() === 'open';

  if (equipment.id === 'UTILITY-A') {
    return (
      <g className="schematic-symbol schematic-symbol--utility" aria-hidden="true">
        <circle cx={center.x} cy={center.y} r="32" />
        <path d={`M ${center.x - 19} ${center.y} q 6 -13 12 0 t 12 0 t 12 0`} />
      </g>
    );
  }

  if (equipment.kind === 'Breaker') {
    return (
      <g className="schematic-symbol schematic-symbol--breaker" aria-hidden="true">
        <line x1={center.x - 43} y1={center.y} x2={center.x - 18} y2={center.y} />
        <line x1={center.x + 18} y1={center.y} x2={center.x + 43} y2={center.y} />
        <circle cx={center.x - 18} cy={center.y} r="4" />
        <circle cx={center.x + 18} cy={center.y} r="4" />
        {breakerOpen ? (
          <line x1={center.x - 18} y1={center.y} x2={center.x + 9} y2={center.y - 24} />
        ) : (
          <line x1={center.x - 18} y1={center.y} x2={center.x + 18} y2={center.y} />
        )}
      </g>
    );
  }

  if (equipment.id === 'TRANSFORMER-A') {
    return (
      <g className="schematic-symbol schematic-symbol--transformer" aria-hidden="true">
        <circle cx={center.x - 16} cy={center.y} r="22" />
        <circle cx={center.x + 16} cy={center.y} r="22" />
        <line x1={center.x} y1={center.y - 28} x2={center.x} y2={center.y + 28} />
      </g>
    );
  }

  if (equipment.id === 'GENERATOR-A') {
    return (
      <g className="schematic-symbol schematic-symbol--generator" aria-hidden="true">
        <circle cx={center.x} cy={center.y} r="32" />
        <text x={center.x} y={center.y + 7} textAnchor="middle">
          G
        </text>
      </g>
    );
  }

  if (equipment.id === 'UPS-A') {
    return (
      <g className="schematic-symbol schematic-symbol--ups" aria-hidden="true">
        <rect x={center.x - 35} y={center.y - 28} width="70" height="56" rx="2" />
        <path d={`M ${center.x - 17} ${center.y + 3} h 11 l 6 -14 l 10 24 l 7 -10 h 10`} />
      </g>
    );
  }

  if (equipment.id === 'CRITICAL-LOAD' || equipment.id === 'MECHANICAL-DISTRIBUTION') {
    return (
      <g className="schematic-symbol schematic-symbol--load" aria-hidden="true">
        <path d={`M ${center.x - 36} ${center.y} h 13 l 7 -15 l 13 30 l 13 -30 l 7 15 h 13`} />
      </g>
    );
  }

  return <g />;
}

function MechanicalSymbol({
  equipment,
  center,
}: {
  readonly equipment: MockEquipment;
  readonly center: { readonly x: number; readonly y: number };
}): React.JSX.Element {
  if (equipment.id === 'MECH-DIST') {
    return (
      <g className="schematic-symbol schematic-symbol--distribution" aria-hidden="true">
        <rect x={center.x - 34} y={center.y - 25} width="68" height="50" rx="2" />
        <path d={`M ${center.x + 2} ${center.y - 18} l -15 21 h 12 l -2 17 l 16 -23 h -12 z`} />
      </g>
    );
  }

  if (equipment.id === 'CHWP-1') {
    return (
      <g className="schematic-symbol schematic-symbol--pump" aria-hidden="true">
        <circle cx={center.x} cy={center.y} r="32" />
        <path d={`M ${center.x - 13} ${center.y + 14} l 28 -14 l -28 -14 z`} />
      </g>
    );
  }

  if (equipment.id === 'CHILLER-1') {
    return (
      <g className="schematic-symbol schematic-symbol--chiller" aria-hidden="true">
        <rect x={center.x - 42} y={center.y - 29} width="84" height="58" rx="2" />
        <path
          d={`M ${center.x - 27} ${center.y - 13} q 9 8 0 16 t 0 16 M ${center.x - 3} ${center.y - 13} q 9 8 0 16 t 0 16 M ${center.x + 21} ${center.y - 13} q 9 8 0 16 t 0 16`}
        />
      </g>
    );
  }

  if (equipment.id === 'CHW-SUPPLY' || equipment.id === 'CHW-RETURN') {
    return (
      <g className="schematic-symbol schematic-symbol--header" aria-hidden="true">
        <rect x={center.x - 42} y={center.y - 15} width="84" height="30" rx="15" />
        <line x1={center.x - 27} y1={center.y} x2={center.x + 27} y2={center.y} />
      </g>
    );
  }

  if (equipment.id === 'CHW-VALVE-1') {
    return (
      <g className="schematic-symbol schematic-symbol--valve" aria-hidden="true">
        <path d={`M ${center.x - 37} ${center.y} h 16 l 20 -21 v 42 z`} />
        <path d={`M ${center.x + 37} ${center.y} h -16 l -20 -21 v 42 z`} />
        <line x1={center.x} y1={center.y - 21} x2={center.x} y2={center.y - 42} />
      </g>
    );
  }

  if (equipment.id === 'CRAH-1') {
    return (
      <g className="schematic-symbol schematic-symbol--crah" aria-hidden="true">
        <rect x={center.x - 40} y={center.y - 32} width="80" height="64" rx="2" />
        <circle cx={center.x - 13} cy={center.y} r="15" />
        <path
          d={`M ${center.x - 13} ${center.y} l 13 -5 M ${center.x - 13} ${center.y} l -4 13 M ${center.x - 13} ${center.y} l -8 -10`}
        />
        <line x1={center.x + 15} y1={center.y - 20} x2={center.x + 15} y2={center.y + 20} />
      </g>
    );
  }

  return <g />;
}

function StandardNode({
  equipment,
  placement,
  selected,
  studio,
  onSelectEquipment,
}: {
  readonly equipment: MockEquipment;
  readonly placement: NodePlacement;
  readonly selected: boolean;
  readonly studio: MockStudio;
  readonly onSelectEquipment: (equipmentId: string) => void;
}): React.JSX.Element {
  const width = placement.width ?? nodeWidth;
  const height = placement.height ?? nodeHeight;
  const center = getNodeCenter(placement);
  const [firstLine, secondLine] = getEquipmentNameLines(equipment);
  const [primaryState, secondaryState] = getEquipmentStateLines(equipment);
  const secondaryValue = getEquipmentMeasurement(equipment);
  const label = `Select ${equipment.name}. ${getEquipmentTag(equipment)}. ${equipment.status}. ${getEquipmentMeasurement(equipment)}.`;

  return (
    <g
      className={`schematic-node schematic-node--${equipment.tone}${selected ? ' is-selected' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      data-equipment-node
      data-primary-target
      data-testid={`equipment-symbol-${equipment.id}`}
      onClick={() => onSelectEquipment(equipment.id)}
      onKeyDown={(event) => handleNodeKeyDown(event, equipment.id, onSelectEquipment)}
    >
      <title>{equipment.name}</title>
      <rect
        className="schematic-node__hit-area"
        x={placement.x}
        y={placement.y}
        width={width}
        height={height}
      />
      {studio.id === 'electrical' ? (
        <ElectricalSymbol equipment={equipment} center={center} />
      ) : (
        <MechanicalSymbol equipment={equipment} center={center} />
      )}
      <rect
        className="schematic-node__label-plate"
        data-node-label-boundary
        x={placement.x}
        y={placement.y}
        width={width}
        height={labelHeight}
        rx="2"
      />
      <text className="schematic-node__tag" x={placement.x + 10} y={placement.y + 15}>
        {getEquipmentTag(equipment)}
      </text>
      <text className="schematic-node__name" x={placement.x + 10} y={placement.y + 32}>
        <tspan x={placement.x + 10}>{firstLine}</tspan>
        {secondLine === undefined ? undefined : (
          <tspan x={placement.x + 10} dy="13">
            {secondLine}
          </tspan>
        )}
      </text>
      <text
        className="schematic-node__state"
        data-equipment-card-primary-state
        x={placement.x + 10}
        y={placement.y + 64}
      >
        <tspan x={placement.x + 10}>{primaryState}</tspan>
        {secondaryState === undefined ? undefined : (
          <tspan x={placement.x + 10} dy="12">
            {secondaryState}
          </tspan>
        )}
      </text>
      <text
        className="schematic-node__measurement"
        data-equipment-card-secondary-state
        x={placement.x + width - 10}
        y={placement.y + 89}
        textAnchor="end"
      >
        {secondaryValue}
      </text>
    </g>
  );
}

interface ConnectionPathProps {
  readonly connection: DiagramConnection | undefined;
  readonly d: string;
  readonly markerId: string;
  readonly simulationStatus: 'running' | 'paused';
  readonly motionMode: MotionMode;
  readonly isBusbar?: boolean;
}

function getConnectionMotionState(
  connection: DiagramConnection | undefined,
  simulationStatus: 'running' | 'paused',
  motionMode: MotionMode,
): 'active' | 'static' | 'inactive' | 'bad-data' {
  if (connection?.display.state === 'bad-data') return 'bad-data';
  const isActive =
    connection?.display.state === 'energized' || connection?.display.state === 'flowing';
  if (!isActive) return 'inactive';
  return simulationStatus === 'running' && motionMode !== 'off' ? 'active' : 'static';
}

/** A base connection and its optional motion overlay intentionally share one SVG path string. */
function ConnectionPath({
  connection,
  d,
  markerId,
  simulationStatus,
  motionMode,
  isBusbar = false,
}: ConnectionPathProps): React.JSX.Element {
  const medium = connection?.display.medium ?? 'electrical';
  const state = getConnectionMotionState(connection, simulationStatus, motionMode);
  const active = state === 'active' || state === 'static';
  const direction = connection?.display.direction ?? 'forward';

  return (
    <g
      className={`connection connection--${medium}${isBusbar ? ' connection--busbar' : ''}`}
      data-connection-id={connection?.id}
      data-medium={medium}
      data-motion-state={state}
      data-direction={direction}
      data-motion-mode={motionMode}
    >
      <path
        className="connection__base"
        d={d}
        markerEnd={active ? `url(#${markerId})` : undefined}
      />
      {active ? <path className="connection__motion" d={d} pointerEvents="none" /> : null}
    </g>
  );
}

function connectionById(studio: MockStudio): ReadonlyMap<string, DiagramConnection> {
  return new Map(studio.connections.map((connection) => [connection.id, connection]));
}

function ElectricalConductors({
  studio,
  markerId,
  simulationStatus,
  motionMode,
}: {
  readonly studio: MockStudio;
  readonly markerId: string;
  readonly simulationStatus: 'running' | 'paused';
  readonly motionMode: MotionMode;
}): React.JSX.Element {
  const connections = connectionById(studio);
  const busActive = [...connections.values()].some(
    (connection) =>
      connection.display.medium === 'electrical' && connection.display.state === 'energized',
  );

  return (
    <g className="electrical-conductors" aria-hidden="true">
      <ConnectionPath
        connection={connections.get('utility-main')}
        d="M 162 346 H 282"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('main-transformer')}
        d="M 366 346 H 482"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('transformer-bus')}
        d="M 566 346 H 704"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('bus-ups')}
        d="M 704 346 H 882"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('ups-critical-load')}
        d="M 966 346 H 1102"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('bus-mechanical-distribution')}
        d="M 704 224 H 1144 V 178"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('generator-generator-breaker')}
        d="M 222 556 H 392"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('generator-breaker-bus')}
        d="M 476 556 H 704"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={
          busActive
            ? {
                id: 'critical-bus',
                from: 'CRITICAL-BUS-A',
                to: 'CRITICAL-BUS-A',
                display: { medium: 'electrical', state: 'energized', direction: 'forward' },
              }
            : undefined
        }
        d="M 704 205 V 580"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
        isBusbar
      />
      <circle className="junction" cx="704" cy="346" r="6" />
      <circle className="junction" cx="704" cy="556" r="6" />
    </g>
  );
}

function MechanicalPipes({
  studio,
  markerId,
  simulationStatus,
  motionMode,
}: {
  readonly studio: MockStudio;
  readonly markerId: string;
  readonly simulationStatus: 'running' | 'paused';
  readonly motionMode: MotionMode;
}): React.JSX.Element {
  const connections = connectionById(studio);
  return (
    <g className="mechanical-pipes" aria-hidden="true">
      <path className="control-signal" d="M 198 401 H 282" />
      <ConnectionPath
        connection={connections.get('pump-chiller')}
        d="M 356 401 H 522"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('chiller-supply')}
        d="M 606 401 H 762 V 301"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('supply-valve')}
        d="M 846 301 H 992"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('valve-crah')}
        d="M 1076 301 H 1188 V 419 H 1144"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('crah-return')}
        d="M 1144 503 H 980 V 616 H 846"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <ConnectionPath
        connection={connections.get('return-pump')}
        d="M 762 616 H 314 V 433"
        markerId={markerId}
        simulationStatus={simulationStatus}
        motionMode={motionMode}
      />
      <g className="pipe-header-label" data-pipe-header="supply">
        <line className="pipe-label-rule" x1="726" x2="882" y1="171" y2="171" />
        <text className="pipe-label" x="804" y="164" textAnchor="middle">
          CHILLED-WATER SUPPLY
        </text>
      </g>
      <g className="pipe-header-label" data-pipe-header="return">
        <line className="pipe-label-rule" x1="726" x2="882" y1="649" y2="649" />
        <text className="pipe-label" x="804" y="660" textAnchor="middle">
          CHILLED-WATER RETURN
        </text>
      </g>
      <text className="control-signal-label" x="205" y="390">
        POWER
      </text>
    </g>
  );
}

export function StudioDiagram({
  studio,
  selectedEquipmentId,
  onSelectEquipment,
  simulationStatus,
  motionMode,
  interactionMode,
  inspectorCollapsed,
}: StudioDiagramProps): React.JSX.Element {
  const [zoom, setZoom] = useState(1);
  const viewportRef = useRef<HTMLDivElement>(null);
  const previousInspectorCollapsed = useRef(inspectorCollapsed);
  const viewIntent = useRef<'fit' | 'manual'>('fit');
  const viewBounds =
    studio.id === 'electrical'
      ? electricalViewBounds
      : studio.id === 'mechanical'
        ? mechanicalViewBounds
        : fullDiagramBounds;
  const fitZoom =
    studio.id === 'electrical'
      ? electricalFitZoom
      : studio.id === 'mechanical'
        ? 0.94
        : defaultFitZoom;
  const viewWidth = viewBounds.width / zoom;
  const viewHeight = viewBounds.height / zoom;
  const viewX = viewBounds.x + (viewBounds.width - viewWidth) / 2;
  const viewY = viewBounds.y + (viewBounds.height - viewHeight) / 2;
  const markerId = `${studio.id}-flow-arrow`;

  useEffect(() => {
    if (previousInspectorCollapsed.current === inspectorCollapsed) {
      return;
    }
    previousInspectorCollapsed.current = inspectorCollapsed;

    if (viewIntent.current === 'manual') {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setZoom(fitZoom);
      viewportRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [fitZoom, inspectorCollapsed]);

  const resetPan = (): void => {
    viewportRef.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  };

  const handleFitView = (): void => {
    viewIntent.current = 'fit';
    setZoom(fitZoom);
    resetPan();
  };

  const handleResetView = (): void => {
    viewIntent.current = 'fit';
    setZoom(1);
    resetPan();
  };

  const handleZoomIn = (): void => {
    viewIntent.current = 'manual';
    setZoom((currentZoom) => Math.min(maxZoom, currentZoom + zoomIncrement));
  };

  const handleZoomOut = (): void => {
    setZoom((currentZoom) => {
      const nextZoom = Math.max(fitZoom, currentZoom - zoomIncrement);
      viewIntent.current = nextZoom === fitZoom ? 'fit' : 'manual';
      return nextZoom;
    });
  };

  return (
    <section
      className={`diagram-panel diagram-panel--${studio.id}`}
      aria-labelledby="diagram-heading"
    >
      <div className="diagram-panel__toolbar" data-interaction-mode={interactionMode}>
        <div className="diagram-panel__title-group">
          <p className="technical-label">
            {studio.id === 'electrical' ? 'ONE-LINE · LIVE KERNEL' : 'P&ID · LIVE KERNEL'}
          </p>
          <h2 id="diagram-heading">{studio.name} schematic</h2>
        </div>
        <div className="diagram-controls" aria-label={`${studio.name} diagram controls`}>
          <button type="button" data-primary-target onClick={handleFitView}>
            Fit View
          </button>
          <button
            type="button"
            data-primary-target
            aria-label="Zoom in schematic"
            onClick={handleZoomIn}
          >
            Zoom In
          </button>
          <button
            type="button"
            data-primary-target
            aria-label="Zoom out schematic"
            onClick={handleZoomOut}
          >
            Zoom Out
          </button>
          <button type="button" data-primary-target onClick={handleResetView}>
            Reset View
          </button>
        </div>
      </div>

      <div className="diagram-panel__meta-row">
        <ul className="diagram-legend" aria-label="Diagram state legend">
          {diagramLegend.map(([tone, label]) => (
            <li key={tone} className={`diagram-legend__item diagram-legend__item--${tone}`}>
              <span aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
        <span
          className="diagram-motion-help"
          role="img"
          aria-label={motionGuidance}
          title={motionGuidance}
          data-testid={`${studio.id}-motion-guidance`}
        >
          <span aria-hidden="true">i</span>
          <span className="visually-hidden">{motionGuidance}</span>
        </span>
      </div>

      <div
        ref={viewportRef}
        className="diagram-viewport"
        tabIndex={0}
        aria-label={`${studio.name} schematic pan viewport`}
        data-interaction-mode={interactionMode}
      >
        <svg
          className="studio-diagram"
          viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
          role="group"
          aria-label={`${studio.name} fixed engineering schematic`}
          data-testid={`${studio.id}-diagram`}
          data-zoom={zoom.toFixed(2)}
          data-motion-mode={motionMode}
          data-simulation-status={simulationStatus}
        >
          <defs>
            <marker
              id={markerId}
              markerWidth="12"
              markerHeight="12"
              refX="10"
              refY="6"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path className="connection__direction-marker" d="M 0 0 L 12 6 L 0 12 z" />
            </marker>
            <pattern
              id="unavailable-hatch"
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect className="unavailable-hatch__background" width="8" height="8" />
              <line className="unavailable-hatch__line" x1="0" y1="0" x2="0" y2="8" />
            </pattern>
          </defs>
          <rect
            className="schematic-canvas"
            x="0"
            y="0"
            width={diagramWidth}
            height={diagramHeight}
          />
          {studio.id === 'electrical' ? (
            <ElectricalConductors
              studio={studio}
              markerId={markerId}
              simulationStatus={simulationStatus}
              motionMode={motionMode}
            />
          ) : (
            <MechanicalPipes
              studio={studio}
              markerId={markerId}
              simulationStatus={simulationStatus}
              motionMode={motionMode}
            />
          )}
          {studio.equipment.map((equipment) => (
            <StandardNode
              key={equipment.id}
              equipment={equipment}
              placement={getPlacement(studio, equipment)}
              selected={equipment.id === selectedEquipmentId}
              studio={studio}
              onSelectEquipment={onSelectEquipment}
            />
          ))}
        </svg>
      </div>
    </section>
  );
}
