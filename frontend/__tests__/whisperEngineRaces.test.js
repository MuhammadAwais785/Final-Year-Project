// M04: cancel while the mic prompt or the model load is still pending must never open the mic.
jest.mock('../src/utils/permissions', () => ({ requestMicrophone: jest.fn() }));

const { createWhisperRecognizer } = require('../src/modules/m04_speech_ai/whisperEngine');

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

function build({ mic, ctx }) {
  const stream = { start: jest.fn(), stop: jest.fn(async () => {}) };
  const transcribeData = jest.fn();
  const recognizer = createWhisperRecognizer({
    getContext: () => ctx.promise,
    audioStream: stream,
    checkMicrophone: () => mic.promise,
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  return { recognizer, stream, transcribeData };
}

test('cancel during the permission prompt: no_response, mic never opens', async () => {
  const mic = deferred();
  const ctx = deferred();
  const { recognizer, stream } = build({ mic, ctx });
  const promise = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
  recognizer.cancel();
  mic.resolve('granted');
  ctx.resolve({ transcribeData: jest.fn() });
  expect((await promise).status).toBe('no_response');
  await new Promise((r) => setTimeout(r, 0));
  expect(stream.start).not.toHaveBeenCalled();
});

test('cancel during model load: no_response, mic never opens', async () => {
  const mic = deferred();
  const ctx = deferred();
  const { recognizer, stream } = build({ mic, ctx });
  const promise = recognizer.recognize({ acceptedAnswers: ['cat'], language: 'en' });
  mic.resolve('granted');
  await new Promise((r) => setTimeout(r, 0));
  recognizer.cancel();
  ctx.resolve({ transcribeData: jest.fn() });
  expect((await promise).status).toBe('no_response');
  await new Promise((r) => setTimeout(r, 0));
  expect(stream.start).not.toHaveBeenCalled();
});
