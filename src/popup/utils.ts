import type { AnalysisResult } from '../content/content';

type Child = Node | string | null;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    node.setAttribute(name, value);
  }
  node.append(...children.filter((child): child is Node | string => child !== null));
  return node;
}

export function getScoreColor(score: number): string {
  if (score >= 90) return '#059669';
  if (score >= 80) return '#2563eb';
  if (score >= 60) return '#b45309';
  return '#dc2626';
}

export function exportResults(analysis: AnalysisResult): void {
  const data = {
    ...analysis,
    exportedAt: new Date().toISOString(),
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `quality-analysis-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
