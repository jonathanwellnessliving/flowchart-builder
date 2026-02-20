import React, { useMemo } from 'react';
import type { FlowchartItem } from './types';
import type { LayoutNode, Connector } from './types';
import { buildDiagramTree } from './buildDiagramTree';
import { layoutDiagram } from './layoutEngine';

interface FlowchartPreviewProps {
  items: FlowchartItem[];
  trigger: string;
  end: string;
}

export default function FlowchartPreview({ items, trigger, end }: FlowchartPreviewProps) {
  const layout = useMemo(() => {
    const tree = buildDiagramTree(items, trigger, end);
    return layoutDiagram(tree);
  }, [items, trigger, end]);

  return (
    <div className="overflow-x-auto bg-white border border-gray-200 rounded-2xl shadow-sm">
      <svg
        width={Math.max(layout.width, 400)}
        height={Math.max(layout.height, 200)}
        viewBox={`0 0 ${Math.max(layout.width, 400)} ${Math.max(layout.height, 200)}`}
        className="block"
      >
        <defs>
          <marker
            id="arrowhead"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#6366f1" />
          </marker>
          <marker
            id="arrowhead-green"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#22c55e" />
          </marker>
          <marker
            id="arrowhead-red"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#ef4444" />
          </marker>
        </defs>

        {/* Connectors (render behind nodes) */}
        {layout.connectors.map((conn, i) => (
          <ConnectorPath key={`c-${i}`} connector={conn} />
        ))}

        {/* Nodes */}
        {layout.nodes.map(node => (
          <NodeShape key={node.id} node={node} />
        ))}
      </svg>
    </div>
  );
}

function ConnectorPath({ connector }: { key?: React.Key; connector: Connector }) {
  const { points, label, color } = connector;
  if (points.length < 2) return null;

  const d = points.reduce((acc, p, i) => {
    return acc + (i === 0 ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`);
  }, '');

  const markerId = color === '#22c55e' ? 'arrowhead-green'
    : color === '#ef4444' ? 'arrowhead-red'
    : 'arrowhead';

  // Place label near the start of the path
  const labelPos = points.length >= 2 ? {
    x: (points[0].x + points[1].x) / 2,
    y: (points[0].y + points[1].y) / 2,
  } : null;

  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2}
        markerEnd={`url(#${markerId})`}
      />
      {label && labelPos && (
        <>
          <rect
            x={labelPos.x - 16}
            y={labelPos.y - 9}
            width={32}
            height={18}
            rx={4}
            fill="white"
            stroke={color}
            strokeWidth={1}
          />
          <text
            x={labelPos.x}
            y={labelPos.y + 4}
            textAnchor="middle"
            fontSize={10}
            fontWeight={700}
            fill={color}
          >
            {label}
          </text>
        </>
      )}
    </g>
  );
}

function NodeShape({ node }: { key?: React.Key; node: LayoutNode }) {
  const { x, y, width, height, type, label, sublabel } = node;
  const cx = x + width / 2;
  const cy = y + height / 2;

  // Truncate label to fit
  const maxChars = Math.floor(width / 7);
  const displayLabel = label.length > maxChars ? label.slice(0, maxChars - 1) + '\u2026' : label;

  switch (type) {
    case 'start':
      return (
        <g>
          <rect
            x={x} y={y} width={width} height={height}
            rx={height / 2} ry={height / 2}
            fill="#eef2ff" stroke="#6366f1" strokeWidth={2}
          />
          <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle"
            fontSize={13} fontWeight={600} fill="#4338ca">
            {displayLabel}
          </text>
        </g>
      );

    case 'end':
      return (
        <g>
          <rect
            x={x} y={y} width={width} height={height}
            rx={height / 2} ry={height / 2}
            fill="#fef2f2" stroke="#ef4444" strokeWidth={2}
          />
          <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle"
            fontSize={13} fontWeight={600} fill="#dc2626">
            {displayLabel}
          </text>
        </g>
      );

    case 'condition': {
      const hw = width / 2;
      const hh = height / 2;
      const points = `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;
      return (
        <g>
          <polygon
            points={points}
            fill="#fffbeb" stroke="#f59e0b" strokeWidth={2}
          />
          <text x={cx} y={sublabel ? cy - 4 : cy + 1} textAnchor="middle" dominantBaseline="middle"
            fontSize={11} fontWeight={600} fill="#92400e">
            {displayLabel}
          </text>
          {sublabel && (
            <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle"
              fontSize={9} fill="#b45309">
              {sublabel.length > 12 ? sublabel.slice(0, 11) + '\u2026' : sublabel}
            </text>
          )}
        </g>
      );
    }

    default: // step
      return (
        <g>
          <rect
            x={x} y={y} width={width} height={height}
            rx={12} ry={12}
            fill="#f8fafc" stroke="#cbd5e1" strokeWidth={2}
          />
          <text x={cx} y={sublabel ? cy - 6 : cy + 1} textAnchor="middle" dominantBaseline="middle"
            fontSize={12} fontWeight={500} fill="#334155">
            {displayLabel}
          </text>
          {sublabel && (
            <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle"
              fontSize={10} fill="#94a3b8">
              {sublabel.length > 20 ? sublabel.slice(0, 19) + '\u2026' : sublabel}
            </text>
          )}
        </g>
      );
  }
}
