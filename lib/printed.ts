/** Straight quotes in the draft become printed ones. The words stay as they were. In Chinese, the space between a character and a Latin word is the browser's to draw (text-autospace), so none is typed, and Nvidia has one name. */
export const printed = (s: string) => /[\u4e00-\u9fff]/.test(s) ? s.replace(/"([^"\n]*)"/g, '“$1”').replace(/(?<![\w./:-])Nvidia(?![\w./-])/g, '英伟达').replace(/([\u4e00-\u9fff]) (?=[A-Za-z0-9$\u4e00-\u9fff])/g, '$1').replace(/([A-Za-z0-9%]) (?=[\u4e00-\u9fff])/g, '$1') : s.replace(/(\p{L}|\d)'(?=\p{L}|\s|[.,;:!?)]|$)/gu, '$1’').replace(/(^|[\s([])'/g, '$1‘').replace(/(^|[\s([“‘—])"(?=\S)/g, '$1“').replace(/"/g, '”')

/** The last part of an AI draft carries a label from our own prompt. The site prints it the way its front page does. */
export const relabelled = (body: string) => body.replace(/^(#{1,4}[ \t]+)(?:(The takeaway)|要点|总结|我的建议)[ \t]*(?=\r?$)/gim, (_, hash, en) => `${hash}${en ? 'What to watch' : '接下来看什么'}`)
