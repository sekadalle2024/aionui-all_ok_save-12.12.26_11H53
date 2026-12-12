interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const dims =
    size === 'lg'
      ? 'h-10 w-10'
      : size === 'sm'
        ? 'h-6 w-6'
        : 'h-7 w-7';

  return (
    <img
      src="/assets/aistudio/logo_e4805bde.png"
      alt="Logo E-audit"
      className={`inline-block shrink-0 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15 ${dims} ${className}`.trim()}
    />
  );
}
