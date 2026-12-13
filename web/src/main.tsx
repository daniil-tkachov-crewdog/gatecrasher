import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@gatecrasher/design/styles.css';
import './app/app.css';
import './app/site.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
