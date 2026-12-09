import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { BackNavProvider } from './lib/backNavigation';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <BackNavProvider>
    <App />
  </BackNavProvider>
);
