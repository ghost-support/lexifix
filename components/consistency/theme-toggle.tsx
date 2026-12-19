'use client'

import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'

const themes = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const

type Theme = (typeof themes)[number]['value']

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('system')

  useEffect(() => {
    const classes = document.documentElement.classList
    if (classes.contains('dark')) setTheme('dark')
    if (classes.contains('light')) setTheme('light')
  }, [])

  function selectTheme(next: Theme) {
    const classes = document.documentElement.classList
    // Without an override the CSS media query follows live OS changes.
    classes.remove('light', 'dark')
    if (next !== 'system') classes.add(next)
    setTheme(next)
    try {
      if (next === 'system') localStorage.removeItem('lexifix-theme')
      else localStorage.setItem('lexifix-theme', next)
    } catch {
      // The current tab still works when storage is unavailable.
    }
  }

  return (
    <div role="group" aria-label="Theme" className="flex shrink-0 gap-1 rounded-xl border bg-card p-1">
      {themes.map(({ value, label, icon: Icon }) => (
        <Button
          key={value}
          type="button"
          variant={theme === value ? 'default' : 'ghost'}
          size="sm"
          className="px-2"
          aria-label={label}
          title={value === 'system' ? 'Follow system theme' : label + ' mode'}
          aria-pressed={theme === value}
          onClick={() => selectTheme(value)}
        >
          <Icon aria-hidden="true" />
          <span className="hidden sm:inline">{label}</span>
        </Button>
      ))}
    </div>
  )
}
