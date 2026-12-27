import { createRoot } from 'react-dom/client'
import Home from './Home'
import './home.css'
import { startTracking } from '../site/traffic'

// Reklam/kaynak sayımı ve hata bildirimi (yönetim panelindeki canlı izleme için).
startTracking(['ziyaret'])
createRoot(document.getElementById('root')!).render(<Home />)
