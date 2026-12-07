import type { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  size?: 'md' | 'lg';
}

export function Button({ variant = 'default', size = 'md', className = '', type = 'button', ...rest }: ButtonProps) {
  const cls = ['gc-btn', variant !== 'default' && `gc-btn--${variant}`, size === 'lg' && 'gc-btn--lg', className].filter(Boolean).join(' ');
  return <button type={type} className={cls} {...rest} />;
}
