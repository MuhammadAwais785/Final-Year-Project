import { createAttentionController } from '../src/modules/m02_avatar/attentionController';
import { createAttentionSession } from '../src/modules/m02_avatar/attentionSession';
import { POSES } from '../src/modules/m02_avatar/doctorMotion';

function setup() {
  let finish;
  const voice = {
    inFront: true, speaking: false, stop: jest.fn(),
    say: jest.fn(() => new Promise((resolve) => { finish = resolve; })),
  };
  const game = {
    childId: 'one', receptive: true, voice, canSpeak: () => true,
    canPause: () => true, onPause: jest.fn(), onCue: jest.fn(),
  };
  const setGesture = jest.fn();
  const setInviting = jest.fn();
  const session = createAttentionSession({
    controller: createAttentionController(900), childId: 'one',
    line: 'Hello', personalized: false, getGame: () => game, setGesture, setInviting,
  });
  const away = (end = 2500) => {
    for (let at = 0; at <= end; at += 250) session.onSample(35, at);
  };
  return { session, game, voice, setGesture, setInviting, away, finish: () => finish() };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('closing a camera session cancels its own invitation even after switching profiles', async () => {
  const { session, game, voice, setGesture, setInviting, away, finish } = setup();
  away();
  expect(setGesture).toHaveBeenLastCalledWith('attention');
  const { isActive } = voice.say.mock.calls[0][1];
  expect(isActive()).toBe(true);
  setGesture.mockClear();
  setInviting.mockClear();
  const other = { stop: jest.fn() };
  game.childId = 'two';
  game.voice = other;
  expect(isActive()).toBe(false);
  session.close();
  session.close();
  session.interrupt();
  await finish();
  await jest.advanceTimersByTimeAsync(POSES.attention.ms);
  expect(voice.stop).toHaveBeenCalledTimes(1);
  expect(other.stop).not.toHaveBeenCalled();
  expect(setGesture).not.toHaveBeenCalled();
  expect(setInviting).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});

test('a silent wave can pause the game only at a safe point and cannot speak after dismissal', () => {
  const { session, game, voice, away, setGesture } = setup();
  game.canSpeak = () => false;
  game.canPause = () => false;
  away(12000);
  expect(game.onCue).toHaveBeenCalledTimes(1);
  expect(game.onPause).not.toHaveBeenCalled();
  session.dismiss();
  game.canSpeak = () => true;
  game.canPause = () => true;
  session.onSample(35, 12250);
  expect(voice.say).not.toHaveBeenCalled();
  expect(game.onPause).toHaveBeenCalledTimes(1);
  expect(setGesture).toHaveBeenLastCalledWith(null);
  session.close();
});
