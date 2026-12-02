/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renders correctly', async () => {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(React.createElement(App));
  });
  // Unmount so no navigation or animation timer outlives the test (worker must exit cleanly).
  await ReactTestRenderer.act(async () => tree.unmount());
});
