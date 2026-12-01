export interface GraphNode {
  id: number
  label: string
  x: number
  y: number
}

export interface GraphEdge {
  a: number
  b: number
  weight: number
}

export interface Graph {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export interface Relaxation {
  from: number
  to: number
  weight: number
  before: number
  after: number
  changed: boolean
}

export interface DijkstraEvent {
  type: 'select' | 'done'
  node: number
  distance: number
  relaxations: Relaxation[]
  settled: number[]
  reachedTarget: boolean
}

export const sampleGraph: Graph = {
  nodes: [
    { id: 0, label: 'S', x: 0.06, y: 0.48 },
    { id: 1, label: 'A', x: 0.2, y: 0.12 },
    { id: 2, label: 'B', x: 0.2, y: 0.82 },
    { id: 3, label: 'C', x: 0.4, y: 0.1 },
    { id: 4, label: 'D', x: 0.4, y: 0.5 },
    { id: 5, label: 'E', x: 0.42, y: 0.9 },
    { id: 6, label: 'F', x: 0.64, y: 0.24 },
    { id: 7, label: 'G', x: 0.66, y: 0.78 },
    { id: 8, label: 'H', x: 0.84, y: 0.18 },
    { id: 9, label: 'T', x: 0.92, y: 0.62 },
  ],
  edges: [
    { a: 0, b: 1, weight: 5 },
    { a: 0, b: 2, weight: 2 },
    { a: 1, b: 3, weight: 4 },
    { a: 1, b: 4, weight: 5 },
    { a: 2, b: 4, weight: 6 },
    { a: 2, b: 5, weight: 3 },
    { a: 3, b: 6, weight: 2 },
    { a: 4, b: 6, weight: 4 },
    { a: 4, b: 7, weight: 6 },
    { a: 5, b: 7, weight: 3 },
    { a: 6, b: 8, weight: 5 },
    { a: 6, b: 9, weight: 9 },
    { a: 7, b: 9, weight: 4 },
    { a: 8, b: 9, weight: 1 },
  ],
}

export function adjacencyOf(graph: Graph): Map<number, { to: number; weight: number }[]> {
  const adjacency = new Map<number, { to: number; weight: number }[]>()
  for (const node of graph.nodes) adjacency.set(node.id, [])
  for (const edge of graph.edges) {
    adjacency.get(edge.a)?.push({ to: edge.b, weight: edge.weight })
    adjacency.get(edge.b)?.push({ to: edge.a, weight: edge.weight })
  }
  return adjacency
}

export class DijkstraRunner {
  readonly graph: Graph
  readonly start: number
  readonly target: number
  readonly adjacency: Map<number, { to: number; weight: number }[]>
  readonly dist: number[]
  readonly prev: number[]
  readonly settled: boolean[]
  last: DijkstraEvent | null = null
  done = false
  private first = true

  constructor(graph: Graph, start: number, target: number) {
    this.graph = graph
    this.start = start
    this.target = target
    this.adjacency = adjacencyOf(graph)
    this.dist = new Array(graph.nodes.length).fill(Infinity)
    this.prev = new Array(graph.nodes.length).fill(-1)
    this.settled = new Array(graph.nodes.length).fill(false)
    this.dist[start] = 0
  }

  step(): DijkstraEvent {
    if (this.done) {
      return {
        type: 'done',
        node: this.target,
        distance: this.dist[this.target]!,
        relaxations: [],
        settled: this.settled.flatMap((value, index) => (value ? [index] : [])),
        reachedTarget: this.settled[this.target]!,
      }
    }

    let current = -1
    let best = Infinity
    for (let index = 0; index < this.dist.length; index++) {
      if (!this.settled[index] && this.dist[index]! < best) {
        best = this.dist[index]!
        current = index
      }
    }

    if (current < 0) {
      this.done = true
      return this.step()
    }

    this.settled[current] = true
    const relaxations: Relaxation[] = []
    for (const edge of this.adjacency.get(current) ?? []) {
      if (this.settled[edge.to]) continue
      const before = this.dist[edge.to]!
      const after = this.dist[current]! + edge.weight
      const changed = after < before
      if (changed) {
        this.dist[edge.to] = after
        this.prev[edge.to] = current
      }
      relaxations.push({
        from: current,
        to: edge.to,
        weight: edge.weight,
        before,
        after: changed ? after : before,
        changed,
      })
    }

    const event: DijkstraEvent = {
      type: 'select',
      node: current,
      distance: this.dist[current]!,
      relaxations,
      settled: this.settled.flatMap((value, index) => (value ? [index] : [])),
      reachedTarget: this.settled[this.target]! || (this.first && current === this.target),
    }
    this.first = false
    this.last = event
    if (this.settled[this.target]) this.done = true
    return event
  }

  path(): number[] {
    const path: number[] = []
    let current = this.target
    while (current >= 0) {
      path.unshift(current)
      if (current === this.start) break
      current = this.prev[current]!
    }
    return path[0] === this.start ? path : []
  }
}

export function shortestDistance(graph: Graph, start: number, target: number): number {
  const runner = new DijkstraRunner(graph, start, target)
  while (!runner.done) runner.step()
  return runner.dist[target]!
}
