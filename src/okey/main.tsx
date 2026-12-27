import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import { readyForPlay } from '../site/account'
import { startTracking } from '../site/traffic'

// Reklam/kaynak sayımı ve hata bildirimi (yönetim panelindeki canlı izleme için).
startTracking(['ziyaret', 'oyun'])

void readyForPlay().then(() => ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
))
