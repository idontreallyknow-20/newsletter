// Every line the public pages say, in both languages. Kept together so the
// Chinese edition can never fall behind the English one.
export type Lang = 'en' | 'zh'

const en = {
  skip: 'Skip to the page',
  nav: { today: 'Today', archive: 'Archive', words: 'Words', about: 'About', subscribe: 'Subscribe', other: '中文' },
  title: 'The economy and AI, explained by 7 AM',
  find: { button: 'Search', label: 'Search every issue, word and number', hint: 'A company or a word', issues: 'Issues', words: 'Words', latest: 'The latest', none: 'Nothing matches that.', all: 'Open the archive', close: 'Close', keys: 'Press / to open this from any page.', fail: 'The list didn’t load. Try the archive.' },
  listen: { play: 'Listen', pause: 'Pause', resume: 'Resume', stop: 'Stop', speed: 'Speed', now: 'Reading aloud', left: (m: number) => `about ${m} min` },
  deck: 'One story a morning, in plain words, with every source named.',
  toIssue: 'Skip to today’s issue',
  toLatest: 'Skip to the latest issue',
  clock: {
    start: 'It’s still dark. Today’s story gets written, with every source named.',
    preview: 'The finished issue goes to Joseph. He has until 7:00 to stop it.',
    out: 'The issue lands, in English and Chinese.',
    sunrise: 'The sun comes up over Toronto.',
  },
  form: {
    label: 'Email address', placeholder: 'Your email', button: 'Subscribe', sending: 'Adding you',
    done: 'You’re on the list', daily: 'Daily', weekly: 'Weekly', how: 'How often', edition: 'Chinese edition', editionShort: '中文版',
    empty: 'Type your email address first.', bad: 'That address doesn’t look right. Check for a missing letter.',
    slow: 'Too many tries from here. Wait a minute, then press it again.', fail: 'That didn’t go through. Your address is still in the box, so press it again.', offline: 'You look offline. Your address is still in the box.',
    didYouMean: 'Did you mean', note: 'Free. One click to leave.', privacy: 'Privacy',
    okTitle: 'You’re on the list.', okBody: 'Issues land around 7:00 AM Toronto time. A welcome email is on its way. If it goes to spam, move it out once and the rest will follow.',
    confirmTitle: 'One more step.', confirmBody: 'We sent you an email with a confirm button. Nothing is sent to you until you press it.',
    okLink: 'Read the last issue while you wait',
  },
  front: { raw: 'The draft, as typed', kicker: 'The latest issue', read: 'Read the issue', numbers: 'The week in numbers', quote: 'They said it', words: 'Words worth knowing', allWords: 'All the words', watch: 'What to watch', briefs: 'Earlier issues', from: 'From', noDaily: 'The latest long read' },
  run: {
    title: 'Every issue, and every miss', body: (n: number, miss: number) => miss ? `${n} daily issues so far. ${miss} mornings with no issue. The gaps stay on the calendar.` : `${n} daily issues so far, and no gaps yet.`,
    missed: 'No issue', today: 'Today', next: 'Next issue due', all: 'Search the archive', long: 'Long read',
  },
  long: { title: 'The long reads', body: 'Eight weeks, eight questions worth a whole morning. Each one starts from a number.', read: 'Read', min: 'min' },
  editions: { title: 'One issue, two languages', body: 'The Chinese edition carries the whole issue, not a summary. Drag the line.', slider: 'Move the line between English and Chinese', readEn: 'Read it in English', readZh: '读中文版' },
  who: {
    title: 'Who runs this',
    body: ['Daily Brief is run by Joseph Leung in Ontario. He sets the rules it’s written by, and he gets every issue before you do.', 'Some issues he writes himself. Others AI drafts overnight from reported news. The line under each headline says which, and either way every fact names its source. If something is wrong, reply to the email. It gets fixed on the site.'],
    link: 'More about Joseph', portrait: 'Joseph Leung, in profile', site: 'His other work',
  },
  close: { title: 'Tomorrow, 7:00', body: 'The next issue is written while you sleep.' },
  foot: { made: 'Made by Joseph Leung', feed: 'RSS feed', privacy: 'Privacy', prefs: 'Email preferences', archive: 'Archive', about: 'About', words: 'Words', line: 'Written in the dark, read over breakfast.' },
  issue: {
    daily: 'Daily issue', long: 'Long read', by: 'Drafted overnight with AI, previewed to Joseph Leung, sent at 7.', byLong: 'By Joseph Leung', byTranslated: 'By Joseph Leung, translated with AI', minutes: (n: number) => `${n} min read`, keep: 'Keep', kept: 'Kept', keepHint: 'Kept on this device only',
    share: 'Share', copy: 'Copy link', copied: 'Copied', email: 'Email it', native: 'More ways', older: 'Older', newer: 'Newer', other: '读中文版', otherLong: 'Read it in Chinese', inThis: 'In this issue', figure: 'The figure', wrong: 'Spotted a mistake?', wrongBody: 'Reply to any issue and it gets fixed here.',
    end: 'That’s the issue. The next one lands at 7:00.',
  },
  archive: { title: 'The archive', body: 'Everything that has gone out, newest first. Each sheet shows the sky over Toronto at 7:00 that morning.', view: 'View', wall: 'Wall', list: 'List', search: 'Search', searchLabel: 'Search the archive', clear: 'Clear', all: 'All', daily: 'Daily', long: 'Long reads', kept: 'Kept', none: 'Nothing here matches', noneBody: 'Try a shorter word, or a company or a country.', noneKept: 'You haven’t kept anything yet. Press the heart on an issue and it shows up here.', count: (n: number) => `${n} ${n === 1 ? 'issue' : 'issues'}` },
  words: { title: 'Words worth knowing', body: 'Every term an issue has explained, in the words it used that morning.', from: 'From' },
  lost: { title: 'Nothing printed here', body: 'That page isn’t in the archive. The link may have been cut off.', home: 'Go to the front page', archive: 'Search the archive' },
  sub: { title: 'Get tomorrow’s issue', body: 'It lands around 7:00 AM Toronto time. One story, about three minutes, with every source named.' },
}

