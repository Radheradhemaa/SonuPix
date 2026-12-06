import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// MediaPipe's Emscripten runtime writes benign TFLite "INFO:" initialization notices to stderr (console.error)
const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const first = typeof args[0] === 'string' ? args[0] : '';
  if (/^INFO:\s*(Created TensorFlow Lite|Initialized TensorFlow Lite)/.test(first)) {
    console.info(...args);
    return;
  }
  originalConsoleError(...args);
};

// Dynamically resolve canonical & social card URLs to the active origin/path
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  const logoAbsUrl = `${window.location.origin}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png`;
  let canonicalEl = document.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', canonicalUrl);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl);
  document.querySelector('meta[property="og:image"]')?.setAttribute('content', logoAbsUrl);
  document.querySelector('meta[name="twitter:image"]')?.setAttribute('content', logoAbsUrl);
}

createRoot(document.getElementById('root')!).render(<App />);
