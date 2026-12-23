// The photograph beside each issue. All of them are free to use (the Unsplash
// and Pexels licences), and every one prints who took it. A caption says only
// what the picture shows: a place is named when the photographer named it or the
// picture itself proves it, never guessed. The files are in public/photos, cut
// to three by two, one 1600 wide and one (-s) 720 wide.
import { ARTICLES } from '@/lib/articles'
import { isoDate } from '@/lib/copy'
import { parseIssue, plain } from '@/lib/frontpage'
import { topicOf, type Topic } from '@/lib/topics'

interface Photo { en: string; zh: string; who: string; page: string; license: 'Unsplash' | 'Pexels'; /** Set when the picture belongs to one country, so a story about the other never gets it. */ place?: Place }
type Place = 'ca' | 'us'
const unsplash = (id: string) => ({ page: `https://unsplash.com/photos/${id}`, license: 'Unsplash' as const })
const pexels = (id: number) => ({ page: `https://www.pexels.com/photo/${id}/`, license: 'Pexels' as const })

export const PHOTOS = {
  'bay-street': { en: 'The financial district in Toronto', zh: '多伦多金融区', who: 'alex°', ...unsplash('WLo5xdAvuHo'), place: 'ca' },
  towers: { en: 'Office towers in the financial district, Toronto', zh: '多伦多金融区的写字楼', who: 'Andrew Gook', ...unsplash('I_RiQF3bcZk'), place: 'ca' },
  parliament: { en: 'Parliament Hill, Ottawa', zh: '渥太华国会山', who: 'Benoit Debaix', ...unsplash('ReUoz0CwfGo'), place: 'ca' },
  hill: { en: 'Parliament Hill from the Ottawa River', zh: '从渥太华河上看国会山', who: 'Chris DeSort', ...unsplash('U-fJl3lTWJ4'), place: 'ca' },
  river: { en: 'Government buildings in Ottawa', zh: '渥太华的政府大楼', who: 'Caio Fernandes', ...unsplash('F_RGpCBiLw4'), place: 'ca' },
  bills: { en: 'Canadian banknotes', zh: '加元纸币', who: 'PiggyBank', ...unsplash('pxLa_Z0IQ24'), place: 'ca' },
  capitol: { en: 'The US Capitol, Washington', zh: '华盛顿的美国国会大厦', who: 'Paula Nardini', ...pexels(8788264), place: 'us' },
  exchange: { en: 'The New York Stock Exchange', zh: '纽约证券交易所', who: 'Mizuno K', ...pexels(13801650), place: 'us' },
  pediment: { en: 'The front of the New York Stock Exchange', zh: '纽约证券交易所正面', who: 'Vlada Karpovich', ...pexels(4451721), place: 'us' },
  produce: { en: 'Vegetables on a supermarket shelf', zh: '超市货架上的蔬菜', who: 'Matthew Baxter', ...pexels(33975355) },
  shopper: { en: 'A shopper in the produce aisle', zh: '蔬果区的顾客', who: 'Helena Lopes', ...pexels(27175522) },
  'union-station': { en: 'The great hall of Union Station, Toronto', zh: '多伦多联合车站大厅', who: 'Vaskar Sam', ...unsplash('CKRv34RydQc'), place: 'ca' },
  sidewalk: { en: 'A worker beside a road project in Toronto', zh: '多伦多一处道路工地旁的工人', who: 'Maarten van den Heuvel', ...unsplash('KxsWjmDeEmg'), place: 'ca' },
  tracks: { en: 'The tracks into Union Station, Toronto', zh: '通往多伦多联合车站的铁轨', who: 'Mingzhe Zhang', ...pexels(12953473), place: 'ca' },
  'plate-shop': { en: 'Cutting metal plate in a factory', zh: '工厂里切割金属板', who: 'Rolled Alloys', ...pexels(8973132) },
  'machine-shop': { en: 'Machines running in a small factory', zh: '一家小工厂里运转的机床', who: 'Mehmet Turgut Kirkgoz', ...pexels(11765539) },
  driveway: { en: 'A detached house', zh: '一栋独立屋', who: 'Dillon Kydd', ...unsplash('XGvwt544g8k') },
  porches: { en: 'Two houses and the narrow one between them', zh: '两栋房子，中间夹着一栋窄屋', who: 'Vitaly Mazur', ...unsplash('SD2TljnS5n0') },
  crane: { en: 'Towers going up at dusk', zh: '傍晚在建的高楼', who: 'Jiyoung Kim', ...pexels(4513940) },
  'container-port': { en: 'Containers at the Port of Vancouver', zh: '温哥华港的集装箱', who: 'Daniel Miksha', ...unsplash('A0IOJ34brD0'), place: 'ca' },
  'border-bridge': { en: 'The Ambassador Bridge, between Detroit and Windsor', zh: '连接底特律与温莎的大使桥', who: 'Nils Huenerfuerst', ...unsplash('Y6wx_sXyTrA') },
  'port-dusk': { en: 'The Port of Vancouver at the end of the day', zh: '傍晚的温哥华港', who: 'Thomas Wilczynski', ...unsplash('8ep6EkdaguQ'), place: 'ca' },
  pumpjack: { en: 'A pumpjack in a green field', zh: '绿地上的抽油机', who: 'David Thielen', ...unsplash('R5Ob28wpWzo') },
  refinery: { en: 'A refinery in the evening', zh: '傍晚的炼油厂', who: 'Red Shuheart', ...unsplash('Wb4vcBqyGT8') },
  'gas-bar': { en: 'A Petro-Canada station at night', zh: '夜里的加拿大石油加油站', who: 'Jim Luo', ...unsplash('qL6Y8JYT8Ys'), place: 'ca' },
  'graphics-card': { en: 'An Nvidia graphics card', zh: '一块英伟达显卡', who: 'Nana Dua', ...pexels(8622911) },
  'circuit-board': { en: 'Chips on a circuit board', zh: '电路板上的芯片', who: 'Sergei Starostin', ...pexels(6636476) },
  'nvidia-office': { en: 'An Nvidia office in Pune, India', zh: '英伟达在印度浦那的办公楼', who: 'Abhishek Kumar', ...unsplash('gn2envzmfbg') },
  geforce: { en: 'An Nvidia GeForce card inside a computer', zh: '电脑里的英伟达 GeForce 显卡', who: 'Christian Wiediger', ...unsplash('3GUW88tRmv8') },
  wafer: { en: 'A silicon wafer, close up', zh: '硅晶圆特写', who: 'Laura Ockel', ...unsplash('qOx9KsvpqcM') },
  'server-aisle': { en: 'Server racks in a data centre', zh: '数据中心里的服务器机架', who: 'İsmail Enes Ayhan', ...unsplash('lVZjvw-u9V8') },
  'data-hall': { en: 'A hallway between server rooms', zh: '服务器机房之间的走廊', who: 'Paul Hanaoka', ...unsplash('s0XabTAKvak') },
  'server-rack': { en: 'A rack of servers', zh: '一架服务器', who: 'Kevin Ache', ...unsplash('2JJ3wBHu4_0') },
  toronto: { en: 'Toronto from above the harbour', zh: '从海港上空看多伦多', who: 'Marcin Skalij', ...unsplash('AhmLdXl_azU'), place: 'ca' },
  skyline: { en: 'The Toronto skyline over the houses', zh: '民居之上的多伦多天际线', who: 'Ashim D’Silva', ...unsplash('ZuknCTavXr4'), place: 'ca' },
} satisfies Record<string, Photo>
export type PhotoKey = keyof typeof PHOTOS

