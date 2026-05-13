import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

const RGBA_COLOR_PATTERN = /rgba?\(([^)]+)\)/i

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function withAlpha(color: string, alpha: number) {
  const match = color.match(RGBA_COLOR_PATTERN)
  if (!match) return color

  const channels = match[1].split(',').map((channel) => channel.trim())
  if (channels.length < 3) return color

  const clampedAlpha = Math.max(0, Math.min(alpha, 1))
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${clampedAlpha})`
}
