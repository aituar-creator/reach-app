import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js with the list of every built file, so the app opens without the internet. */
function offline(): Plugin {
  return {
    name: 'reach-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const hash = createHash('sha256');
      const pub = readdirSync('public').filter((f) => !f.startsWith('.'));
      for (const f of pub) hash.update(f).update(readFileSync(`public/${f}`));
      const built = Object.values(bundle);
      for (const f of built) hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
      const files = ['./', ...pub, ...built.map((f) => f.fileName).filter((f) => f !== 'index.html')];
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 10))
        .replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  build: { target: 'safari16.4', assetsInlineLimit: 0 },
});
