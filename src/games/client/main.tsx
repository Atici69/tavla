import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { startTracking } from '../../site/traffic'

// Reklam/kaynak sayımı ve hata bildirimi (yönetim panelindeki canlı izleme için).
startTracking(['ziyaret', 'oyun'])

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
