import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { readyForPlay } from '../site/account'
void readyForPlay().then(() => createRoot(document.getElementById('root')!).render(<App />))
