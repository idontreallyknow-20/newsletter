/** One button, one plain form. `token` is the signed, one-hour undo from leaving. */
export default function ResubscribeButton({ token, zh = false }: { token: string; zh?: boolean }) {
  return (
    <form method="post" action="/api/confirm">
      <input type="hidden" name="t" value={token} />
      {zh && <input type="hidden" name="lang" value="zh" />}
      <button className="btn btn--line" type="submit">{zh ? '点错了，重新订阅' : 'Put me back on the list'}</button>
    </form>
  )
}
