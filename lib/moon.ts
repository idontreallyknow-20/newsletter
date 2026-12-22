// Where the moon was, by the short series in the Astronomical Almanac. Good to
// about a degree, which is finer than anything drawn with it.
import { localMinutes, TORONTO } from '@/lib/sun'

const RAD = Math.PI / 180
export interface Moon { altitude: number; lit: number; waxing: boolean }

/** The moon over Toronto on `date`, `minutes` after midnight. `lit` is the share of its face in sunlight. */
export function moonAt(date: string, minutes = 420, place = TORONTO): Moon {
  const utc = minutes - localMinutes(date, 0, place) // in minutes of that UTC day
  const d = (new Date(`${date}T00:00:00Z`).getTime() + utc * 60000 - Date.UTC(2000, 0, 1, 12)) / 86400000, T = d / 36525
  const sin = (deg: number) => Math.sin(deg * RAD), cos = (deg: number) => Math.cos(deg * RAD)
  const lon = 218.32 + 481267.881 * T + 6.29 * sin(135 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T) + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T)
  const lat = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T)
  const g = 357.528 + 0.9856003 * d, sun = 280.46 + 0.9856474 * d + 1.915 * sin(g) + 0.02 * sin(2 * g), tilt = 23.439
  const x = cos(lat) * cos(lon), y = cos(tilt) * cos(lat) * sin(lon) - sin(tilt) * sin(lat), z = sin(tilt) * cos(lat) * sin(lon) + cos(tilt) * sin(lat)
  const ra = Math.atan2(y, x) / RAD, dec = Math.asin(z) / RAD
  const hour = 280.46062 + 360.98564737 * d + place.lng - ra
  const ahead = (((lon - sun) % 360) + 360) % 360
  return { altitude: Math.asin(sin(place.lat) * sin(dec) + cos(place.lat) * cos(dec) * cos(hour)) / RAD, lit: (1 - cos(lat) * cos(ahead)) / 2, waxing: ahead < 180 }
}
