import React from 'react'
import { createRoot } from 'react-dom/client'
import WordLibrary from './words/WordLibrary.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <WordLibrary />
  </React.StrictMode>,
)
