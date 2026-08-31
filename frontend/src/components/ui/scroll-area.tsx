import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

// Plain overflow scrolling stands in for Radix ScrollArea.
export const ScrollArea = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div ref={ref} className={cn('overflow-y-auto', className)} {...props}>
      {children}
    </div>
  )
);
ScrollArea.displayName = 'ScrollArea';
