// Every line the public pages say, in both languages. Kept together so the
// Chinese edition can never fall behind the English one.
export type Lang = 'en' | 'zh'

export const WEEKDAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
}

const en = {
  skip: 'Skip to the page',
  nav: { today: 'Today', archive: 'Archive', words: 'Words', about: 'About', subscribe: 'Subscribe', other: '中文' },
  title: 'The economy and AI, explained at 7 AM',
  find: { button: 'Search', label: 'Search every issue, word and number', hint: 'Search issues and words', issues: 'Issues', words: 'Words', latest: 'The latest', none: (q: string) => `No results for “${q}”.`, instead: 'Try', wait: 'Loading the issues', all: 'Open the archive', close: 'Close', keys: 'Press / to open this from any page.', fail: 'The list didn’t load. Try the archive.' },
  listen: { play: 'Listen', pause: 'Pause', resume: 'Resume', stop: 'Stop', speed: 'Speed', now: 'Reading aloud', left: (m: number) => `about ${m} min` },
  deck: 'One story a morning, in plain words, with its main sources named.',
  toIssue: 'Today’s issue',
  toLatest: 'The latest issue',
  clock: {
    start: 'It’s still dark. Today’s story gets written.',
    preview: 'The finished issue goes to Joseph. He has until 7:00 to stop it.',
    out: 'The issue lands, in English and Chinese.', play: 'Play the morning',
    sunrise: 'The sun comes up over Toronto.',
  },
  form: {
    label: 'Email address', placeholder: 'Your email', button: 'Subscribe', sending: 'Adding you',
    done: 'Sent', daily: 'Daily', weekly: 'Weekly', how: 'How often', edition: 'Chinese edition', editionShort: '中文版',
    empty: 'Type your email address first.', bad: 'That address doesn’t look right. Check for a missing letter.',
    slow: 'Too many tries from here. Wait a minute, then press it again.', fail: 'That didn’t go through. Your address is still in the box, so press it again.', failPage: 'That didn’t go through. Type your address and press it again.', stall: 'No answer after 15 seconds. Your address is still in the box, so press it again.', offline: 'You look offline. Your address is still in the box.',
    didYouMean: 'Did you mean', orKeep: 'If yours is right, press Subscribe again.', note: ['Free.', 'Unsubscribe any time.'], weeklyOn: (d: number) => `Weekly comes on ${WEEKDAYS.en[d]}s.`, privacy: 'Privacy',
    okTitle: 'Check your email.', typed: 'You typed', wrong: 'Wrong address?', change: 'Change it',
    okPick: (zh: boolean, day: number | null) => `You picked the ${day === null ? 'daily' : 'weekly'} issue in ${zh ? 'Chinese' : 'English'}. It goes out ${day === null ? '' : `on ${WEEKDAYS.en[day]}s `}between 7:00 and 8:00 AM Toronto time.`,
    okBody: 'New here? A welcome email is on its way. Left before? Press the button in the email to come back. Already on the list? Nothing changes. Can’t find it? Look in spam.',
    confirmTitle: 'One more step.', confirmBody: 'We sent you an email with a confirm button. Nothing is sent to you until you press it.',
    okLink: 'Read one while you wait:',
  },
  front: { raw: 'The draft, as typed', kicker: 'The latest issue', read: 'Read the issue', numbers: 'The week in numbers', quote: 'They said it', words: 'Words worth knowing', allWords: 'All the words', watch: 'What to watch', briefs: 'Earlier issues', from: 'From', noDaily: 'The latest long read' },
  run: {
    title: 'The calendar', body: (n: number, since: string) => `${n} daily ${n === 1 ? 'issue' : 'issues'} since ${since}.`,
    missed: 'No issue', today: 'Not out yet', next: 'Next issue', all: 'Search the archive', long: 'Long read',
  },
  long: { title: 'The long reads', body: 'Eight weekly pieces from May and June 2026, one question each.', read: 'Read', min: 'min' },
  editions: { title: 'One issue, two languages', body: 'The Chinese edition carries the whole issue, not a summary. Drag the line.', slider: 'Move the line between English and Chinese', readEn: 'Read it in English', readZh: '读中文版' },
  who: {
    title: 'Who runs this',
    body: ['Daily Brief is run by Joseph Leung in Ontario. He sets the rules it’s written by, and he can stop an issue before it goes out.', 'An issue he writes carries his name. On other nights AI drafts it from reported news, and the draft is emailed to him before 7:00. The line under each headline says which it was. Mistakes get fixed here, on the site.'],
    link: 'More about Joseph', portrait: 'Joseph Leung, in profile', site: 'His other work',
  },
  close: { title: 'Next issue, 7:00' },
  foot: { made: 'Made by Joseph Leung', feed: 'RSS feed', privacy: 'Privacy', prefs: 'Email preferences', archive: 'Archive', about: 'About', words: 'Words' },
  issue: {
    daily: 'Daily issue', long: 'Long read', by: 'Drafted overnight with AI. Emailed to Joseph Leung before it went out.', byLong: 'By Joseph Leung', byTranslated: 'By Joseph Leung, translated with AI', byChinese: 'Chinese edition by Joseph Leung. The English was drafted with AI.', minutes: (n: number) => `${n} min read`, keep: 'Keep', kept: 'Kept', keepHint: 'Kept on this device only',
    share: 'Share', copy: 'Copy link', copied: 'Copied', email: 'Email it', native: 'More ways', older: 'Previous issue', newer: 'Following issue', other: '读中文版', otherLong: 'Read it in Chinese', inThis: 'In this issue', figure: 'The figure', wrong: 'Spotted a mistake?', wrongBody: 'Reply to any issue and it gets fixed here.',
    comma: ', ', end: 'That’s the issue.', voice: 'When this issue says “I”, that’s the AI that drafted it, not Joseph.',
  },
  archive: { title: 'The archive', body: 'Everything that has gone out, newest first. Each sheet shows the sky over Toronto at 7:00 that morning.', view: 'View', wall: 'Wall', list: 'List', search: 'Search', searchLabel: 'Search the archive', clear: 'Clear', all: 'All', daily: 'Daily', long: 'Long reads', kept: 'Kept', none: 'Nothing here matches', noneBody: 'Try a shorter word, or a company or a country.', noneKept: 'You haven’t kept anything yet. Press Keep on an issue and it shows up here.', partly: 'The full text didn’t load, so this only searched headlines and summaries.', again: 'Try again', count: (n: number) => `${n} ${n === 1 ? 'issue' : 'issues'}` },
  words: { title: 'Words worth knowing', body: 'Every term an issue has explained, in the words it used that morning.', from: 'From' },
  lost: { title: 'Nothing printed here', body: 'That page isn’t in the archive. The link may have been cut off.', home: 'Go to the front page', archive: 'Search the archive' },
  first: {
    due: (date: string, first: boolean) => `${first ? 'Your first issue' : 'The next issue'} is due ${date}, between 7:00 and 8:00 AM Toronto time.`, someday: 'Issues go out between 7:00 and 8:00 AM Toronto time.',
    welcome: 'A welcome email is on its way.', gets: (weekly: boolean, zh: boolean) => `You get ${weekly ? 'one issue a week' : 'every issue'}, in ${zh ? 'Chinese' : 'English'}.`, change: 'Change that',
    headline: 'Headline to come.', sky: (sunrise: string) => [`We know the sun comes up at ${sunrise}.`, 'We don’t know the news yet.'], place: 'Your first issue goes here.', placeBack: 'Your next issue goes here.',
    until: 'Until then, read the last one.', anyway: 'You can still read the last one.', unsure: 'Not sure? Read the last one.', long: 'A long read, open to everyone.',
  },
  sub: { title: 'Get the next issue', body: 'It goes out between 7:00 and 8:00 AM Toronto time. One story, about three minutes, with its main sources named.' },
}

