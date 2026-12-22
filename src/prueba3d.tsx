import { createRoot } from 'react-dom/client';
import './styles.css';
import Race3Demo from './screens/demo/Race3Demo';

/** Stand-alone page to try the 3D race against the current one; not part of the published game. */
createRoot(document.getElementById('root')!).render(<Race3Demo />);
