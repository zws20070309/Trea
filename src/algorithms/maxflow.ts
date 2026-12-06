export interface FlowNode {
  id: number
  label: string
  x: number
  y: number
}

export interface FlowEdge {
  from: number
  to: number
  capacity: number
}

export interface FlowSnapshot {
  from: number
  to: number
  flow: number
  capacity: number
}

export interface FlowStep {
  path: number[]
  bottleneck: number
  total: number
  edges: FlowSnapshot[]
}

export const flowGraph: { nodes: FlowNode[]; edges: FlowEdge[] } = {
  nodes: [
    { id: 0, label: 'S', x: 0.06, y: 0.5 },
    { id: 1, label: 'A', x: 0.3, y: 0.18 },
    { id: 2, label: 'B', x: 0.3, y: 0.82 },
    { id: 3, label: 'C', x: 0.58, y: 0.18 },
    { id: 4, label: 'D', x: 0.58, y: 0.82 },
    { id: 5, label: 'T', x: 0.92, y: 0.5 },
  ],
  edges: [
    { from: 0, to: 1, capacity: 10 },
    { from: 0, to: 2, capacity: 8 },
    { from: 1, to: 2, capacity: 5 },
    { from: 1, to: 3, capacity: 8 },
    { from: 2, to: 4, capacity: 7 },
    { from: 3, to: 4, capacity: 3 },
    { from: 3, to: 5, capacity: 6 },
    { from: 4, to: 5, capacity: 9 },
  ],
}

export function edmondsKarp(
  nodeCount: number,
  edges: FlowEdge[],
  source: number,
  sink: number,
): { steps: FlowStep[]; maxFlow: number } {
  const capacity = Array.from({ length: nodeCount }, () =>
    new Array<number>(nodeCount).fill(0),
  )
  for (const edge of edges) capacity[edge.from]![edge.to]! += edge.capacity

  const flow = Array.from({ length: nodeCount }, () =>
    new Array<number>(nodeCount).fill(0),
  )
  let total = 0
  const steps: FlowStep[] = []

  const snapshot = (): FlowSnapshot[] =>
    edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      flow: flow[edge.from]![edge.to]!,
      capacity: edge.capacity,
    }))

  while (true) {
    const parent = new Array<number>(nodeCount).fill(-1)
    const visited = new Array<boolean>(nodeCount).fill(false)
    visited[source] = true
    const queue = [source]
    while (queue.length > 0) {
      const node = queue.shift()!
      for (let next = 0; next < nodeCount; next++) {
        const residual = capacity[node]![next]! - flow[node]![next]!
        if (!visited[next] && residual > 0) {
          visited[next] = true
          parent[next] = node
          queue.push(next)
        }
      }
    }
    if (!visited[sink]) break

    const path: number[] = []
    let current = sink
    while (current >= 0) {
      path.unshift(current)
      if (current === source) break
      current = parent[current]!
    }
    let bottleneck = Infinity
    for (let index = 0; index < path.length - 1; index++) {
      const from = path[index]!
      const to = path[index + 1]!
      bottleneck = Math.min(bottleneck, capacity[from]![to]! - flow[from]![to]!)
    }
    for (let index = 0; index < path.length - 1; index++) {
      const from = path[index]!
      const to = path[index + 1]!
      flow[from]![to]! += bottleneck
      flow[to]![from]! -= bottleneck
    }
    total += bottleneck
    steps.push({
      path,
      bottleneck,
      total,
      edges: snapshot(),
    })
  }

  return { steps, maxFlow: total }
}
