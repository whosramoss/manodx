import path from 'path';

export function resolveInside(root: string, value: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid path: ${String(value)}`);
  }

  const base = path.resolve(root);
  const resolved = path.resolve(base, value);
  const relative = path.relative(base, resolved);

  if (relative === '') return resolved;

  const escapes =
    path.isAbsolute(relative) || relative.split(/[/\\]/).includes('..');

  if (escapes) {
    throw new Error(`Path escapes the project root: ${value}`);
  }

  return resolved;
}

export function assertKnowledgeOutDir(root: string, outDir: string, contentDir: string): string {
  const resolved = resolveInside(root, outDir);
  const content = resolveInside(root, contentDir);
  const dist = resolveInside(root, 'dist');

  if (sameOrInside(dist, resolved) || sameOrInside(content, resolved)) {
    throw new Error(`ai.outDir must not be inside dist or the content directory: ${outDir}`);
  }

  return resolved;
}

function sameOrInside(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  if (relative === '') return true;
  return !path.isAbsolute(relative) && !relative.split(/[/\\]/).includes('..');
}
