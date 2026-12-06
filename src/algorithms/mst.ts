export interface WeightedNode {
  id: number
  label: string
  x: number
  y: number
}

export interface WeightedEdge {
  a: number
  b: number
  weight: number
}

export interface MstStep {
  edge: WeightedEdge
  accepted: boolean
  selected: WeightedEdge[]
  components: number
  total: number
}

export const mstGraph: { nodes: WeightedNode[]; edges: WeightedEdge[] } = {
  nodes: [
    { id: 0, label: 'A', x: 0.08, y: 0.2 },
    { id: 1, label: 'B', x: 0.3, y: 0.1 },
    { id: 2, label: 'C', x: 0.22, y: 0.55 },
    { id: 3, label: 'D', x: 0.48, y: 0.32 },
    { id: 4, label: 'E', x: 0.7, y: 0.18 },
    { id: 5, label: 'F', x: 0.6, y: 0.62 },
    { id: 6, label: 'G', x: 0.86, y: 0.48 },
    { id: 7, label: 'H', x: 0.88, y: 0.82 },
  ],
  edges: [
    { a: 0, b: 1, weight: 4 },
    { a: 0, b: 2, weight: 3 },
    { a: 1, b: 2, weight: 1 },
    { a: 1, b: 3, weight: 2 },
    { a: 2, b: 3, weight: 4 },
    { a: 2, b: 5, weight: 6 },
    { a: 3, b: 4, weight: 5 },
    { a: 3, b: 5, weight: 7 },
    { a: 4, b: 5, weight: 2 },
    { a: 4, b: 6, weight: 3 },
    { a: 5, b: 6, weight: 4 },
    { a: 5, b: 7, weight: 6 },
    { a: 6, b: 7, weight: 1 },
  ],
}

export function kruskalSteps(nodeCount: number, edges: WeightedEdge[]): MstStep[] {
  const sorted = [...edges].sort((a, b) => a.weight - b.weight)
  const parent = Array.from({ length: nodeCount }, (_, index) => index)
  const find = (value: number): number => {
    while (parent[value] !== value) {
      parent[value] = parent[parent[value]!]!
      value = parent[value]!
    }
    return value
  }
  const steps: MstStep[] = []
  const selected: WeightedEdge[] = []
  let components = nodeCount
  let total = 0

  for (const edge of sorted) {
    const a = find(edge.a)
    const b = find(edge.b)
    const accepted = a !== b
    if (accepted) {
      parent[b] = a
      components--
      total += edge.weight
      selected.push(edge)
    }
    steps.push({
      edge,
      accepted,
      selected: [...selected],
      components,
      total,
    })
    if (selected.length === nodeCount - 1) break
  }
  return steps
}