const zh: typeof en = {
  skip: '跳到正文',
  nav: { today: '今天', archive: '往期', words: '词汇', about: '关于（英文）', subscribe: '订阅', other: 'English' },
  title: '每天早上7点，把经济和AI讲清楚',
  find: { button: '搜索', label: '搜索每一期、每个词和数字', hint: '搜索往期和词汇', issues: '往期', words: '词汇', latest: '最近几期', none: (q: string) => `没有找到“${q}”。`, instead: '试试', wait: '正在加载', all: '打开往期', close: '关闭', keys: '在任何页面按 / 都能打开。', fail: '列表没有加载出来，去往期看看吧。' },
  listen: { play: '听', pause: '暂停', resume: '继续', stop: '停止', speed: '语速', now: '正在朗读', left: (m: number) => `约${m}分钟` },
  deck: '每天早上一个话题，用大白话讲，主要来源都会写明。',
  toIssue: '今天这一期',
  toLatest: '最新一期',
  clock: {
    start: '天还没亮。今天这一期正在写。',
    preview: '写好的稿子发给Joseph。7点之前，他都可以叫停。',
    out: '中英文两版同时送到。', play: '看天亮的过程',
    sunrise: '多伦多日出。',
  },
  form: {
    label: '邮箱地址', placeholder: '你的邮箱', button: '订阅', sending: '正在提交',
    done: '已提交', daily: '每天', weekly: '每周', how: '多久收一次', edition: '中文版', editionShort: '中文版',
    empty: '请先填写邮箱地址。', bad: '这个邮箱好像不对，检查一下有没有漏字母。',
    slow: '尝试次数太多，请等一分钟再试。', fail: '没有提交成功。邮箱还在框里，再按一次就行。', failPage: '没有提交成功。请重新填写邮箱，再按一次。', stall: '等了15秒没有回应。邮箱还在框里，再按一次就行。', offline: '你好像断网了。邮箱还在框里。',
    didYouMean: '你是不是想填', orKeep: '如果没填错，再按一次“订阅”就行。', note: ['免费，', '随时可以退订。'], weeklyOn: d => `每${WEEKDAYS.zh[d]}发出。`, privacy: '隐私说明',
    okTitle: '请查看邮箱。', typed: '你填的是', wrong: '填错了？', change: '改一下',
    okPick: (zh, day) => `你选的是${zh ? '中文版' : '英文版'}，${day === null ? '每天一期' : `每${WEEKDAYS.zh[day]}一期`}，多伦多时间早上7点到8点之间发出。`,
    okBody: '第一次订阅？欢迎邮件已经在路上。以前退订过？按邮件里的按钮就能回来。本来就在订阅？一切照旧。没看到邮件？找找垃圾箱。',
    confirmTitle: '还差一步。', confirmBody: '我们发了一封带确认按钮的邮件。你按下之前，不会再收到任何邮件。',
    okLink: '先读一期：',
  },
  front: { raw: '初稿原文', kicker: '最新一期', read: '阅读全文', numbers: '本周数字', quote: '原话', words: '名词解释', allWords: '全部词汇', watch: '接下来看什么', briefs: '前几期', from: '出自', noDaily: '最新长文' },
  run: {
    title: '出刊日历', body: (n: number, since: string) => `${since}以来出了${n}期日报。`,
    missed: '没有出刊', today: '还没发出', next: '下一期', all: '搜索往期', long: '长文',
  },
  long: { title: '长文', body: '2026年5月和6月每周一篇，共八篇，每篇讲一个问题。目前只有英文。', read: '阅读', min: '分钟' },
  editions: { title: '同一期，两种语言', body: '中文版是完整的一期，不是摘要。拖动中间的线看看。', slider: '移动中英文之间的分界线', readEn: 'Read it in English', readZh: '读中文版' },
  who: {
    title: '谁在办这份通讯',
    body: ['Daily Brief由安大略省的Joseph Leung创办。写什么、按什么规则写，由他决定；每一期发出前，他都可以叫停。', '他自己写的，会署他的名字。其他日子由AI根据已报道的新闻连夜起草，7点前先发到他的邮箱。标题下面会写明是哪一种。发现错误，会在网站上改正。'],
    link: '关于Joseph（英文）', portrait: 'Joseph Leung侧面照', site: '他的其他作品',
  },
  close: { title: '下一期，早上7点' },
  foot: { made: 'Joseph Leung制作', feed: 'RSS', privacy: '隐私说明', prefs: '订阅设置', archive: '往期', about: '关于（英文）', words: '词汇' },
  issue: {
    daily: '日报', long: '长文（英文）', by: 'AI连夜起草，发出前已先发给Joseph Leung。', byLong: '作者 Joseph Leung', byTranslated: '作者 Joseph Leung，中文版由AI翻译', byChinese: '英文稿由AI连夜起草，中文版由Joseph Leung撰写。', minutes: (n: number) => `约${n}分钟`, keep: '收藏', kept: '已收藏', keepHint: '只保存在这台设备上',
    share: '分享', copy: '复制链接', copied: '已复制', email: '用邮件发送', native: '更多方式', older: '前一期', newer: '后一期', other: 'English', otherLong: '阅读英文版', inThis: '本期内容', figure: '图表', wrong: '发现错误？', wrongBody: '回复任意一期邮件，这里就会改正。',
    comma: '，', end: '这一期到这里。', voice: '文中的“我”是起草这一期的AI，不是Joseph。',
  },
  archive: { title: '往期', body: '发出过的每一期，从新到旧。每一张画的都是那天早上7点，多伦多的天空。', view: '显示方式', wall: '大图', list: '列表', search: '搜索', searchLabel: '搜索往期', clear: '清除', all: '全部', daily: '日报', long: '长文', kept: '收藏', none: '没有找到', noneBody: '换个短一点的词，或者试试公司名、国家名。', noneKept: '你还没有收藏。在任意一期按“收藏”，就会出现在这里。', partly: '全文没有加载出来，这次只搜了标题和摘要。', again: '再试一次', count: (n: number) => `${n}期` },
  words: { title: '名词解释', body: '每个词的解释，都是当天那一期的原话。', from: '出自' },
  lost: { title: '找不到这一页', body: '往期里没有这一页，链接可能不完整。', home: '回到首页', archive: '搜索往期' },
  first: {
    due: (date, first) => `${first ? '第一期' : '下一期'}预计${date}发出，多伦多时间早上7点到8点之间。`, someday: '每一期都在多伦多时间早上7点到8点之间发出。',
    welcome: '欢迎邮件已经在路上了。', gets: (weekly, zh) => `你订的是${weekly ? '每周一期' : '每一期'}，${zh ? '中文版' : '英文版'}。`, change: '改设置',
    headline: '标题待定。', sky: sunrise => [`那天${sunrise}日出，现在就能算出来。`, '新闻算不出来。'], place: '你的第一期会放在这里。', placeBack: '你的下一期会放在这里。',
    until: '等的时候，先读最近这期。', anyway: '最近这期还是可以看。', unsure: '还没想好？先读最近这期。', long: '这篇长文谁都可以读。',
  },
  sub: { title: '订阅下一期', body: '多伦多时间早上7点到8点之间发出。一个话题，大约三分钟，主要来源都会写明。' },
}

