import type { DiagramNode, LayoutNode, Connector } from './types';

const NODE_WIDTH = 180;
const NODE_HEIGHT = 60;
const PILL_HEIGHT = 44;
const DIAMOND_SIZE = 80;
const COL_GAP = 60;
const ROW_GAP = 40;

const CELL_W = NODE_WIDTH + COL_GAP;
const CELL_H = NODE_HEIGHT + ROW_GAP;

interface GridCell {
  col: number;
  row: number;
}

export interface LayoutResult {
  nodes: LayoutNode[];
  connectors: Connector[];
  width: number;
  height: number;
}

/**
 * Walk the diagram tree and assign grid positions.
 *
 * Layout rules:
 * - Main flow goes vertically down column 0
 * - Condition branches extend horizontally to the right
 * - Nested branches shift up one row then continue right (staircase pattern)
 */
export function layoutDiagram(root: DiagramNode): LayoutResult {
  const placed = new Map<string, GridCell>();
  const nodeMap = new Map<string, DiagramNode>();
  const edges: { from: string; to: string; label?: string }[] = [];

  // Collect all unique nodes and prevent infinite loops
  function collectNode(node: DiagramNode) {
    if (nodeMap.has(node.id)) return;
    nodeMap.set(node.id, node);
    for (const child of node.children) {
      collectNode(child);
    }
  }
  collectNode(root);

  // Place main flow down column 0
  let mainRow = 0;
  placeMainFlow(root, 0, mainRow, placed, edges);

  // Compute grid bounds
  let maxCol = 0;
  let maxRow = 0;
  for (const cell of placed.values()) {
    maxCol = Math.max(maxCol, cell.col);
    maxRow = Math.max(maxRow, cell.row);
  }

  // Convert grid cells to pixel positions
  const padding = 40;
  const nodes: LayoutNode[] = [];

  for (const [id, cell] of placed) {
    const dNode = nodeMap.get(id);
    if (!dNode) continue;

    const w = dNode.type === 'condition' ? DIAMOND_SIZE : NODE_WIDTH;
    const h = dNode.type === 'condition' ? DIAMOND_SIZE
      : (dNode.type === 'start' || dNode.type === 'end') ? PILL_HEIGHT
      : NODE_HEIGHT;

    nodes.push({
      id,
      type: dNode.type,
      label: dNode.label,
      sublabel: dNode.sublabel,
      x: padding + cell.col * CELL_W + (NODE_WIDTH - w) / 2,
      y: padding + cell.row * CELL_H + (NODE_HEIGHT - h) / 2,
      width: w,
      height: h,
    });
  }

  // Build connectors
  const connectors: Connector[] = [];
  const nodeById = new Map(nodes.map(n => [n.id, n]));

  for (const edge of edges) {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    if (!from || !to) continue;

    const fromCx = from.x + from.width / 2;
    const fromCy = from.y + from.height / 2;
    const toCx = to.x + to.width / 2;
    const toCy = to.y + to.height / 2;

    let color = '#6366f1'; // indigo-500
    if (edge.label === 'YES') color = '#22c55e'; // green-500
    if (edge.label === 'NO') color = '#ef4444'; // red-500

    const points = buildOrthogonalPath(from, to, fromCx, fromCy, toCx, toCy);

    connectors.push({
      fromId: edge.from,
      toId: edge.to,
      points,
      label: edge.label,
      color,
    });
  }

  const totalWidth = padding * 2 + (maxCol + 1) * CELL_W;
  const totalHeight = padding * 2 + (maxRow + 1) * CELL_H;

  return { nodes, connectors, width: totalWidth, height: totalHeight };
}

