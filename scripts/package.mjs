import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outputDirectory = resolve('dist', 'packages');
mkdirSync(outputDirectory, { recursive: true });

for (const browser of ['chrome', 'firefox']) {
  const source = resolve('dist', browser);
  const { version } = JSON.parse(
    readFileSync(join(source, 'manifest.json'), 'utf8')
  );
  const archive = join(
    outputDirectory,
    `webqualityanalyzer-${browser}-${version}.zip`
  );
  rmSync(archive, { force: true });
  execFileSync('zip', ['-r', '-X', '-q', archive, '.', '-x', '*.map'], {
    cwd: source,
    stdio: 'inherit',
  });
  console.log(archive);
}
