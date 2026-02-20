import type { FlowchartItem, DiagramNode } from './types';

/**
 * Converts the flat FlowchartItem[] form data into a logical DiagramNode tree
 * suitable for layout. Handles the parentConditionId/branchType/branchLabel
 * encoding used by the form's StepList component.
 */
export function buildDiagramTree(
  items: FlowchartItem[],
  trigger: string,
  end: string,
): DiagramNode {
  const startNode: DiagramNode = {
    id: '__start__',
    type: 'start',
    label: trigger || 'Start',
    children: [],
  };

  const endNode: DiagramNode = {
    id: '__end__',
    type: 'end',
    label: end || 'End',
    children: [],
  };

  // Build the main chain from items, attaching branch children to conditions
  const mainChain = buildChain(items);
  startNode.children = mainChain.length > 0 ? [mainChain[0]] : [endNode];

  // Link sequential nodes: each node's children should include the next node
  linkSequential(mainChain, endNode);

  return startNode;
}

function buildChain(items: FlowchartItem[]): DiagramNode[] {
  // Separate main-flow items from branch siblings
  const mainItems = items.filter(item => !item.parentConditionId);
  // Index sibling items by their parentConditionId
  const siblingMap = new Map<string, FlowchartItem>();
  for (const item of items) {
    if (item.parentConditionId) {
      siblingMap.set(item.parentConditionId, item);
    }
  }

  const nodes: DiagramNode[] = [];

  for (const item of mainItems) {
    if (item.type === 'condition') {
      const condNode: DiagramNode = {
        id: item.id,
        type: 'condition',
        label: item.action || 'Condition?',
        sublabel: item.actor || undefined,
        children: [],
      };

      // Indented branch (nested inside condition.branches[0])
      if (item.branches.length > 0 && item.branches[0].length > 0) {
        const indentedChain = buildChain(item.branches[0]);
        if (indentedChain.length > 0) {
          indentedChain[0].branchLabel = item.branchType;
          condNode.children.push(indentedChain[0]);
          // Link the indented chain internally
          linkSequentialOnly(indentedChain);
        }
      }

      // Sibling branch (flat item after the condition — continues down in main column)
      const sibling = siblingMap.get(item.id);
      if (sibling) {
        const sibNode: DiagramNode = {
          id: sibling.id,
          type: 'step',
          label: sibling.action || 'Step',
          sublabel: sibling.actor || undefined,
          children: [],
          branchLabel: sibling.branchLabel,
          continueDown: true,
        };
        condNode.children.push(sibNode);
      }

      nodes.push(condNode);
    } else {
      nodes.push({
        id: item.id,
        type: 'step',
        label: item.action || 'Step',
        sublabel: item.actor || undefined,
        children: [],
        branchLabel: item.branchLabel,
      });
    }
  }

  return nodes;
}

/** Link nodes sequentially AND set children for branching */
function linkSequential(nodes: DiagramNode[], endNode: DiagramNode) {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const next = i < nodes.length - 1 ? nodes[i + 1] : endNode;

    if (node.type === 'condition') {
      // For conditions: branch children are already set.
      // Leaf nodes of each branch should connect to `next`.
      for (const child of node.children) {
        const leaves = getLeaves(child);
        for (const leaf of leaves) {
          leaf.children.push(next);
        }
      }
      // If the condition has no branches at all, connect directly to next
      if (node.children.length === 0) {
        node.children.push(next);
      }
    } else {
      node.children.push(next);
    }
  }
}

/** Link nodes sequentially without an end node — just chain them */
function linkSequentialOnly(nodes: DiagramNode[]) {
  for (let i = 0; i < nodes.length - 1; i++) {
    const node = nodes[i];
    const next = nodes[i + 1];
    if (node.type === 'condition') {
      for (const child of node.children) {
        const leaves = getLeaves(child);
        for (const leaf of leaves) {
          leaf.children.push(next);
        }
      }
      if (node.children.length === 0) {
        node.children.push(next);
      }
    } else {
      node.children.push(next);
    }
  }
}

function getLeaves(node: DiagramNode): DiagramNode[] {
  if (node.children.length === 0) return [node];
  const leaves: DiagramNode[] = [];
  for (const child of node.children) {
    leaves.push(...getLeaves(child));
  }
  return leaves;
}
