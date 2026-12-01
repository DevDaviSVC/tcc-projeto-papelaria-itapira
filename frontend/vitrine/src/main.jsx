import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

const dataElement = document.getElementById('initial-catalog');
const initialData = dataElement ? JSON.parse(dataElement.textContent) : undefined;
const app = <StrictMode><BrowserRouter><App initialData={initialData} /></BrowserRouter></StrictMode>;
const root = document.getElementById('root');
const matchesPrerender = !window.location.search && root.dataset.renderedPath === window.location.pathname.replace(/\/$/, '');
if (root.hasChildNodes() && (initialData || matchesPrerender)) hydrateRoot(root, app);
else createRoot(root).render(app);
