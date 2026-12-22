// Reader pages post ordinary HTML forms, so they work without JavaScript.

/** Fields from the body, then from the address. Forms, one-click POSTs and JSON all end up here. */
export async function readFields(req: Request): Promise<{ get(name: string): string | null }> {
  const url = new URL(req.url).searchParams
  let body = new URLSearchParams()
  const type = req.headers.get('content-type') ?? ''
  try {
    if (type.includes('multipart/form-data')) {
      const data = await req.formData()
      data.forEach((v, k) => { if (typeof v === 'string') body.append(k, v) })
    } else if (type.includes('urlencoded')) body = new URLSearchParams((await req.text()).slice(0, 10_000))
  } catch { /* a one-click POST may come with a body we cannot read. The link is what counts. */ }
  return { get: name => body.get(name) ?? url.get(name) }
}

/** The language the page with the form was being read in, when the reader had chosen one. `page` means something else to /api/unsubscribe, so the forms send it as `read`. */
export function readIn(fields: { get(name: string): string | null }) {
  const read = fields.get('read')
  return read === 'zh' || read === 'en' ? read : undefined
}

/** After a form: load a page, so refresh does not send the form again. */
export function seeOther(req: Request, path: string, params: Record<string, string | undefined> = {}) {
  const url = new URL(path, req.url)
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v)
  return new Response(null, { status: 303, headers: { location: url.toString(), 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } })
}