/** What each subject can open on, the plainest first. Each has at least one that suits a story about either country. Nvidia comes up often enough to have its own. */
export const SHELF: Record<Topic | 'economy' | 'nvidia', PhotoKey[]> = {
  rates: ['bay-street', 'capitol', 'parliament', 'exchange', 'bills', 'towers'],
  prices: ['produce', 'shopper', 'bills'],
  debt: ['hill', 'capitol', 'bills', 'data-hall'],
  jobs: ['union-station', 'sidewalk', 'machine-shop', 'tracks'],
  work: ['plate-shop', 'machine-shop', 'tracks'],
  housing: ['skyline', 'driveway', 'crane', 'porches'],
  trade: ['container-port', 'border-bridge', 'port-dusk'],
  energy: ['pumpjack', 'gas-bar', 'refinery'],
  chips: ['circuit-board', 'wafer', 'server-rack'],
  nvidia: ['geforce', 'nvidia-office', 'graphics-card'],
  ai: ['server-aisle', 'data-hall', 'server-rack'],
  markets: ['exchange', 'towers', 'pediment'],
  economy: ['toronto', 'capitol', 'tracks', 'plate-shop', 'river'],
}

/** The one country a headline is about, or null when it names both or neither. "US" has to be in capitals. */
function placeOf(title: string): Place | null {
  const us = /\bUS\b|U\.S\.|\bFed\b|America|Wall Street|Washington/.test(title), ca = /Canad|Macklem|Ottawa|Toronto|Ontario|\bGTA\b/i.test(title)
  return us === ca ? null : us ? 'us' : 'ca'
}

export interface Pictured { photo: PhotoKey; topic: Topic | null }
interface Words { slug: string; date: string; title: string; lead: string }

/**
 * A subject and a photograph for every issue, by slug. It walks from the oldest
 * to the newest and takes the one on the shelf that has rested longest, so what
 * an issue was given never changes when a new one goes out.
 */
export function pick(list: Words[]): Map<string, Pictured> {
  const out = new Map<string, Pictured>(), last = new Map<PhotoKey, number>()
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug))
  sorted.forEach((i, n) => {
    const topic = topicOf(i.title, i.lead), place = placeOf(i.title), shelf = SHELF[topic === 'chips' && /nvidia/i.test(i.title) ? 'nvidia' : topic ?? 'economy']
    const fits = shelf.filter(k => { const p: Photo = PHOTOS[k]; return !place || !p.place || p.place === place })
    const photo = fits.sort((a, b) => (last.get(a) ?? -1) - (last.get(b) ?? -1))[0]
    out.set(i.slug, { photo, topic }); last.set(photo, n)
  })
  return out
}

/** The same for the daily issues given and the explainers, each among themselves. */
export function photoMap(daily: { slug: string; date: string; subject: string; body: string }[]): Map<string, Pictured> {
  return new Map([
    ...pick(ARTICLES.map(a => ({ slug: a.slug, date: isoDate(a.date), title: a.title, lead: a.summary }))),
    ...pick(daily.map(i => ({ slug: i.slug, date: i.date, title: i.subject, lead: plain(parseIssue(i.body).intro[0] ?? '') }))),
  ])
}
