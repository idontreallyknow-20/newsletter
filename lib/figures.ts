/** Captions written by hand for issues already sent. An issue without one gets its caption from its own sentence, in lib/frontpage.ts. */
type Said = [figure: string, label: string]

const DAILY: Record<string, { en: Said; zh: Said }> = {
  'nvidia-stops-selling-china-chips-it-s-allowed-to-sell': { en: ['34%', 'Nvidia’s share of China’s data centre AI chips'], zh: ['34%', '英伟达在中国数据中心AI芯片市场的份额'] },
  'macklem-flags-ai-debt-and-tells-you-to-keep-some-cash': { en: ['$600 billion', 'what the US spends a year building AI'], zh: ['6000亿美元', '美国每年的AI建设支出'] },
  'inflation-fell-to-2-4-and-the-core-fell-with-it': { en: ['2.4%', 'Canada’s inflation rate in November'], zh: ['2.4%', '加拿大11月的通胀率'] },
  'inflation-should-drop-today-watch-the-core-number': { en: ['10 to 15%', 'how far gasoline and furnace oil fell in a month'], zh: ['10%到15%', '汽油和取暖油一个月的跌幅'] },
  'canada-and-the-us-both-hiked-only-one-wants-more': { en: ['2.5% to 2.75%', 'the Bank of Canada’s second hike in a row'], zh: ['2.5%到2.75%', '加拿大央行连续第二次加息'] },
  'productivity-jumped-4-9-and-workers-got-less-of-it': { en: ['4.9%', 'growth in what US workers produce per hour'], zh: ['4.9%', '美国每小时产出的增幅'] },
  'the-fed-is-set-to-hike-after-a-month-of-job-losses': { en: ['6,000', 'jobs the US lost in November'], zh: ['6000', '美国11月减少的工作岗位'] },
  'nvidia-s-late-filing-and-openai-s-stalled-sales': { en: ['7.8%', 'Nvidia’s fall in one day'], zh: ['7.8%', '英伟达一天的跌幅'] },
  'canada-s-job-gain-sets-up-a-rate-hike-wednesday': { en: ['24,000', 'jobs Canada added in November'], zh: ['2.4万', '加拿大11月新增的就业岗位'] },
}

const LONG: Record<string, string> = {
  'open-weights-versus-closed-labs': 'Nvidia’s gross margin in fiscal 2026',
  'us-tariffs-cusma-review-ontario-manufacturing': 'the US share of Ontario’s goods exports',
  'gta-housing-supply-immigration-rates': 'the average GTA selling price in 2025',
  'entry-level-jobs-when-ai-does-the-junior-work': 'Canada’s youth unemployment rate in 2025',
  'semiconductors-export-controls-canada': 'Taiwan’s share of advanced chip capacity',
  'canada-productivity-problem-and-ai': 'Canada’s productivity growth, 1999 to 2025',
  'how-ai-model-pricing-collapsed': 'the price of a million GPT-3.5-level tokens in October 2024',
  'bank-of-canada-rate-path-ontario-households': 'the Bank of Canada’s rate at the end of 2025',
}

export const saidOf = (slug: string, zh: boolean): Said | null => DAILY[slug]?.[zh ? 'zh' : 'en'] ?? null
export const longCaption = (slug: string): string | null => LONG[slug] ?? null
export const captioned = Object.keys(DAILY)
