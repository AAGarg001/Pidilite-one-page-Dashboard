import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import logo from './assets/pidilite-official.jpg'

export const shouldPlayIntro = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion()
  const [visible, setVisible] = useState(shouldPlayIntro)
  useEffect(() => {
    if (!visible || reduced) return
    const finish = () => setVisible(false)
    const timer = window.setTimeout(finish, 2550)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') finish() }
    window.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(timer); window.removeEventListener('keydown', onKey) }
  }, [visible, reduced])
  return <AnimatePresence onExitComplete={onDone}>{visible && !reduced && <motion.div className="site-intro" initial={false}
    exit={{ y: '-105%', opacity: 0.94 }} transition={{ duration: 0.92, ease: [0.76, 0, 0.24, 1] }}>
    <motion.div className="intro-logo" initial={{ opacity: 0, y: 24, scale: 0.94, filter: 'blur(7px)' }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}>
      <img src={logo} alt="Pidilite" />
    </motion.div><span className="intro-progress" aria-hidden="true" />
  </motion.div>}</AnimatePresence>
}
