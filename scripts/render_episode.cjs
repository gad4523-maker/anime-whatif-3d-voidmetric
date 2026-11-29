const {readFile, writeFile, mkdir, mkdtemp, rm, rename} = require('node:fs/promises');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const {tmpdir} = require('node:os');
const path = require('node:path');

async function main() {
  const cfg = JSON.parse(await readFile(process.argv[2], 'utf8'));
  process.chdir(cfg.root);
  const load = createRequire(path.join(cfg.root, 'package.json'));
  const {bundle} = load('@remotion/bundler');
  const {getCompositions, selectComposition, renderMedia, renderStill} = load('@remotion/renderer');
  const manifest = cfg.manifest;
  for (const [name, version] of Object.entries(manifest?.dependencies ?? {})) {
    const installed = JSON.parse(await readFile(path.join(cfg.root, 'node_modules', name, 'package.json'), 'utf8'));
    if (installed.version !== version) throw new Error(`${name} installed at ${installed.version}; episode.json requires ${version}`);
  }
  const directory = await mkdtemp(path.join(tmpdir(), 'voidmetric-bundle-'));
  try {
    const serveUrl = await bundle({
      entryPoint: path.join(cfg.root, 'src/index.ts'),
      outDir: directory,
      onProgress: (p) => process.stdout.write(`Bundling ${Math.floor(p)}%\n`),
    });
    const id = cfg.composition ?? manifest?.compositions.master;
    const inputProps = {msaa: manifest?.render.msaa ?? cfg.msaa ?? 2};
    const logs = new Set();
    const context = {
      serveUrl, inputProps, chromiumOptions: {gl: cfg.gl},
      onBrowserLog: ({type, text}) => {
        if (type === 'error' || /VALIDATE_STATUS|GL_INVALID|shader.{0,36}(error|failed)|failed to load resource/i.test(text)) {
          logs.add(text);
        }
      },
    };
    const compositions = id ? [] : await getCompositions(context);
    const composition = id ? await selectComposition({...context, id})
      : compositions.find((c) => c.id === 'EpisodeShort2K') ?? compositions.find((c) => c.id === 'EpisodeShort1080');
    if (!composition) throw new Error('No registered master composition');
    const {durationInFrames, fps, width, height, props} = composition;
    const sealed = manifest && composition.id === manifest.compositions.master;
    if (sealed && (props.episodeSlug !== manifest.slug || props.msaa !== manifest.render.msaa
      || durationInFrames !== manifest.frames || fps !== manifest.fps
      || width !== manifest.render.width || height !== manifest.render.height)) {
      throw new Error('Evaluated composition identity, length, dimensions, or MSAA differs from episode.json');
    }
    const receipt = {id: composition.id, slug: props.episodeSlug ?? null, fps, width, height,
      frames: durationInFrames, msaa: props.msaa ?? null, fingerprint: sealed ? manifest.fingerprint : null,
      frame_range: cfg.frames ?? null, browser_errors: [], pre_effects: {}};
    if (cfg.output) {
      if (cfg.frames && (cfg.frames[0] < 0 || cfg.frames[0] > cfg.frames[1] || cfg.frames[1] >= durationInFrames)) {
        throw new Error('Requested inclusive frame range exceeds the composition');
      }
      let progress = -1;
      await renderMedia({...context, composition, outputLocation: cfg.output, frameRange: cfg.frames,
        concurrency: cfg.concurrency, crf: cfg.crf, muted: true, codec: 'h264', colorSpace: 'bt709',
        pixelFormat: 'yuv420p', onProgress: ({renderedFrames, encodedFrames}) => {
          const count = cfg.frames ? cfg.frames[1] - cfg.frames[0] + 1 : durationInFrames;
          const percentage = Math.floor(renderedFrames * 100 / count);
          if (percentage !== progress) {
            progress = percentage;
            process.stdout.write(`Rendered ${renderedFrames}/${count} (encoded ${encodedFrames})\n`);
          }
        }});
      if (sealed && !cfg.frames && cfg.proofDir && manifest.intentional_impacts.length) {
        await mkdir(cfg.proofDir, {recursive: true});
        const proofProps = {...inputProps, preEffects: true};
        const proofComposition = await selectComposition({...context, id, inputProps: proofProps});
        if (proofComposition.props.preEffects !== true) throw new Error('Composition did not accept pre-effect mode');
        const frames = new Set(manifest.intentional_impacts.flatMap(([a, b]) => Array.from({length: b - a}, (_, i) => a + i)));
        for (const frame of frames) {
          const filename = `${String(frame).padStart(6, '0')}.png`;
          const output = path.join(cfg.proofDir, filename);
          await renderStill({...context, composition: proofComposition, inputProps: proofProps,
            output, frame, imageFormat: 'png', overwrite: true});
          receipt.pre_effects[frame] = createHash('sha256').update(await readFile(output)).digest('hex');
        }
      }
    }
    receipt.browser_errors = [...logs];
    await writeFile(`${cfg.receipt}.tmp`, JSON.stringify(receipt, null, 2), 'utf8');
    await rename(`${cfg.receipt}.tmp`, cfg.receipt);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
}

main().catch((error) => { process.stderr.write(`${error.stack ?? error}\n`); process.exitCode = 1; });
