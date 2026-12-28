import '@fontsource/bruno-ace-sc';
import '@fontsource-variable/outfit';
import './styles/base.css';

import { createApp } from './app';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const uiRoot = document.querySelector<HTMLElement>('#ui');
if (!canvas || !uiRoot) {
  throw new Error('The page has no #stage canvas or no #ui element.');
}

createApp(canvas, uiRoot);
