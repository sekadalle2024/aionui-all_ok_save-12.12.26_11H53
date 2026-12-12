import { createRoot } from 'react-dom/client';
import * as XLSX from 'xlsx';
import App from './App.tsx';
import './index.css';

(window as unknown as { XLSX?: typeof XLSX }).XLSX = XLSX;

createRoot(document.getElementById('root')!).render(<App />);
