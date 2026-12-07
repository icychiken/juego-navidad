import { StrictMode } from 'react';
import { BRAND } from './config/edition';
document.title = BRAND;
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
