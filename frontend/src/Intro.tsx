import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import logo from './assets/pidilite-official.jpg'

export const shouldPlayIntro = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion()
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 2580)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <AnimatePresence onExitComplete={onDone}>
      {visible && <motion.div
        className="site-intro"
        initial={false}
        aria-hidden="true"
        exit={{ y: reduced ? 0 : '-105%', opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.42, ease: [0.76, 0, 0.24, 1] }}
      >
        <div className="intro-logo"><img src={logo} alt="" /></div>
        <span className="intro-progress" aria-hidden="true">
          <motion.span
            className="intro-progress-fill"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 2.58, ease: 'linear' }}
          />
        </span>
      </motion.div>}
    </AnimatePresence>
  )
}
