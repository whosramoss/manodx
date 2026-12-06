export interface EmbeddingItem {
  index: number;
  embedding: number[];
}

export function embeddingsInOrder(items: EmbeddingItem[], expected: number): number[][] {
  const ordered: number[][] = new Array(expected);
  const seen = new Set<number>();

  for (const item of items) {
    if (
      item === null ||
      typeof item !== 'object' ||
      !Number.isInteger(item.index) ||
      item.index < 0 ||
      item.index >= expected ||
      seen.has(item.index) ||
      !Array.isArray(item.embedding) ||
      item.embedding.length === 0
    ) {
      throw new Error('Embedding index missing or repeated');
    }

    seen.add(item.index);
    ordered[item.index] = item.embedding;
  }

  if (seen.size !== expected) {
    throw new Error('Embedding index missing or repeated');
  }

  return ordered;
}
