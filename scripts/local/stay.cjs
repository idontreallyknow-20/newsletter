// Loaded into everything `npm run local` starts: Next's own update check and
// the share cards' letters ask the internet too, and nothing leaves the machine.
const real = globalThis.fetch
globalThis.fetch = (to, o) => /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(String(to?.url ?? to)) ? real(to, o) : Promise.reject(new TypeError('npm run local calls nobody'))
