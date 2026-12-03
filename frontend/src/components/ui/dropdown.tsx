import * as Select from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'

export function Dropdown({ value, onChange, options, label, disabled, limitVisible }: {
  value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; label: string; disabled?: boolean; limitVisible?: boolean
}) {
  return <Select.Root value={value || '__empty'} onValueChange={next => onChange(next === '__empty' ? '' : next)} disabled={disabled}>
    <Select.Trigger type="button" className="select-trigger" aria-label={label}>
      <Select.Value placeholder={label} /><Select.Icon asChild><ChevronDown /></Select.Icon>
    </Select.Trigger>
    <Select.Portal><Select.Content className={limitVisible ? 'select-menu select-menu-limited' : 'select-menu'} position="popper" sideOffset={7} collisionPadding={10}>
      {!limitVisible && <Select.ScrollUpButton className="select-scroll"><ChevronUp /></Select.ScrollUpButton>}
      <Select.Viewport>{options.map(item => <Select.Item key={item.value} value={item.value || '__empty'} className="select-option">
        <Select.ItemText>{item.label}</Select.ItemText><Select.ItemIndicator><Check /></Select.ItemIndicator>
      </Select.Item>)}</Select.Viewport>
      {!limitVisible && <Select.ScrollDownButton className="select-scroll"><ChevronDown /></Select.ScrollDownButton>}
    </Select.Content></Select.Portal>
  </Select.Root>
}
