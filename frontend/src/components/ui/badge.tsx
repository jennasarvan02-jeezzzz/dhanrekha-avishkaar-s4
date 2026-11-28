import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-zinc-400/40',
  {
    variants: {
      variant: {
        default: 'border-zinc-200/20 bg-zinc-100/10 text-zinc-100',
        secondary: 'border-zinc-700/70 bg-zinc-900/90 text-zinc-300',
        destructive: 'border-[#572732] bg-[#2A141D] text-[#FFA0A6]',
        emerald: 'border-[#23483B] bg-[#11251F] text-[#77D9AF]',
        amber: 'border-[#544125] bg-[#2A2114] text-[#F5CA78]',
        outline: 'border-zinc-700/80 bg-transparent text-zinc-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
