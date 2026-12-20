import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { runOneTimeFreshReset } from './utils/storage';
import './index.css';

runOneTimeFreshReset();

createRoot(document.getElementById('root')!).render(<App />);
