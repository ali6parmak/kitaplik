import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/fraunces/index.css';
import '@fontsource-variable/fraunces/wght-italic.css';
import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/lora/600.css';
import '@fontsource/lora/600-italic.css';
import '@fontsource/lora/700.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/600.css';
import './styles.css';

import App from './App';
import { getLanguage, t } from './lib/i18n';
import { isLinuxTauriRuntime } from './lib/runtime';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error(t("Kök öğesi bulunamadı."));
document.documentElement.lang = getLanguage();

// WebKitGTK repaints large backdrop blurs and fixed backgrounds on every
// scroll/typing transaction. Keep the same layout and colours in the Linux
// desktop app while skipping those expensive composites.
if (isLinuxTauriRuntime()) {
  document.documentElement.dataset.webkitPerf = 'true';
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
