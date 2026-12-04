const { mkdtemp, mkdir, rm, writeFile, readFile } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const path = require('node:path');

async function runPass(renderFrames, context, composition, outDir, frameRange, concurrency) {
  await mkdir(outDir, { recursive: true });
  const logs = new Set();
  const startedAt = Date.now();
  await renderFrames({
    ...context,
    composition,
    outputDir: outDir,
    frameRange,
    concurrency,
    imageFormat: 'png',
    onBrowserLog: ({ type, text }) => {
      if (type === 'error' || /VALIDATE_STATUS|GL_INVALID|shader.{0,36}(error|failed)|failed to load resource|context lost/i.test(text)) {
        logs.add(text);
      }
    },
  });
  return {
    concurrency,
    frame_range: frameRange,
    gl: context.chromiumOptions.gl,
    msaa: context.inputProps.msaa,
    width: composition.width,
    height: composition.height,
    elapsed_ms: Date.now() - startedAt,
    browser_errors: [...logs],
  };
}

async function main() {
  const cfg = JSON.parse(await readFile(process.argv[2], 'utf8'));
  process.chdir(cfg.root);
  const load = createRequire(path.join(cfg.root, 'package.json'));
  const { bundle } = load('@remotion/bundler');
  const { selectComposition, renderFrames } = load('@remotion/renderer');

  const bundleDir = await mkdtemp(path.join(tmpdir(), 'voidmetric-parity-bundle-'));
  try {
    const serveUrl = await bundle({
      entryPoint: path.join(cfg.root, 'src/index.ts'),
      outDir: bundleDir,
    });
    const inputProps = { msaa: cfg.msaa ?? 4 };
    const context = {
      serveUrl,
      inputProps,
      chromiumOptions: { gl: cfg.gl },
    };
    const composition = await selectComposition({ ...context, id: cfg.composition });
    const w1Runs = [];
    const wnRuns = [];
    for (let idx = 0; idx < cfg.ranges.length; idx++) {
      const range = cfg.ranges[idx];
      const w1Dir = path.join(cfg.outDir, `w1_r${idx}`);
      const wnDir = path.join(cfg.outDir, `wn_r${idx}`);
      w1Runs.push(await runPass(renderFrames, context, composition, w1Dir, range, 1));
      wnRuns.push(await runPass(renderFrames, context, composition, wnDir, range, cfg.workers));
    }
    const payload = {
      composition: composition.id,
      gl: cfg.gl,
      msaa: inputProps.msaa,
      width: composition.width,
      height: composition.height,
      workers: cfg.workers,
      ranges: cfg.ranges,
      receipt_w1: w1Runs,
      receipt_wn: wnRuns,
    };
    await writeFile(cfg.reportPath, JSON.stringify(payload, null, 2), 'utf8');
  } finally {
    await rm(bundleDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  process.stderr.write(`${err.stack ?? err}\n`);
  process.exitCode = 1;
});