const zh: typeof en = {
  skip: '跳到正文',
  nav: { today: '今天', archive: '往期', words: '词汇', about: '关于', subscribe: '订阅', other: 'English' },
  title: '每天早上7点前，讲清楚经济和AI',
  find: { button: '搜索', label: '搜索每一期、每个词和数字', hint: '公司，或者一个词', issues: '往期', words: '词汇', latest: '最近几期', none: '没有找到。', all: '打开往期', close: '关闭', keys: '在任何页面按 / 都能打开。', fail: '列表没有加载出来，去往期看看吧。' },
  listen: { play: '听', pause: '暂停', resume: '继续', stop: '停止', speed: '语速', now: '正在朗读', left: (m: number) => `约${m}分钟` },
  deck: '每天早上一个话题，用大白话讲，每个来源都写明。',
  toIssue: '直接看今天这期',
  toLatest: '直接看最新一期',
  clock: {
    start: '天还没亮。今天这一期正在写，每个来源都会写明。',
    preview: '写好的稿子发给Joseph。7点之前，他都可以叫停。',
    out: '中英文两版同时送到。',
    sunrise: '多伦多日出。',
  },
  form: {
    label: '邮箱地址', placeholder: '你的邮箱', button: '订阅', sending: '正在登记',
    done: '订阅成功', daily: '每天', weekly: '每周', how: '多久收一次', edition: '中文版', editionShort: '中文版',
    empty: '请先填写邮箱地址。', bad: '这个邮箱好像不对，检查一下有没有漏字母。',
    slow: '尝试次数太多，请等一分钟再试。', fail: '没有提交成功。邮箱还在框里，再按一次就行。', offline: '你好像断网了。邮箱还在框里。',
    didYouMean: '你是不是想填', note: '免费，一键退订。', privacy: '隐私说明',
    okTitle: '订阅成功。', okBody: '每期大约在多伦多时间早上7点送到。欢迎邮件已经在路上。如果进了垃圾箱，移出来一次就好。',
    confirmTitle: '还差一步。', confirmBody: '我们发了一封带确认按钮的邮件。你按下之前，不会再收到任何邮件。',
    okLink: '先看看最近一期',
  },
  front: { raw: '初稿原文', kicker: '最新一期', read: '阅读全文', numbers: '本周数字', quote: '原话', words: '值得记住的词', allWords: '全部词汇', watch: '接下来看什么', briefs: '前几期', from: '出自', noDaily: '最新长文' },
  run: {
    title: '每一期，和每一次缺席', body: (n: number, miss: number) => miss ? `到目前为止出了${n}期日报，有${miss}个早上没有出。空白都留在日历上。` : `到目前为止出了${n}期日报，一天没落。`,
    missed: '没有出刊', today: '今天', next: '下一期', all: '搜索往期', long: '长文',
  },
  long: { title: '长文', body: '八周，八个值得花一个早上的问题。每篇都从一个数字开始。（英文）', read: '阅读', min: '分钟' },
  editions: { title: '同一期，两种语言', body: '中文版是完整的一期，不是摘要。拖动中间的线看看。', slider: '移动中英文之间的分界线', readEn: 'Read it in English', readZh: '读中文版' },
  who: {
    title: '谁在做',
    body: ['Daily Brief由安大略省的Joseph Leung创办。写什么、按什么规则写，由他决定；每一期都先送到他手里。', '日报初稿由AI根据已报道的新闻撰写，每个事实都必须写明出处。发现错误，直接回复邮件，网站上会改正。'],
    link: '关于Joseph', portrait: 'Joseph Leung侧面照', site: '他的其他作品',
  },
  close: { title: '明天，7:00', body: '下一期会在你睡着的时候写好。' },
  foot: { made: 'Joseph Leung制作', feed: 'RSS', privacy: '隐私说明', prefs: '订阅设置', archive: '往期', about: '关于', words: '词汇', line: '天没亮时写，早饭时读。' },
  issue: {
    daily: '日报', long: '长文', by: '夜里由AI起草，先给Joseph Leung过目，7点发出。', byLong: '作者 Joseph Leung', byTranslated: '作者 Joseph Leung，中文版由AI翻译', minutes: (n: number) => `约${n}分钟`, keep: '收藏', kept: '已收藏', keepHint: '只保存在这台设备上',
    share: '分享', copy: '复制链接', copied: '已复制', email: '用邮件发送', native: '更多方式', older: '上一期', newer: '下一期', other: 'English', otherLong: '阅读英文版', inThis: '本期内容', figure: '图表', wrong: '发现错误？', wrongBody: '回复任意一期邮件，这里就会改正。',
    end: '这一期到这里。下一期早上7点见。',
  },
  archive: { title: '往期', body: '发出过的每一期，从新到旧。每一张画的都是那天早上7点多伦多的天空。', view: '显示方式', wall: '墙', list: '列表', search: '搜索', searchLabel: '搜索往期', clear: '清除', all: '全部', daily: '日报', long: '长文', kept: '收藏', none: '没有找到', noneBody: '换个短一点的词，或者试试公司名、国家名。', noneKept: '你还没有收藏。在任意一期按下爱心，就会出现在这里。', count: (n: number) => `${n}期` },
  words: { title: '值得记住的词', body: '每个词的解释，都是当天那一期的原话。', from: '出自' },
  lost: { title: '这一页没有印出来', body: '往期里没有这一页，链接可能不完整。', home: '回到首页', archive: '搜索往期' },
  sub: { title: '订阅明天这一期', body: '大约在多伦多时间早上7点送到。一个话题，大约三分钟，每个来源都写明。' },
}