// ---- the month, the scene over an issue, and the morning you can move ----
const skyEn = {
  landed: (at: string) => `The issue is out. Sunrise is at ${at}.`,
  above: 'The story above', none: 'No issue', next: 'Until the next issue', nextAt: '7:00 AM', wait: (h: number, m: number) => (h ? `${h}\u00a0h ${m}\u00a0min` : `${m}\u00a0min`),
  span: (a: string, b: string) => `${a} to ${b}`,
  gap: (a: string, b: string) => `Nothing went out from ${a} to ${b}.`,
  time: 'Time of morning', timeHelp: 'Drag the clock. Every sky follows that day’s own sunrise.',
  sources: 'Sources', others: 'The other seven', english: '',
}
const skyZh: typeof skyEn = {
  landed: at => `这一期已经送到，日出在${at}。`,
  above: '见上面这篇', none: '没有出刊', next: '距离下一期', nextAt: '早上7点', wait: (h, m) => (h ? `${h}\u2060小\u2060时\u200b${m}\u2060分` : `${m}\u2060分\u2060钟`),
  span: (a, b) => `${a}至${b}`,
  gap: (a, b) => `${a}至${b}没有出刊。`,
  time: '早上几点', timeHelp: '拖动时钟，每张图里的天空都会按当天的日出时间变化。',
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
