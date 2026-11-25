import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LocalViability } from './local/LocalViability'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname === '/viabilidad/local' ? <LocalViability /> : <App />}
  </StrictMode>,
)
