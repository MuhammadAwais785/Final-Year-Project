import React from 'react';
import { BackHandler, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ChildProfileProvider, useChildProfile } from '../src/context/ChildProfileContext';
import HomeScreen from '../src/modules/m01_onboarding/HomeScreen';

let mockProfiles = [];
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ profiles: mockProfiles }) }));

const ALI = { _id: 'c1', name: 'Ali', language: 'en', totalStars: 99 };
const SARA = { _id: 'c2', name: 'سارہ', language: 'ur' };
const { act } = ReactTestRenderer;
let tree;
let active;
function Active() { active = useChildProfile().child; return null; }
const mount = (props) => act(() => { tree = ReactTestRenderer.create(<ChildProfileProvider><Active /><HomeScreen {...props} /></ChildProfileProvider>); });
const press = (testID) => act(() => tree.root.findByProps({ testID }).props.onPress());
const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const has = (testID) => tree.root.findAllByProps({ testID }).length > 0;
afterEach(() => { act(() => tree.unmount()); jest.restoreAllMocks(); });

test('two children: asks who is playing, then opens Child Mode for the chosen one', () => {
  mockProfiles = [ALI, SARA];
  const onChildMode = jest.fn();
  mount({ onChildMode });
  press('child-mode');
  expect(onChildMode).not.toHaveBeenCalled();
  expect(texts()).toEqual(expect.arrayContaining(['Who is playing?', 'Ali', 'English', 'سارہ', 'اردو']));
  expect(texts().join(' ')).not.toMatch(/99|★/); // no progress beside a sibling (BR-19)
  press('pick-c2');
  expect(active).toEqual(SARA);
  expect(onChildMode).toHaveBeenCalledTimes(1);
  expect(has('child-mode')).toBe(true); // coming back shows Home, not the picker
});

test.each([[[ALI]], [[]]])('one child or none goes straight to Child Mode', (profiles) => {
  mockProfiles = profiles;
  const onChildMode = jest.fn();
  mount({ onChildMode });
  press('child-mode');
  expect(onChildMode).toHaveBeenCalledTimes(1);
  expect(has('pick-c1')).toBe(false);
});

test('phone back and the Urdu title: closes the picker without choosing', () => {
  mockProfiles = [ALI, SARA];
  let back;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, fn) => { back = fn; return { remove: jest.fn() }; });
  mount({ language: 'ur' });
  press('child-mode');
  expect(texts()).toContain('کون کھیلے گا؟');
  act(() => { expect(back()).toBe(true); });
  expect(has('child-mode')).toBe(true);
  // Cancelling the picker leaves the account's initial selection unchanged.
  expect(active).toEqual(ALI);
});
