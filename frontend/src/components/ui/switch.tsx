import { useId } from 'react'
import * as ToggleGroup from '@radix-ui/react-toggle-group'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'

const thumbTransition = { type: 'spring', stiffness: 340, damping: 31 } as const

export function Switch<T extends string>({ options, value, onChange, name }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; name: string
}) {
  const id = useId()
  const reduced = useReducedMotion()
  return <LayoutGroup id={id}><ToggleGroup.Root className="segmented" type="single" value={value} aria-label={name} onValueChange={next => { if (next) onChange(next as T) }}>
    {options.map(option => <ToggleGroup.Item key={option.value} value={option.value}>{!reduced && option.value === value && <motion.span className="switch-thumb" layoutId="active-switch" transition={thumbTransition} />}<span className="switch-label">{option.label}</span></ToggleGroup.Item>)}
  </ToggleGroup.Root></LayoutGroup>
}
export const views = [{ value: 'both', label: 'Both' }, { value: 'plastic', label: 'Plastic' }, { value: 'recycled', label: 'Recycled' }] as const