function placeMainFlow(
  node: DiagramNode,
  col: number,
  row: number,
  placed: Map<string, GridCell>,
  edges: { from: string; to: string; label?: string }[],
): number {
  if (placed.has(node.id)) return row;
  placed.set(node.id, { col, row });

  if (node.type === 'condition') {
    let branchCol = col + 1;

    for (const child of node.children) {
      if (child.continueDown) {
        // This branch continues vertically down in the main column
        const label = child.branchLabel === 'yes' ? 'YES' : child.branchLabel === 'no' ? 'NO' : undefined;
        edges.push({ from: node.id, to: child.id, label });
        placeMainFlow(child, col, row + 1, placed, edges);
      } else if (child.branchLabel) {
        // This branch extends horizontally to the right
        const label = child.branchLabel === 'yes' ? 'YES' : 'NO';
        edges.push({ from: node.id, to: child.id, label });

        // Nested branches shift up one row
        const branchRow = branchCol > col + 1 ? row - 1 : row;
        placeBranch(child, branchCol, Math.max(0, branchRow), placed, edges);
        branchCol++;
      } else {
        // Main-flow continuation (e.g., End node or next step)
        edges.push({ from: node.id, to: child.id });
        placeMainFlow(child, col, row + 1, placed, edges);
      }
    }

    // If no child continues the main flow, the next node will be placed
    // by the branch leaf connections
    return row;
  }

  // Regular step/start/end: follow the first child down
  if (node.children.length > 0) {
    const next = node.children[0];
    edges.push({ from: node.id, to: next.id });
    placeMainFlow(next, col, row + 1, placed, edges);
  }

  return row;
}

function placeBranch(
  node: DiagramNode,
  col: number,
  row: number,
  placed: Map<string, GridCell>,
  edges: { from: string; to: string; label?: string }[],
) {
  if (placed.has(node.id)) return;
  placed.set(node.id, { col, row });

  if (node.type === 'condition') {
    let branchCol = col + 1;
    for (const child of node.children) {
      if (child.branchLabel) {
        const label = child.branchLabel === 'yes' ? 'YES' : 'NO';
        edges.push({ from: node.id, to: child.id, label });
        // Nested branches shift up one row
        const branchRow = branchCol > col + 1 ? row - 1 : row;
        placeBranch(child, branchCol, Math.max(0, branchRow), placed, edges);
        branchCol++;
      } else if (!placed.has(child.id)) {
        edges.push({ from: node.id, to: child.id });
      }
    }
    return;
  }

  // Follow chain in branch
  for (const child of node.children) {
    if (!placed.has(child.id)) {
      edges.push({ from: node.id, to: child.id });
      // If child reconnects to main flow, don't re-place it
      if (child.children.length > 0 || child.type === 'end') {
        placeBranch(child, col, row + 1, placed, edges);
      }
    } else {
      // Reconnection to already-placed node (e.g. merge back to main flow)
      edges.push({ from: node.id, to: child.id });
    }
  }
}

function buildOrthogonalPath(
  from: LayoutNode,
  to: LayoutNode,
  _fromCx: number,
  _fromCy: number,
  _toCx: number,
  _toCy: number,
): { x: number; y: number }[] {
  const fromCx = from.x + from.width / 2;
  const fromCy = from.y + from.height / 2;
  const toCx = to.x + to.width / 2;
  const toCy = to.y + to.height / 2;

  // Same column — straight vertical line
  if (Math.abs(fromCx - toCx) < 5) {
    return [
      { x: fromCx, y: from.y + from.height },
      { x: toCx, y: to.y },
    ];
  }

  // Same row — straight horizontal line
  if (Math.abs(fromCy - toCy) < 5) {
    const startX = fromCx < toCx ? from.x + from.width : from.x;
    const endX = fromCx < toCx ? to.x : to.x + to.width;
    return [
      { x: startX, y: fromCy },
      { x: endX, y: toCy },
    ];
  }

  // Different row and column — L-shaped or Z-shaped path
  if (toCx > fromCx) {
    // Going right: exit from right side, then go down/up to target
    const exitX = from.x + from.width;
    const enterY = to.y + to.height / 2;
    const enterX = to.x;
    return [
      { x: exitX, y: fromCy },
      { x: (exitX + enterX) / 2, y: fromCy },
      { x: (exitX + enterX) / 2, y: enterY },
      { x: enterX, y: enterY },
    ];
  }

  // Going left or reconnecting: exit bottom, go down, then left to target
  const midY = (from.y + from.height + to.y) / 2;
  return [
    { x: fromCx, y: from.y + from.height },
    { x: fromCx, y: midY },
    { x: toCx, y: midY },
    { x: toCx, y: to.y },
  ];
}
