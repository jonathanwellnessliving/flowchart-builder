export interface FlowchartItem {
  id: string;
  type: 'step' | 'condition';
  action: string;
  actor: string;
  branches: FlowchartItem[][];
  branchType?: 'yes' | 'no';
  branchLabel?: 'yes' | 'no';
  parentConditionId?: string;
}

export interface DiagramNode {
  id: string;
  type: 'start' | 'end' | 'step' | 'condition';
  label: string;
  sublabel?: string;
  children: DiagramNode[];
  branchLabel?: 'yes' | 'no';
  /** When true, this branch continues vertically down (main column) rather than horizontally right */
  continueDown?: boolean;
}

export interface LayoutNode {
  id: string;
  type: DiagramNode['type'];
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Connector {
  fromId: string;
  toId: string;
  points: { x: number; y: number }[];
  label?: string;
  color: string;
}
