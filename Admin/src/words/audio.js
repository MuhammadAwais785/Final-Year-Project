function pcmWave(samples) {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2))
  function label(offset, text) {
    for (let i = 0; i < text.length; i++) data.setUint8(offset + i, text.charCodeAt(i))
  }
  label(0, 'RIFF')
  data.setUint32(4, data.byteLength - 8, true)
  label(8, 'WAVEfmt ')
  data.setUint32(16, 16, true)
  data.setUint16(20, 1, true)
  data.setUint16(22, 1, true)
  data.setUint32(24, 16000, true)
  data.setUint32(28, 32000, true)
  data.setUint16(32, 2, true)
  data.setUint16(34, 16, true)
  label(36, 'data')
  data.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true))
  let binary = ''
  const bytes = new Uint8Array(data.buffer)
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return 'data:audio/wav;base64,' + btoa(binary)
}

export async function prepareAudio(file) {
  if (!file || file.size > 4 * 1024 * 1024 || !/\.(mp3|wav)$/i.test(file.name)) throw new Error('invalidAudio')
  const bytes = await file.arrayBuffer()
  const header = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 12))
  const start = String.fromCharCode(...header)
  const wav = start.startsWith('RIFF') && start.endsWith('WAVE')
  const mp3 = start.startsWith('ID3') || (header[0] === 255 && (header[1] & 0xe6) === 0xe2)
  if (/\.wav$/i.test(file.name) ? !wav : !mp3) throw new Error('invalidAudio')
  const context = new OfflineAudioContext(1, 1, 16000)
  const buffer = await context.decodeAudioData(bytes)
  if (buffer.duration < 0.1 || buffer.duration > 10 || buffer.numberOfChannels > 2) throw new Error('invalidAudio')
  const mono = buffer.getChannelData(0)
  if (buffer.numberOfChannels === 2) {
    const other = buffer.getChannelData(1)
    for (let i = 0; i < mono.length; i++) mono[i] = (mono[i] + other[i]) / 2
  }
  if (!mono.some(sample => Math.abs(sample) > 0.0001)) throw new Error('invalidAudio')
  return pcmWave(mono)
}
