import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

const c = (v: string) => `rgb(var(${v}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('--bg'),
        surface: { DEFAULT: c('--surface'), 2: c('--surface-2') },
        border: c('--border'),
        fg: { DEFAULT: c('--fg'), muted: c('--fg-muted'), subtle: c('--fg-subtle') },
        brand: { DEFAULT: c('--brand'), fg: c('--brand-fg'), weak: c('--brand-weak') },
        success: c('--success'),
        warning: c('--warning'),
        danger: c('--danger'),
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow)',
        lg: 'var(--shadow-lg)',
      },
      borderRadius: { xl: '0.75rem', '2xl': '1rem' },
      fontFamily: {
        // Geist, self-hosted via next/font. The fallbacks matter for the first
        // paint and for anything the font file lacks.
        sans: ['var(--font-geist-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [
    /**
     * `touch:` — a finger is driving, as opposed to a mouse.
     *
     * Hit targets are a property of the pointer, not of the screen: a narrow
     * window on a desktop still has a precise cursor, and a tablet in landscape
     * is wider than a laptop but still gets poked. `md:` would get both of
     * those wrong, so the touch sizing hangs off `(pointer: coarse)` instead.
     */
    plugin(({ addVariant }) => {
      addVariant('touch', '@media (pointer: coarse)');
    }),
  ],
} satisfies Config;
