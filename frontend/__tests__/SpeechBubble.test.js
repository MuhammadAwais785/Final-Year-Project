import React from 'react';
import { StyleSheet, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import SpeechBubble, { isLongLine } from '../src/components/SpeechBubble';

const LONG = 'یہ کچھ اور ہے۔ یہ گرمیوں کا میٹھا پھل ہے۔';
const render = (props) => {
  let tree;
  ReactTestRenderer.act(() => { tree = ReactTestRenderer.create(<SpeechBubble language="ur" variant="childTitle" onReplay={() => {}} {...props} />); });
  return tree.root;
};
const icons = (root) => root.findAll((n) => n.props.testID === 'bubble-icons' && typeof n.type === 'string');
const line = (root, text) => StyleSheet.flatten(root.findAllByType(Text).find((t) => t.props.children === text).props.style);

test('a long hint is a paragraph: full-width text with the lamp and speaker under it', () => {
  const root = render({ text: LONG, tone: 'hint' });
  expect(isLongLine(LONG)).toBe(true);
  expect(icons(root)).toHaveLength(1);
  expect(line(root, LONG).flexShrink).toBe(0);
  expect(root.findAllByProps({ accessibilityLabel: 'دوبارہ سنیں' }).length).toBeGreaterThan(0);
});

test('a short line keeps the icons beside it', () => {
  const root = render({ text: 'یہ کیا ہے؟' });
  expect(icons(root)).toHaveLength(0);
  expect(line(root, 'یہ کیا ہے؟').flexShrink).toBe(1);
});
