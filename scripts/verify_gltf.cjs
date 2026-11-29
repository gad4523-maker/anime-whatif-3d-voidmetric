const fs = require('node:fs/promises');
const path = require('node:path');
const {createRequire} = require('node:module');

async function main() {
  const root = await fs.realpath(process.argv[2]);
  const assets = process.argv.slice(3);
  const load = createRequire(path.join(root, 'package.json'));
  const validator = load(process.env.VOIDMETRIC_GLTF_VALIDATOR || 'gltf-validator');
  if (validator.version() !== '2.0.0-dev.3.10') throw new Error(`Unexpected glTF Validator version ${validator.version()}`);
  const reports = [];
  for (const asset of assets) {
    const file = path.join(root, asset);
    const report = await validator.validateBytes(await fs.readFile(file), {
      uri: asset,
      writeTimestamp: false,
      externalResourceFunction: async (uri) => {
        const decoded = decodeURIComponent(uri);
        if (/^[\w+.-]+:|^[\\/]/.test(decoded)) throw new Error(`Asset uses an external resource: ${uri}`);
        const target = await fs.realpath(path.resolve(path.dirname(file), decoded));
        const relative = path.relative(root, target);
        if (path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep)) {
          throw new Error(`Asset resource is outside the workspace: ${uri}`);
        }
        return fs.readFile(target);
      },
    });
    reports.push({asset, validatorVersion: report.validatorVersion, issues: report.issues});
  }
  process.stdout.write(JSON.stringify(reports));
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
