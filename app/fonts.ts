import localFont from 'next/font/local'

// All of them are open fonts, cut down to the letters and widths the site uses. See app/fonts/CREDITS.md.
// The name of the paper, and the figures on the pictures it shares.
export const headline = localFont({ src: './fonts/headline.woff2', variable: '--f-headline', weight: '600 900', display: 'swap', declarations: [{ prop: 'font-stretch', value: '50% 62.5%' }], adjustFontFallback: false })
// Headlines: the text face as its designer drew it for large sizes. One weight, so nothing on a page can shout.
export const display = localFont({ src: './fonts/display.woff2', variable: '--f-display', weight: '600', display: 'swap', adjustFontFallback: 'Times New Roman' })
export const text = localFont({ src: [{ path: './fonts/text.woff2', weight: '400 700', style: 'normal' }, { path: './fonts/text-italic.woff2', weight: '400 600', style: 'italic' }], variable: '--f-text', display: 'swap', adjustFontFallback: 'Times New Roman', preload: false })
export const franklin = localFont({ src: './fonts/franklin.woff2', variable: '--f-franklin', weight: '400 800', display: 'swap', adjustFontFallback: 'Arial' })
// The headline face for the Latin letters and figures inside a Chinese line. Its quotation marks are left out, because Chinese ones are wider.
export const figures = localFont({ src: './fonts/display.woff2', variable: '--f-figures', weight: '600', display: 'swap', preload: false, adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+24-25, U+2B-39, U+41-5A, U+61-7A, U+A2' }] })
export const fonts = [headline, display, text, franklin, figures].map(f => f.variable).join(' ')
