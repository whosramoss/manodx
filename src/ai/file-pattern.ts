const MAX_FILE_PATTERN_LENGTH = 128;
const REGEX_LITERAL = /[\\^$.*+?()[\]{}|]/;

export function compileFilePattern(pattern: string): RegExp {
  if (pattern.length === 0 || pattern.length > MAX_FILE_PATTERN_LENGTH) {
    throw new Error('Invalid filePattern');
  }

  let source = '';
  for (const char of pattern) {
    if (char === '*') source += '[^/]*';
    else if (char === '?') source += '[^/]';
    else source += escapeLiteral(char);
  }

  return new RegExp(`^${source}$`, 'i');
}

function escapeLiteral(char: string): string {
  return REGEX_LITERAL.test(char) ? `\\${char}` : char;
}
