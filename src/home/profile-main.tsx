import { createRoot } from 'react-dom/client'
import ProfilePage from './ProfilePage'
import './home.css'
import { startTracking } from '../site/traffic'

startTracking(['ziyaret'])
createRoot(document.getElementById('root')!).render(<ProfilePage />)
