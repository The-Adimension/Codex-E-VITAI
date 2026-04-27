const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const externalDir = path.join(__dirname, 'external_provider');

// create dirs
if (!fs.existsSync(externalDir)) fs.mkdirSync(externalDir);
const faDir = path.join(externalDir, 'fontawesome', '6.5.1', 'css');
const faFontsDir = path.join(externalDir, 'fontawesome', '6.5.1', 'webfonts');
const hfDir = path.join(externalDir, 'huggingface-transformers', '3.8.0');

fs.mkdirSync(faDir, { recursive: true });
fs.mkdirSync(faFontsDir, { recursive: true });
fs.mkdirSync(hfDir, { recursive: true });

function download(url, dest) {
    return new Promise((resolve, reject) => {
        const file = fs.createWriteStream(dest);
        https.get(url, (response) => {
            if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
                return download(response.headers.location, dest).then(resolve).catch(reject);
            }
            if (response.statusCode !== 200) {
                reject(new Error(`Failed to download ${url}: ${response.statusCode}`));
                return;
            }
            response.pipe(file);
            file.on('finish', () => {
                file.close();
                resolve();
            });
        }).on('error', (err) => {
            fs.unlink(dest, () => {});
            reject(err);
        });
    });
}

function computeHash(filePath) {
    const fileBuffer = fs.readFileSync(filePath);
    const hashSum = crypto.createHash('sha384');
    hashSum.update(fileBuffer);
    const hex = hashSum.digest('base64');
    return 'sha384-' + hex;
}

async function run() {
    console.log('Downloading Transformers.js...');
    const hfUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.0/dist/transformers.min.js';
    const hfDest = path.join(hfDir, 'transformers.min.js');
    await download(hfUrl, hfDest);
    console.log('Transformers downloaded.');

    console.log('Downloading FontAwesome CSS...');
    const faUrl = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css';
    const faDest = path.join(faDir, 'all.min.css');
    await download(faUrl, faDest);
    console.log('FontAwesome CSS downloaded.');

    const fonts = [
        'fa-solid-900.woff2', 'fa-solid-900.ttf',
        'fa-regular-400.woff2', 'fa-regular-400.ttf',
        'fa-brands-400.woff2', 'fa-brands-400.ttf'
    ];

    console.log('Downloading webfonts...');
    for (const font of fonts) {
        const url = `https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/${font}`;
        const dest = path.join(faFontsDir, font);
        await download(url, dest);
        console.log(`Downloaded ${font}`);
    }

    const manifest = {
        schemaVersion: 1,
        generated: new Date().toISOString(),
        policy: {
            allowedExtensions: [".js", ".css", ".woff2", ".woff", ".ttf", ".svg", ".txt", ".md"],
            maxFileBytes: 5242880
        },
        assets: []
    };

    function addAsset(id, filePath, relPath, url, license, purpose, mediaType) {
        manifest.assets.push({
            id,
            path: relPath.replace(/\\/g, '/'),
            sha384: computeHash(filePath),
            bytes: fs.statSync(filePath).size,
            mediaType,
            source: {
                url,
                retrievedAt: new Date().toISOString()
            },
            license,
            purpose
        });
    }

    addAsset('transformers-js', hfDest, 'huggingface-transformers/3.8.0/transformers.min.js', hfUrl, 'Apache-2.0', 'Local on-device inference via WebGPU/WASM', 'application/javascript');
    addAsset('fontawesome-css', faDest, 'fontawesome/6.5.1/css/all.min.css', faUrl, 'CC-BY-4.0 + SIL OFL 1.1 + MIT', 'UI icon font', 'text/css');

    let i = 1;
    for (const font of fonts) {
        const dest = path.join(faFontsDir, font);
        const url = `https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/webfonts/${font}`;
        const media = font.endsWith('.woff2') ? 'font/woff2' : 'font/ttf';
        addAsset(`fontawesome-font-${i++}`, dest, `fontawesome/6.5.1/webfonts/${font}`, url, 'SIL OFL 1.1', 'UI icon font rendering', media);
    }

    const manifestPath = path.join(externalDir, 'MANIFEST.json');
    const manifestStr = JSON.stringify(manifest, null, 2);
    fs.writeFileSync(manifestPath, manifestStr);
    console.log('Manifest written.');

    const sha384 = crypto.createHash('sha384').update(manifestStr, 'utf8').digest('base64');
    fs.writeFileSync(path.join(externalDir, 'MANIFEST.sha384'), 'sha384-' + sha384);
    console.log('Manifest sha384 written.');

    const readme = `# External Providers

This directory isolates third-party vendor code from the rest of the application to prevent telemetry leakage and unauthorized execution. It is hardened by a strict integrity guard.

## Modification Policy
1. Do not modify files in place. 
2. Add new versions in their own subdirectories. 
3. Re-run setup to regenerate MANIFEST.json and MANIFEST.sha384.

This directory is verified on boot by \`Technology/IntegrityGuard.js\`.
`;
    fs.writeFileSync(path.join(externalDir, 'README.md'), readme);

    fs.writeFileSync(path.join(externalDir, 'fontawesome', '6.5.1', 'LICENSE.txt'), 'Font Awesome Free License\nhttps://fontawesome.com/license/free');
    fs.writeFileSync(path.join(externalDir, 'huggingface-transformers', '3.8.0', 'LICENSE.txt'), 'Apache-2.0 License\nhttps://github.com/huggingface/transformers.js/blob/main/LICENSE');
}

run().catch(console.error);