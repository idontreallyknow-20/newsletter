/** One button, one plain form. `token` is the signed, one-hour undo from leaving. */
export default function ResubscribeButton({ token, zh = false, read }: { token: string; zh?: boolean; read?: string }) {
  return (
    <form method="post" action="/api/confirm">
      <input type="hidden" name="t" value={token} />
      {zh && <input type="hidden" name="lang" value="zh" />}
      {read && <input type="hidden" name="read" value={read} />}
      <button className="btn btn--line" type="submit">{zh ? '点错了，重新订阅' : 'Put me back on the list'}</button>
    </form>
  )
}
