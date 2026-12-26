import { fs } from 'react-native-blob-util';

const folder = () => fs.dirs.CacheDir || fs.dirs.DocumentDir;

// Use a child-specific prefix so removing one profile cannot remove a sibling's report.
function prefix(id) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Invalid report owner');
  return `progress-report-${id}_`;
}

export async function cacheReport(id, period, bytes) {
  const dir = folder();
  if (!dir) throw new Error('Storage directory unavailable');
  const path = `${dir}/${prefix(id)}${period}-${Date.now()}.pdf`;
  await fs.writeFile(path, bytes);
  return path;
}

export async function removeReports(id) {
  const dir = folder();
  if (!dir) return;
  const start = prefix(id);
  const files = await fs.ls(dir);
  await Promise.all(files.filter((name) => name.startsWith(start) && name.endsWith('.pdf') &&
    !name.includes('/') && !name.includes('\\')).map((name) => fs.unlink(`${dir}/${name}`)));
}
