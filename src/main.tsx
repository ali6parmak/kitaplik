import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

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

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Kök öğesi bulunamadı.');

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
