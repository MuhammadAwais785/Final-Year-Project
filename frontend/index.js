/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { startBackgroundSync } from './src/modules/m08_sync/backgroundSync';
import { name as appName } from './app.json';

AppRegistry.registerComponent(appName, () => App);
AppRegistry.registerComponent('SilentSync', () => () => null);
startBackgroundSync();
