import localFont from 'next/font/local'

// All three are open fonts, cut down to the letters and widths the site uses. See app/fonts/CREDITS.md.
export const headline = localFont({ src: './fonts/headline.woff2', variable: '--f-headline', weight: '600 900', display: 'swap', declarations: [{ prop: 'font-stretch', value: '50% 62.5%' }], adjustFontFallback: false })
export const text = localFont({ src: [{ path: './fonts/text.woff2', weight: '400 700', style: 'normal' }, { path: './fonts/text-italic.woff2', weight: '400 600', style: 'italic' }], variable: '--f-text', display: 'swap', adjustFontFallback: 'Times New Roman', preload: false })
export const franklin = localFont({ src: './fonts/franklin.woff2', variable: '--f-franklin', weight: '400 800', display: 'swap', adjustFontFallback: 'Arial' })
export const fonts = `${headline.variable} ${text.variable} ${franklin.variable}`
