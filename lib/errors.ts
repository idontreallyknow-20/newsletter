// What went wrong, in words that can be logged and mailed. Drizzle puts the
// whole statement and every value in its message, so readers' addresses too.
const ADDRESS = /[^\s@<>"'`(),;:=]+@[^\s@<>"'`(),;:=]+/g

export const withoutAddresses = (text: string): string => text.replace(ADDRESS, '[address]')

export function errorMessage(err: unknown): string {
  if (!(err instanceof Error)) return withoutAddresses(String(err))
  // What the database itself said is one level down.
  if (/^Failed query:/.test(err.message)) return `The database refused or never answered. ${err.cause ? errorMessage(err.cause) : ''}`.trim()
  return withoutAddresses(err.message)
}
