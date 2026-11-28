import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs font-semibold tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-300 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'border border-zinc-200/25 bg-zinc-100 text-[#08070B] hover:bg-zinc-200',
        primary: 'border border-[#3771F4] bg-[#2563EB] text-white hover:bg-[#1D4ED8]',
        destructive: 'border border-[#CD414B] bg-[#AE2630] text-white hover:bg-[#8D2028]',
        outline: 'border border-zinc-200/15 bg-white/[0.03] text-zinc-200 hover:bg-white/[0.08] hover:text-white',
        secondary: 'border border-zinc-700/80 bg-[#17161E] text-zinc-100 hover:bg-[#211F2C] hover:border-zinc-500/60',
        ghost: 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100',
        link: 'text-zinc-200 underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-md px-6',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
