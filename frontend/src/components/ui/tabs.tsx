"use client"

import { useId, useState, type ReactNode } from 'react'
import * as ToggleGroup from '@radix-ui/react-toggle-group'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

type Tab<T extends string = string> = {
  title: string
  value: T
  content?: ReactNode
}

export function Tabs<T extends string>({
  tabs, value, onValueChange, label, containerClassName, activeTabClassName, tabClassName, contentClassName,
}: {
  tabs: readonly Tab<T>[]
  value?: T
  onValueChange?: (value: T) => void
  label?: string
  containerClassName?: string
  activeTabClassName?: string
  tabClassName?: string
  contentClassName?: string
}) {
  const id = useId()
  const reduced = useReducedMotion()
  const [selected, setSelected] = useState(tabs[0]?.value)
  const [hovering, setHovering] = useState(false)
  const active = tabs.find(tab => tab.value === (value ?? selected)) ?? tabs[0]
  if (!active) return null

  const orderedTabs = [active, ...tabs.filter(tab => tab !== active)]
  return <LayoutGroup id={id}>
    <ToggleGroup.Root
      type="single" value={active.value} aria-label={label}
      onValueChange={next => {
        const tab = tabs.find(item => item.value === next)
        if (!tab) return
        setSelected(tab.value)
        onValueChange?.(tab.value)
      }}
      className={cn('flex flex-row items-center justify-start [perspective:1000px] relative overflow-auto sm:overflow-visible no-visible-scrollbar max-w-full w-full', containerClassName)}
    >
      {tabs.map(tab => <ToggleGroup.Item
        key={tab.value} value={tab.value}
        onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}
        className={cn('relative px-4 py-2 rounded-full', tabClassName)}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {active === tab && <motion.div
          aria-hidden="true" layoutId={reduced ? undefined : 'clickedbutton'}
          transition={{ type: 'spring', bounce: 0.3, duration: 0.6 }}
          className={cn('absolute inset-0 bg-gray-200 dark:bg-zinc-800 rounded-full', activeTabClassName)}
        />}
        <span className="relative block text-black dark:text-white">{tab.title}</span>
      </ToggleGroup.Item>)}
    </ToggleGroup.Root>
    {tabs.some(tab => tab.content != null) && <FadeInDiv
      tabs={orderedTabs} active={active} key={active.value} hovering={hovering}
      className={cn('mt-32', contentClassName)}
    />}
  </LayoutGroup>
}

export function FadeInDiv({ className, tabs, active, hovering }: {
  className?: string
  tabs: readonly Tab[]
  active: Tab
  hovering?: boolean
}) {
  const reduced = useReducedMotion()
  return <div className="relative w-full h-full">
    {tabs.map((tab, index) => <motion.div
      key={tab.value} layoutId={reduced ? undefined : tab.value}
      style={{
        scale: 1 - index * 0.1,
        top: hovering && !reduced ? index * -50 : 0,
        zIndex: -index,
        opacity: index < 3 ? 1 - index * 0.1 : 0,
      }}
      animate={{ y: tab.value === active.value && !reduced ? [0, 40, 0] : 0 }}
      className={cn('w-full h-full absolute top-0 left-0', className)}
    >
      {tab.content}
    </motion.div>)}
  </div>
}
