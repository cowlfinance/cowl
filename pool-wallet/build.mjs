// Own esbuild config (not tacit's build scripts). Resolves `tacit-dapp/…` to the tacit checkout's dapp/ directory given
// on the command line, and tacit's prebuilt vendor files to stand-ins built from the same npm packages (src/vendor-*.mjs),
// so none of tacit's minified vendor bundles is used.
//   node build.mjs <tacit dapp dir> node      → build/core.mjs        (for driver.mjs)
//   node build.mjs <tacit dapp dir> browser   → dist/cowl-pool-wallet.js (+ .meta.json)
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const [dappArg, mode] = process.argv.slice(2);
if (!dappArg || !['node', 'browser'].includes(mode)) throw new Error('usage: node build.mjs <tacit dapp dir> node|browser');
const workerStub = { name: 'worker-stub', setup(b) { b.onResolve({ filter: /^evm-pool-worker-source$/ }, () => ({ path: 'stub', namespace: 'worker-stub' })); b.onLoad({ filter: /.*/, namespace: 'worker-stub' }, () => ({ contents: 'export default "";', loader: 'js' })); } };
const DAPP = resolve(dappArg);
const snarkjsVersion = JSON.parse(readFileSync(join(HERE, 'node_modules/snarkjs/package.json'), 'utf8')).version;
if (snarkjsVersion !== '0.7.6') throw new Error(`snarkjs ${snarkjsVersion}, expected 0.7.6`);

const SHIM = { deps: 'vendor-deps.mjs', poseidon: 'vendor-poseidon.mjs', mixer: 'vendor-mixer.mjs' };
const resolver = {
  name: 'tacit-resolve',
  setup(b) {
    b.onResolve({ filter: /^tacit-dapp\// }, (a) => ({ path: join(DAPP, a.path.slice('tacit-dapp/'.length)) }));
    b.onResolve({ filter: /vendor\/tacit-[\w-]+\.min\.js$/ }, (a) => {
      const k = a.path.match(/tacit-([\w-]+)\.min/)[1];
      if (!SHIM[k]) throw new Error(`unexpected vendor import ${a.path} from ${a.importer}`);
      return { path: join(HERE, 'src', SHIM[k]) };
    });
    // Any other import of a file outside the tacit dapp dir, this package's src, or node_modules is refused.
    b.onResolve({ filter: /^\// }, (a) => {
      if (a.path.startsWith(DAPP) || a.path.startsWith(join(HERE, 'src')) || a.path.startsWith(join(HERE, 'node_modules'))) return undefined;
      throw new Error(`refusing absolute import ${a.path}`);
    });
  },
};
const common = { bundle: true, logLevel: 'warning', nodePaths: [join(HERE, 'node_modules')], absWorkingDir: HERE, legalComments: 'inline', metafile: true };

if (mode === 'node') {
  const r = await build({ ...common, entryPoints: [join(HERE, 'src/node-core.mjs')], outfile: join(HERE, 'build/core.mjs'), format: 'esm', platform: 'node', target: 'node20', plugins: [resolver] });
  writeFileSync(join(HERE, 'build/core.meta.json'), JSON.stringify(r.metafile));
  // The same entry the browser bundle is built from, for Node (prove is injected there, so the worker source is a stub).
  await build({ ...common, entryPoints: [join(HERE, 'src/cowl-pool-wallet.mjs')], outfile: join(HERE, 'build/entry-node.mjs'), format: 'esm', platform: 'node', target: 'node20', plugins: [resolver, workerStub] });
  console.log('build/core.mjs', Object.keys(r.metafile.inputs).filter((p) => !p.includes('node_modules')).length, 'local inputs');
} else {
  const browser = { ...common, minify: true, target: 'es2020', platform: 'browser' };
  const worker = await build({ ...browser, entryPoints: [join(HERE, 'src/prove-worker.mjs')], format: 'iife', write: false, plugins: [resolver] });
  const workerSrc = worker.outputFiles[0].text;
  const OUT = join(HERE, 'dist/cowl-pool-wallet.js');
  const r = await build({
    ...browser, entryPoints: [join(HERE, 'src/cowl-pool-wallet.mjs')], format: 'esm', outfile: OUT,
    plugins: [resolver, {
      name: 'worker-source',
      setup(b) {
        b.onResolve({ filter: /^evm-pool-worker-source$/ }, () => ({ path: 'worker', namespace: 'worker-source' }));
        b.onLoad({ filter: /.*/, namespace: 'worker-source' }, () => ({ contents: `export default ${JSON.stringify(workerSrc)};`, loader: 'js' }));
      },
    }],
  });
  const inputs = (m) => Object.keys(m.inputs).map((p) => p.replace(HERE + '/', '').replace(DAPP + '/', 'tacit/dapp/'));
  writeFileSync(join(HERE, 'dist/cowl-pool-wallet.meta.json'), JSON.stringify({ wallet: inputs(r.metafile), worker: inputs(worker.metafile) }, null, 1));
  const out = readFileSync(OUT);
  const noImports = !/\bimport\s*\(|^\s*import\s|\bfrom\s*["']/m.test(out.toString().replace(/"(?:[^"\\]|\\.)*"/g, '""'));
  console.log(`${OUT}\n  ${out.length} bytes  sha256 ${createHash('sha256').update(out).digest('hex')}  (snarkjs ${snarkjsVersion}, worker ${workerSrc.length} bytes, self-contained: ${noImports})`);
}
