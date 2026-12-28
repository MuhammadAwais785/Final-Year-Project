import { AppState, NativeModules, Share } from 'react-native';
import { fs } from 'react-native-blob-util';
import storage from '../../storage/protectedStorage';
import createKeyedQueue from '../../utils/createKeyedQueue';
import { createClientId } from '../../utils/helpers';

const queue = createKeyedQueue();
const key = (id) => '@silent_screen/report_log/' + id;
const folder = () => fs.dirs.CacheDir + '/ss-reports';
const filename = /^Silent-Screen-(\d+)-[a-z0-9]+\.pdf$/;
const legacy = /^progress-report-([a-zA-Z0-9_-]+)_(?:(?:7d|14d|30d)-(\d+)|week)\.pdf$/;
const retention = 24 * 60 * 60 * 1000;
const expired = (at) => Date.now() - at >= retention || at > Date.now() + 60000;
const issue = (code) => Object.assign(new Error('Report unavailable'), { code });

async function read(id) {
  const raw = await storage.getItem(key(id));
  const log = raw ? JSON.parse(raw) : { files: [], events: [] };
  if (!Array.isArray(log?.files) || !Array.isArray(log?.events)) throw issue('HISTORY');
  return log;
}

function change(id, edit) {
  return queue(id, async () => {
    const log = await read(id);
    log.files = log.files.filter((name) => filename.test(name) && !expired(Number(filename.exec(name)[1])));
    if (await edit(log) === false) return log.events;
    log.events = log.events.slice(0, 100);
    await storage.setItem(key(id), JSON.stringify(log));
    return log.events;
  });
}

export const reportHistory = (id) => queue(id, async () => (await read(id)).events);

export async function discard(name) {
  if (!filename.test(name)) return;
  const path = folder() + '/' + name;
  if (await fs.exists(path)) await fs.unlink(path);
}

// Keep a temporary file alive during a native handoff, including the PIN lock
// that follows switching apps. Files saved by the parent are outside this cache.
export async function generate(id, pages, { days, skipped }, current) {
  const bridge = NativeModules.ReportFiles;
  if (!bridge?.render) throw issue('UPDATE');
  const name = 'Silent-Screen-' + createClientId() + '.pdf';
  try {
    await bridge.render(name, JSON.stringify(pages));
    if (!current()) throw issue('STALE');
    const events = await change(id, (log) => {
      if (!current()) throw issue('STALE');
      log.files.push(name);
      log.events.unshift({ at: Date.now(), days, action: 'generate', outcome: 'ready', skipped });
    });
    return { name, count: pages.length, events };
  } catch (error) {
    await discard(name).catch(() => {});
    throw error;
  }
}

export function renderPreview(name, page) {
  if (!filename.test(name) || expired(Number(filename.exec(name)[1]))) throw issue('MISSING');
  return NativeModules.ReportFiles.preview(name, page);
}

export async function handoff(id, file, action, current, message) {
  const event = { ref: createClientId(), at: Date.now(), days: file.days, action, outcome: 'requested' };
  await change(id, (log) => {
    if (action !== 'text' && !log.files.includes(file.name)) throw issue('MISSING');
    if (!current()) throw issue('STALE');
    log.events.unshift(event);
  });
  let outcome;
  let failure;
  try {
    if (!current()) throw issue('STALE');
    if (action === 'text') {
      const response = await Share.share({ message });
      outcome = response.action === Share.dismissedAction ? 'cancelled' : 'started';
    } else {
      outcome = await NativeModules.ReportFiles.present(file.name, action);
    }
    // iOS lets the parent choose a different destination from the share sheet.
    if (['whatsapp', 'email', 'share', 'print'].includes(outcome)) {
      action = outcome;
      outcome = 'started';
    }
  } catch (error) {
    outcome = error.code === 'STALE' ? 'cancelled' : 'failed';
    failure = error;
  }
  const events = await change(id, (log) => {
    const row = log.events.find((r) => r.ref === event.ref);
    if (!row) return false; // The profile may have been deleted while the picker was open.
    Object.assign(row, { action, outcome });
  });
  return { outcome, events, failure };
}

async function sweep(dir, match) {
  if (!dir || !await fs.exists(dir)) return;
  const names = await fs.ls(dir);
  await Promise.all(names.filter(match).map((name) => fs.unlink(dir + '/' + name)));
}

function legacyFiles(id, all = false) {
  return sweep(fs.dirs.CacheDir || fs.dirs.DocumentDir, (name) => {
    const match = legacy.exec(name);
    return !!match && (id ? match[1] === id : all || !match[2] || expired(Number(match[2])));
  });
}

export async function expireReports(all = false) {
  await Promise.all([legacyFiles(null, all), sweep(folder(), (name) => {
    const match = filename.exec(name.replace(/\.part$/, ''));
    return !!match && (all || expired(Number(match[1])));
  })]);
}

export function watchReportExpiry() {
  const clean = () => { expireReports().catch(() => {}); };
  clean();
  const timer = setInterval(clean, 15 * 60 * 1000);
  const app = AppState.addEventListener('change', (state) => { if (state === 'active') clean(); });
  return () => { clearInterval(timer); app.remove(); };
}

export function removeReports(id) {
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw issue('INVALID');
  return queue(id, async () => {
    const log = await read(id);
    await Promise.all([legacyFiles(id), ...log.files.map(discard)]);
    await storage.removeItem(key(id));
  });
}
