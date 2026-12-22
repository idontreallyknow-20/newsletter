// Waiting goes through here so tests can skip it.
export const clock = {
  sleep: (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)),
}
