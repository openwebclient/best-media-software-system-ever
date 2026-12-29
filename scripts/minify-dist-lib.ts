import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minifySync } from 'rolldown/utils';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const collectJsFiles = async (dir: string, out: string[] = []): Promise<string[]> => {
  const entries = (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectJsFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
};

/** Minifies a compiled ESM JavaScript module using `rolldown/utils` `minifySync` while preserving exports. */
export const minifyDistLibCode = (source: string, fileName = 'module.js'): string => {
  const result = minifySync(fileName, source, { compress: true, mangle: true });
  if (result.errors.length > 0) {
    const messages = result.errors.map((e) => e.message).join('; ');
    throw new Error(`minifySync failed for ${fileName}: ${messages}`);
  }
  return result.code;
};

/** Recursively minifies all compiled `.js` artifacts under `dist-lib/` and returns counts and bytes saved. */
export const minifyDistLib = async (
  rootDir = DEFAULT_ROOT,
): Promise<{ filesProcessed: number; bytesSaved: number }> => {
  const distLibDir = path.join(rootDir, 'dist-lib');
  const files = await collectJsFiles(distLibDir);
  let bytesSaved = 0;

  for (const file of files) {
    const source = await fs.readFile(file, 'utf8');
    const minified = minifyDistLibCode(source, file);
    if (minified.length < source.length) {
      await fs.writeFile(file, minified, 'utf8');
      bytesSaved += source.length - minified.length;
    }
  }

  return { filesProcessed: files.length, bytesSaved };
};

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const stats = await minifyDistLib();
  console.log(`Minified ${stats.filesProcessed} dist-lib JS files (-${stats.bytesSaved} B)`);
}
