/** Straight quotes in the draft become printed ones. The words stay as they were. */
export const printed = (s: string) => /[\u4e00-\u9fff]/.test(s) ? s.replace(/"([^"\n]*)"/g, '“$1”') : s.replace(/(\p{L}|\d)'(?=\p{L}|\s|[.,;:!?)]|$)/gu, '$1’').replace(/(^|[\s([])'/g, '$1‘').replace(/(^|[\s([“‘—])"(?=\S)/g, '$1“').replace(/"/g, '”')
