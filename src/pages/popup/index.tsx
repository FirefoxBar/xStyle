import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Popup from './popup';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Popup />
    </StrictMode>,
  );
}
