import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Specimen } from './Specimen.tsx'
import { themesFromSearch } from './themes.ts'
import './specimen.css'

// ?theme=light|dark|stage shows one theme. ?still freezes the meters' test signal (screenshots); reduced motion
// does the same.
const still = new URLSearchParams(location.search).has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Specimen themes={themesFromSearch(location.search)} still={still} />
  </StrictMode>,
)
