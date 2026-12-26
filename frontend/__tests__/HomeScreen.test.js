import React from 'react';
import { StyleSheet, Text, useWindowDimensions } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import HomeScreen from '../src/modules/m01_onboarding/HomeScreen';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }));

beforeEach(() => {
  useWindowDimensions.mockReturnValue({ width: 360, height: 800, fontScale: 1 });
});

function render(props = {}) {
  let tree;
  ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<HomeScreen {...props} />);
  });
  const root = tree.root;
  const press = (testID) => ReactTestRenderer.act(() => root.findByProps({ testID }).props.onPress());
  const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  return { root, press, texts };
}

describe('HomeScreen (UI-1)', () => {
  test('shows both entry points in English only', () => {
    const { texts } = render();
    ['Child Mode', 'Parent Portal', 'Silent Screen']
      .forEach((t) => expect(texts()).toContain(t));
    ['بچوں کا موڈ', 'والدین کا پورٹل', 'سائلنٹ اسکرین سنڈروم'].forEach((t) => expect(texts()).not.toContain(t));
  });

  test('Start opens Child Mode and Open opens the Parent Portal', () => {
    const onChildMode = jest.fn();
    const onParentPortal = jest.fn();
    const { press } = render({ onChildMode, onParentPortal });
    press('child-mode');
    press('parent-portal');
    expect(onChildMode).toHaveBeenCalledTimes(1);
    expect(onParentPortal).toHaveBeenCalledTimes(1);
  });

  test('Child Mode is disabled with a hint until a child profile exists', () => {
    const { root, texts } = render({ childModeAvailable: false });
    expect(root.findByProps({ testID: 'child-mode' }).props.disabled).toBe(true);
    expect(texts()).toContain('Add a child in the Parent Portal first.');
    expect(root.findByProps({ testID: 'parent-portal' }).props.disabled).toBeFalsy();
    expect(texts()).not.toContain('Start');
    expect(root.findByProps({ testID: 'child-mode' }).props.accessibilityHint).toBe('Add a child in the Parent Portal first.');
  });

  test('the whole card is one named action and its picture mirrors in Urdu', () => {
    const { root } = render({ language: 'ur' });
    for (const id of ['child-mode', 'parent-portal']) {
      const card = root.findByProps({ testID: id });
      expect(card.props.accessibilityRole).toBe('button');
      expect(card.props.accessibilityLabel).toMatch(/[؀-ۿ]/);
      const picture = card.findByProps({ testID: `${id}-art` });
      expect(picture.props.accessible).toBe(false);
      expect(StyleSheet.flatten(picture.props.style).transform).toEqual([{ scaleX: -1 }]);
    }
  });

  test('large text on a narrow phone moves above the illustration', () => {
    useWindowDimensions.mockReturnValue({ width: 320, height: 600, fontScale: 1.5 });
    const { root } = render();
    const title = root.findAllByType(Text).find((n) => n.props.children === 'Child Mode');
    const copy = StyleSheet.flatten(title.parent.props.style);
    expect(copy.width).toBe('100%');
    expect(copy.paddingBottom).toBeGreaterThan(150);
  });

  test('the language toggle marks the current language and reports a change', () => {
    const onLanguageChange = jest.fn();
    const { root, press } = render({ language: 'en', onLanguageChange });
    expect(root.findByProps({ testID: 'lang-en' }).props.accessibilityState).toEqual({ selected: true });
    expect(root.findByProps({ testID: 'lang-ur' }).props.accessibilityState).toEqual({ selected: false });
    press('lang-ur');
    expect(onLanguageChange).toHaveBeenCalledWith('ur');
  });
});
