// Sunrise for a calendar day, by the NOAA solar equations. Good to about a minute.
export const TORONTO = { lat: 43.6532, lng: -79.3832, timeZone: 'America/Toronto' }

/** Minutes after local midnight when the sun comes up on `date` (YYYY-MM-DD). */
export function sunriseMinutes(date: string, place = TORONTO): number {
  const noon = new Date(`${date}T12:00:00Z`)
  const day = Math.floor((noon.getTime() - Date.UTC(noon.getUTCFullYear(), 0, 0)) / 86400000)
  const g = (2 * Math.PI / 365) * (day - 1)
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const lat = place.lat * Math.PI / 180
  // 90.833 degrees: the top edge of the sun, allowing for refraction.
  const ha = Math.acos(Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(dec)) - Math.tan(lat) * Math.tan(dec)) * 180 / Math.PI
  const utc = 720 - 4 * (place.lng + ha) - eq
  return Math.round(utc + offsetMinutes(noon, place.timeZone))
}

/** A UTC time of day, in minutes after local midnight on `date`. */
export const localMinutes = (date: string, utc: number, place = TORONTO) => utc + offsetMinutes(new Date(`${date}T12:00:00Z`), place.timeZone)

function offsetMinutes(at: Date, timeZone: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map(x => [x.type, Number(x.value)]))
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at.getTime()) / 60000
}

export function clockText(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
