const { createHash } = require('node:crypto');

// Browsers decode MP3 or WAV into the same mono 16 kHz format. Validate the
// entire PCM envelope again before storing a private, immutable audio clip.
function audioReference(value, clips) {
  if (!value) return null;
  if (typeof value !== 'string') return false;
  if (/^[a-f0-9]{64}$/.test(value)) return value;
  const prefix = 'data:audio/wav;base64,';
  if (!value.startsWith(prefix) || value.length > 430000) return false;
  const wav = value.slice(prefix.length);
  const data = Buffer.from(wav, 'base64');
  const bytes = data.length - 44;
  if (bytes < 3200 || bytes > 320000 || bytes % 2 || data.toString('base64') !== wav ||
      data.toString('latin1', 0, 4) !== 'RIFF' || data.readUInt32LE(4) !== data.length - 8 ||
      data.toString('latin1', 8, 16) !== 'WAVEfmt ' || data.readUInt32LE(16) !== 16 ||
      data.readUInt16LE(20) !== 1 || data.readUInt16LE(22) !== 1 ||
      data.readUInt32LE(24) !== 16000 || data.readUInt32LE(28) !== 32000 ||
      data.readUInt16LE(32) !== 2 || data.readUInt16LE(34) !== 16 ||
      data.toString('latin1', 36, 40) !== 'data' || data.readUInt32LE(40) !== bytes) return false;
  if (!data.subarray(44).some(byte => byte !== 0)) return false;
  const id = createHash('sha256').update(data).digest('hex');
  clips.push({ id, wav });
  return id;
}

module.exports = { audioReference };
