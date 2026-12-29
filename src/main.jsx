import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthProvider.jsx'
import { AvisosProvider } from './context/AvisosProvider.jsx'
import { vigilarVersion } from './services/version.js'

// Registra el service worker y busca versiones nuevas de la app.
vigilarVersion()

// Punto de entrada: monta React dentro del <div id="root"> de index.html.
// BrowserRouter habilita la navegación entre pantallas sin recargar la página.
// AuthProvider comparte la sesión con toda la app.
// AvisosProvider muestra los avisos flotantes en cualquier pantalla.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AvisosProvider>
          <App />
        </AvisosProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
