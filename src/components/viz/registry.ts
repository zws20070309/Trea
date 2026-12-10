import { defineAsyncComponent, type Component } from 'vue'

/**
 * 算法 id → 可视化组件。目录完整性测试会检查每个算法都有对应组件。
 */
export const vizRegistry: Record<string, Component> = {
  aco: defineAsyncComponent(() => import('./AcoViz.vue')),
  sa: defineAsyncComponent(() => import('./SaViz.vue')),
  ga: defineAsyncComponent(() => import('./GaViz.vue')),
  pso: defineAsyncComponent(() => import('./PsoViz.vue')),
  kmeans: defineAsyncComponent(() => import('./KmeansViz.vue')),
  dijkstra: defineAsyncComponent(() => import('./DijkstraViz.vue')),
  ahp: defineAsyncComponent(() => import('./AhpViz.vue')),
  entropy: defineAsyncComponent(() => import('./EntropyViz.vue')),
  topsis: defineAsyncComponent(() => import('./TopsisViz.vue')),
  fuzzy: defineAsyncComponent(() => import('./FuzzyViz.vue')),
  ols: defineAsyncComponent(() => import('./OlsViz.vue')),
  gm11: defineAsyncComponent(() => import('./Gm11Viz.vue')),
  holt: defineAsyncComponent(() => import('./HoltViz.vue')),
  bp: defineAsyncComponent(() => import('./BpViz.vue')),
  lp: defineAsyncComponent(() => import('./LpViz.vue')),
  dp: defineAsyncComponent(() => import('./DpViz.vue')),
  dbscan: defineAsyncComponent(() => import('./DbscanViz.vue')),
  hierarchical: defineAsyncComponent(() => import('./HierarchicalViz.vue')),
  knn: defineAsyncComponent(() => import('./KnnViz.vue')),
  mst: defineAsyncComponent(() => import('./MstViz.vue')),
  maxflow: defineAsyncComponent(() => import('./MaxflowViz.vue')),
  montecarlo: defineAsyncComponent(() => import('./MonteCarloViz.vue')),
  sir: defineAsyncComponent(() => import('./SirViz.vue')),
  interpolation: defineAsyncComponent(() => import('./InterpolationViz.vue')),
  pca: defineAsyncComponent(() => import('./PcaViz.vue')),
  ip: defineAsyncComponent(() => import('./IpViz.vue')),
  nlp: defineAsyncComponent(() => import('./NlpViz.vue')),
  variational: defineAsyncComponent(() => import('./VariationalViz.vue')),
  game: defineAsyncComponent(() => import('./GameViz.vue')),
  queueing: defineAsyncComponent(() => import('./QueueingViz.vue')),
  markov: defineAsyncComponent(() => import('./MarkovViz.vue')),
  difference: defineAsyncComponent(() => import('./DifferenceViz.vue')),
  arima: defineAsyncComponent(() => import('./ArimaViz.vue')),
  anova: defineAsyncComponent(() => import('./AnovaViz.vue')),
  discriminant: defineAsyncComponent(() => import('./DiscriminantViz.vue')),
  factor: defineAsyncComponent(() => import('./FactorViz.vue')),
  fuzzycluster: defineAsyncComponent(() => import('./FuzzyClusterViz.vue')),
  ode: defineAsyncComponent(() => import('./OdeViz.vue')),
}

export function vizFor(id: string): Component | null {
  return vizRegistry[id] ?? null
}
