import { createRoot } from 'react-dom/client'
import '@fontsource/space-mono/latin-400.css'
import '@fontsource/space-mono/latin-700.css'
import '@fontsource/workbench/latin-400.css'
import App from './App.tsx'
import './style.css'
createRoot(document.getElementById('root')!).render(<App />)