// ---- the month, the scene over an issue, and the morning you can move ----
const skyEn = {
  landed: 'The issue is out. The sun isn’t up yet.',
  above: 'The story above', none: 'No issue', next: 'Next issue due', nextAt: '7:00 AM', wait: (h: number, m: number) => (h ? `${h} h ${m} min` : `${m} min`),
  span: (a: string, b: string) => `${a} to ${b}`,
  gap: (a: string, b: string) => `Nothing went out from ${a} to ${b}.`,
  time: 'Time of morning', timeHelp: 'Drag the clock. Every sky follows that day’s own sunrise.',
  sources: 'Sources', others: 'The other seven', english: '',
}
const skyZh: typeof skyEn = {
  landed: '这一期已经送到，太阳还没出来。',
  above: '就是上面这一篇', none: '没有出刊', next: '下一期', nextAt: '早上7点', wait: (h, m) => (h ? `${h}小时${m}分` : `${m}分钟`),
  span: (a, b) => `${a}至${b}`,
  gap: (a, b) => `${a}至${b}没有出刊。`,
  time: '早上几点', timeHelp: '拖动时间，每一张天空都会跟着那天真实的日出变化。',
  sources: '来源', others: '另外七篇', english: '八篇长文，目前只有英文',
}
export const SKY = { en: skyEn, zh: skyZh }

export const COPY = { en, zh }
export type Copy = typeof en
export const home = (lang: Lang) => (lang === 'zh' ? '/zh' : '/')
export const at = (lang: Lang, path: string) => (lang === 'zh' ? `/zh${path}` : path)

const LOCALE = { en: 'en-CA', zh: 'zh-CN' }
/** A calendar date is a day, not a moment, so it is formatted in UTC from UTC. */
export function dateText(date: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { ...opts, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}
export const isoDate = (text: string) => new Date(`${text} 12:00 UTC`).toISOString().slice(0, 10)
export const torontoDate = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(at)
