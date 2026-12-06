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
