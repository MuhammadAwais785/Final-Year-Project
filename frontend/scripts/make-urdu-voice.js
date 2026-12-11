#!/usr/bin/env node
/* eslint-env node */
// Developer tool (run on the Mac, never in the app): makes the Doctor's Urdu clips with Azure neural speech.
// Usage: npm run voice:ur   (credentials: ~/.fyp-azure-speech with AZURE_SPEECH_KEY and AZURE_SPEECH_REGION lines)
// The key stays in that file outside the repo: it is never printed or written anywhere. Nothing is recorded (BR-20).
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const babel = require('@babel/core');
const { clipName, buildSsml, buildClipsModule, parseKeyFile } = require('./voiceTools');

const KEY_FILE = path.join(os.homedir(), '.fyp-azure-speech');
const OUT_DIR = path.join(__dirname, '..', 'assets', 'voice', 'ur');
const MODULE_FILE = path.join(__dirname, '..', 'src', 'modules', 'm02_avatar', 'urduClips.js');
const GAP_MS = 400; // throttle between requests
const FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

// Lets plain Node load the app's ES module text files with the project's Babel (no extra dependency).
const srcDir = path.join(__dirname, '..', 'src');
const originalJs = require.extensions['.js'];
require.extensions['.js'] = (module, filename) => {
  if (!filename.startsWith(srcDir)) return originalJs(module, filename);
  const { code } = babel.transformFileSync(filename, { configFile: false, babelrc: false, presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' } }]] });
  return module._compile(code, filename);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readCredentials() {
  if (!fs.existsSync(KEY_FILE)) throw new Error(`Credentials file not found: ${KEY_FILE}\nCreate it with two lines:\nAZURE_SPEECH_KEY=...\nAZURE_SPEECH_REGION=...`);
  const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = parseKeyFile(fs.readFileSync(KEY_FILE, 'utf8'));
  if (!key || !region) throw new Error(`${KEY_FILE} must contain AZURE_SPEECH_KEY and AZURE_SPEECH_REGION`);
  if (!/^[a-z0-9]+$/i.test(region)) throw new Error('AZURE_SPEECH_REGION looks wrong (expected e.g. uaenorth)');
  return { key, region };
}

function synthesize({ key, region }, text) {
  return new Promise((resolve, reject) => {
    const body = buildSsml(text);
    const req = https.request({
      hostname: `${region}.tts.speech.microsoft.com`,
      path: '/cognitiveservices/v1',
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': FORMAT,
        'User-Agent': 'urdu-voice-generator',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const data = Buffer.concat(chunks);
        if (res.statusCode === 200 && data.length > 0) resolve(data);
        else reject(new Error(`Azure answered ${res.statusCode}${res.statusCode === 401 || res.statusCode === 403 ? ' (check the key and region)' : ''}`));
      });
    });
    req.setTimeout(30000, () => req.destroy(new Error('request timed out')));
    req.on('error', reject);
    req.end(body);
  });
}

async function main() {
  const { collectUrduLines } = require('./urduLines');
  const { lines, leftToTts } = collectUrduLines();
  console.log(`${lines.length} fixed Urdu lines.`);
  console.log('Left to TTS (contain a runtime value):');
  leftToTts.forEach((line) => console.log(`  ${line}`));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const missing = lines.filter((text) => !fs.existsSync(path.join(OUT_DIR, `${clipName(text)}.mp3`)));
  const credentials = missing.length ? readCredentials() : null;
  console.log(`${lines.length - missing.length} clips already exist, ${missing.length} to make.`);

  let made = 0;
  const failed = [];
  for (const text of missing) {
    try {
      fs.writeFileSync(path.join(OUT_DIR, `${clipName(text)}.mp3`), await synthesize(credentials, text));
      made += 1;
      console.log(`  made ${made}/${missing.length}: ${text}`);
    } catch (error) {
      failed.push(text);
      console.error(`  FAILED: ${text} -> ${error.message}`);
    }
    await sleep(GAP_MS);
  }

  // Only lines that really have a file go into the map: the app falls back to TTS for the rest.
  const entries = lines.map((text) => ({ text, name: clipName(text) })).filter(({ name }) => fs.existsSync(path.join(OUT_DIR, `${name}.mp3`)));
  const keep = new Set(entries.map(({ name }) => `${name}.mp3`));
  fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.mp3') && !keep.has(f)).forEach((f) => { fs.unlinkSync(path.join(OUT_DIR, f)); console.log(`  removed unused ${f}`); });
  fs.writeFileSync(MODULE_FILE, buildClipsModule(entries));
  console.log(`Wrote ${path.relative(process.cwd(), MODULE_FILE)} with ${entries.length} clips.`);
  if (failed.length) { console.error(`${failed.length} lines failed: run again to retry them.`); process.exitCode = 1; }
}

main().catch((error) => { console.error(error.message); process.exit(1); });
