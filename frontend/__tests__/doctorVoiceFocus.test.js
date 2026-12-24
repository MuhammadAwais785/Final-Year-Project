import React from 'react';
import { NavigationContext } from '@react-navigation/native';
import ReactTestRenderer from 'react-test-renderer';
import { useDoctorLine } from '../src/modules/m02_avatar/useDoctorVoice';

const { act } = ReactTestRenderer;
function fakeNavigation(focused) {
  const on = { focus: new Set(), blur: new Set() };
  return {
    isFocused: () => focused,
    addListener: (name, fn) => { on[name].add(fn); return () => on[name].delete(fn); },
    set: (next) => act(async () => { focused = next; on[next ? 'focus' : 'blur'].forEach((fn) => fn()); }),
  };
}
const voice = () => ({ speakLine: jest.fn(async () => {}), stopSpeaking: jest.fn(async () => {}) });
let tree;
let line;
function Screen({ text, v }) { line = useDoctorLine(text, 'en', { voice: v }); return null; }
const show = (nav, text, v) => act(async () => {
  const ui = <NavigationContext.Provider value={nav}><Screen text={text} v={v} /></NavigationContext.Provider>;
  if (tree) tree.update(ui); else tree = ReactTestRenderer.create(ui);
});
const said = (v) => v.speakLine.mock.calls.map((c) => c[0]);
afterEach(() => { act(() => tree.unmount()); tree = null; });

test('changing the child in the Parent Portal never makes the screen behind it speak', async () => {
  const nav = fakeNavigation(true);
  const v = voice();
  await show(nav, 'Hello Ali!', v);
  expect(said(v)).toEqual(['Hello Ali!']);
  await nav.set(false); // the parent leaves Child Mode; the child home stays mounted behind
  await show(nav, 'Hello Sara!', v);
  await act(async () => { line.replay(); });
  expect(said(v)).toEqual(['Hello Ali!']);
  await nav.set(true); // Child Mode is opened: now the new child is greeted
  expect(said(v)).toEqual(['Hello Ali!', 'Hello Sara!']);
});

test('coming back from a game does not repeat the greeting, but the speaker button does', async () => {
  const nav = fakeNavigation(true);
  const v = voice();
  await show(nav, 'Hello Ali!', v);
  await nav.set(false);
  await nav.set(true);
  expect(said(v)).toEqual(['Hello Ali!']);
  await act(async () => { line.replay(); });
  expect(said(v)).toHaveLength(2);
});
