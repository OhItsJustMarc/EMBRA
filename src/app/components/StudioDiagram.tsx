import { useRef, useState, type KeyboardEvent } from 'react';

import {
  getEquipmentMeasurement,
  getEquipmentNameLines,
  getEquipmentTag,
} from '@/app/hmiPresentation';
import type { MockEquipment, MockStudio } from '@/app/mockStudio';

interface StudioDiagramProps {
  readonly studio: MockStudio;
  readonly selectedEquipmentId: string;
  readonly onSelectEquipment: (equipmentId: string) => void;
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
const labelHeight = 76;
const minZoom = 0.86;
const maxZoom = 1.5;
const zoomIncrement = 0.16;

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
  'MECH-DIST': { x: 30, y: 235 },
};

const diagramLegend = [
  ['normal', 'Normal / static'],
  ['energized', 'Energized'],
  ['de-energized', 'De-energized'],
  ['warning', 'Warning'],
  ['alarm', 'Alarm / trip'],
  ['unavailable', 'Unavailable'],
] as const;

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
  const label = `Select ${equipment.name}. ${getEquipmentTag(equipment)}. ${equipment.status}. ${getEquipmentMeasurement(equipment)}.`;

  return (
    <g
      className={`schematic-node schematic-node--${equipment.tone}${selected ? ' is-selected' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      data-equipment-node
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
      <text className="schematic-node__state" x={placement.x + 10} y={placement.y + 63}>
        {equipment.status.toUpperCase()}
      </text>
      <text
        className="schematic-node__measurement"
        x={placement.x + width - 10}
        y={placement.y + 63}
        textAnchor="end"
      >
        {getEquipmentMeasurement(equipment)}
      </text>
    </g>
  );
}

function ElectricalConductors(): React.JSX.Element {
  return (
    <g className="electrical-conductors" aria-hidden="true">
      <path d="M 162 346 H 282" />
      <path d="M 366 346 H 482" />
      <path d="M 566 346 H 704" />
      <path d="M 704 346 H 882" />
      <path d="M 966 346 H 1102" />
      <path d="M 704 224 H 1144 V 178" />
      <path d="M 222 556 H 392" />
      <path d="M 476 556 H 704 V 556" />
      <line className="electrical-conductors__bus" x1="704" y1="205" x2="704" y2="580" />
      <circle className="junction" cx="704" cy="346" r="6" />
      <circle className="junction" cx="704" cy="556" r="6" />
    </g>
  );
}

function MechanicalPipes({ markerId }: { readonly markerId: string }): React.JSX.Element {
  return (
    <g className="mechanical-pipes" aria-hidden="true">
      <path className="control-signal" d="M 156 351 H 190 V 401 H 272" />
      <path d="M 356 401 H 522" markerEnd={`url(#${markerId})`} />
      <path d="M 606 401 H 762 V 301" markerEnd={`url(#${markerId})`} />
      <path d="M 846 301 H 992" markerEnd={`url(#${markerId})`} />
      <path d="M 1076 301 H 1188 V 419 H 1144" markerEnd={`url(#${markerId})`} />
      <path d="M 1144 503 H 980 V 616 H 846" markerEnd={`url(#${markerId})`} />
      <path d="M 762 616 H 314 V 433" markerEnd={`url(#${markerId})`} />
      <text className="pipe-label" x="755" y="164">
        CHILLED-WATER SUPPLY
      </text>
      <text className="pipe-label" x="755" y="660">
        CHILLED-WATER RETURN
      </text>
      <text className="control-signal-label" x="90" y="335">
        POWER
      </text>
    </g>
  );
}

export function StudioDiagram({
  studio,
  selectedEquipmentId,
  onSelectEquipment,
}: StudioDiagramProps): React.JSX.Element {
  const [zoom, setZoom] = useState(1);
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewWidth = diagramWidth / zoom;
  const viewHeight = diagramHeight / zoom;
  const viewX = (diagramWidth - viewWidth) / 2;
  const viewY = (diagramHeight - viewHeight) / 2;
  const markerId = `${studio.id}-flow-arrow`;

  const resetPan = (): void => {
    viewportRef.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  };

  const handleFitView = (): void => {
    setZoom(minZoom);
    resetPan();
  };

  const handleResetView = (): void => {
    setZoom(1);
    resetPan();
  };

  return (
    <section className="diagram-panel" aria-labelledby="diagram-heading">
      <div className="diagram-panel__toolbar">
        <div className="diagram-panel__title-group">
          <p className="technical-label">
            {studio.id === 'electrical' ? 'ONE-LINE' : 'P&ID'} · READ ONLY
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
            onClick={() => setZoom((currentZoom) => Math.min(maxZoom, currentZoom + zoomIncrement))}
          >
            Zoom In
          </button>
          <button
            type="button"
            data-primary-target
            aria-label="Zoom out schematic"
            onClick={() => setZoom((currentZoom) => Math.max(minZoom, currentZoom - zoomIncrement))}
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
        <p>Use touch, trackpad, or scrollbars to pan. Select equipment for details.</p>
      </div>

      <div
        ref={viewportRef}
        className="diagram-viewport"
        tabIndex={0}
        aria-label={`${studio.name} schematic pan viewport`}
      >
        <svg
          className="studio-diagram"
          viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
          role="group"
          aria-label={`${studio.name} fixed engineering schematic`}
          data-testid={`${studio.id}-diagram`}
          data-zoom={zoom.toFixed(2)}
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
              <path d="M 0 0 L 12 6 L 0 12 z" />
            </marker>
          </defs>
          <rect
            className="schematic-canvas"
            x="0"
            y="0"
            width={diagramWidth}
            height={diagramHeight}
          />
          {studio.id === 'electrical' ? (
            <ElectricalConductors />
          ) : (
            <MechanicalPipes markerId={markerId} />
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
