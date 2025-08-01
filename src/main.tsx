import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import './inter.css' // Import Inter font CSS specifically
import './index.css' // Import regular CSS after font CSS
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
