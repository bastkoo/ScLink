import {QueryClientProvider} from '@tanstack/react-query'
import {client} from './queries'
import {restoreFeedback} from './feedback'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

restoreFeedback()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}><App /></QueryClientProvider>
  </StrictMode>,
)
