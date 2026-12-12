import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }

export const inputCls = 'mt-1 min-h-11 w-full rounded-lg border border-line-strong bg-white px-3';
