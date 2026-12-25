import { useEffect } from 'react'
import './examProtection.css'

export function useExamProtection() {
  useEffect(() => {
    function protect(event: Event) {
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) return
      if (target instanceof Element && target.closest('[data-exam]')) {
        event.preventDefault()
        return
      }
      // A selection can start outside the question (e.g. Select All).
      if (event.type === 'copy' || event.type === 'cut') {
        const selection = window.getSelection()
        if (selection && !selection.isCollapsed) {
          for (const node of document.querySelectorAll('[data-exam]')) {
            if (selection.containsNode(node, true)) event.preventDefault()
          }
        }
      }
    }
    const events = ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']
    events.forEach(type => document.addEventListener(type, protect, true))
    return () => events.forEach(type => document.removeEventListener(type, protect, true))
  }, [])
}
