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

createRoot(document.getElementById('root')!).render(<App />);
