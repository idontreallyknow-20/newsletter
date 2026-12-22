import { matchesGlob } from 'node:path'
import { readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import config from '../../next.config.mjs'

// The live server only has the files a build lists. A share picture whose files
// aren't listed works on every local machine and fails on the site.
it('the build carries every file a share picture reads', () => {
  const listed = config.outputFileTracingIncludes!['/share/**'].map((g: string) => g.replace('./', ''))
  const read = [
    ...readdirSync('app/share').filter(f => /\.\w+$/.test(f) && !/\.tsx?$/.test(f)).map(f => `app/share/${f}`),
    ...readdirSync('public/art').filter(f => f.endsWith('.svg')).map(f => `public/art/${f}`),
  ]
  expect(read).toContain('app/share/headline.ttf')
  expect(read.filter(f => !listed.some((g: string) => matchesGlob(f, g)))).toEqual([])
})
