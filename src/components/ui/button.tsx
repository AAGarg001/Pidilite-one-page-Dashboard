import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva('button', {
  variants: {
    variant: { outline: '', primary: 'primary' },
  },
  defaultVariants: { variant: 'outline' },
})

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, asChild = false, type = 'button', ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button'
  return <Component
    data-slot="button"
    className={twMerge(clsx(buttonVariants({ variant }), className))}
    {...(asChild ? {} : { type })}
    {...props}
  />
}
