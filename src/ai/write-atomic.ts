import fs from 'fs';
import path from 'path';

export function writeAtomic(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, content);

  try {
    fs.renameSync(tmp, filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'EPERM' && code !== 'EEXIST') {
      fs.rmSync(tmp, { force: true });
      throw error;
    }
    fs.rmSync(filePath, { force: true });
    fs.renameSync(tmp, filePath);
  }
}
