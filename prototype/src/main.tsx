import { createRoot } from 'react-dom/client';
import { setUpDeviceSwitch } from './stage.ts';
import { App } from './ui/App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Element #root fehlt');
createRoot(root).render(<App />);
setUpDeviceSwitch();
