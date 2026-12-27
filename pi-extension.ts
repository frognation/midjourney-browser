// Installed as ~/.pi/agent/extensions/mj-browser.ts. Does not start a server on load.
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {ExtensionAPI} from '@earendil-works/pi-coding-agent';

export default function midjourneyBrowser(pi: ExtensionAPI) {
  const bridge = join(homedir(), '.local', 'share', 'mj-browser', 'pi-adapter.cjs');
  const localRequire = createRequire(bridge);
  localRequire(bridge)(pi);
}
