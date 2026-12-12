import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Specimen } from './Specimen.tsx'
import { themesFromSearch } from './themes.ts'
import './specimen.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Specimen themes={themesFromSearch(location.search)} />
  </StrictMode>,
)
