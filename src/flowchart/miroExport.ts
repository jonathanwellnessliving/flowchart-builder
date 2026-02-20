import type { LayoutNode } from './types';
import type { LayoutResult } from './layoutEngine';

// Miro shape colors matching the existing SVG theme
const COLORS: Record<LayoutNode['type'], { fill: string; border: string }> = {
  start:     { fill: '#eef2ff', border: '#6366f1' }, // indigo
  end:       { fill: '#fef2f2', border: '#ef4444' }, // red
  step:      { fill: '#f8fafc', border: '#cbd5e1' }, // slate
  condition: { fill: '#fffbeb', border: '#f59e0b' }, // amber
};

const MIRO_SHAPE: Record<LayoutNode['type'], string> = {
  start:     'round_rectangle',
  end:       'round_rectangle',
  step:      'rectangle',
  condition: 'rhombus',
};

export function buildShapePayloads(layout: LayoutResult) {
  return layout.nodes.map(node => {
    const colors = COLORS[node.type];
    const shape = MIRO_SHAPE[node.type];

    // Miro positions are center-based
    const centerX = node.x + node.width / 2;
    const centerY = node.y + node.height / 2;

    let content = `<p><strong>${escapeHtml(node.label)}</strong></p>`;
    if (node.sublabel) {
      content += `<p>${escapeHtml(node.sublabel)}</p>`;
    }

    return {
      localId: node.id,
      payload: {
        data: { shape, content },
        style: {
          fillColor: colors.fill,
          borderColor: colors.border,
          borderWidth: "2.0",
          fontFamily: "arial",
          fontSize: "14",
        },
        position: { x: centerX, y: centerY },
        geometry: { width: node.width, height: node.height },
      },
    };
  });
}

export function buildConnectorPayloads(
  layout: LayoutResult,
  idMap: Map<string, string>,
) {
  return layout.connectors
    .filter(conn => idMap.has(conn.fromId) && idMap.has(conn.toId))
    .map(conn => {
      const payload: Record<string, unknown> = {
        startItem: { id: idMap.get(conn.fromId)! },
        endItem: { id: idMap.get(conn.toId)! },
        shape: "elbowed",
        style: {
          strokeColor: conn.color,
          strokeWidth: "2.0",
          endStrokeCap: "stealth",
        },
      };

      if (conn.label) {
        payload.captions = [{ content: conn.label, position: "50%" }];
      }

      return payload;
    });
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
