import { at, type Lang } from '@/lib/copy'
import Footer from './Footer'
import Header from './Header'

// Every line here describes code in this repo. If you change what is stored
// (lib/schema.ts), who it is sent to (lib/email.ts) or what a page keeps in the
// browser (lib/kept.ts), change this page in the same commit.
export const UPDATED = '2026-12-22'

function English() {
  return (
    <>
      <h1 className="page-h">Privacy</h1>
      <p className="page-p">The short version: we keep your email address so we can send you the issue. We don’t sell it. Only the three companies that run the newsletter for us handle it. We count visits, but not who made them.</p>
      <div className="legal">
        <p className="when">Last changed December 22, 2026. Daily Brief is run by Joseph Leung in Ontario, Canada, who is responsible for this information.</p>
        <section>
          <h2>If you only read the site</h2>
          <div>
            <p>The public pages set no cookies and run no ads. We count visits to each page, but not who made them. The counter belongs to our web host, Vercel. For each visit it notes the page, the site or app you came from, your rough location, and your kind of device and browser. It doesn’t run on the pages our emails link to for confirming, changing or stopping your subscription.</p>
            <p>Our web host, Vercel, handles every request, so its short-term logs can include your IP address and browser type.</p>
            <p>If you press Keep on an issue, the list is saved in your own browser. It never reaches us. Clearing your browser data removes it.</p>
          </div>
        </section>
        <section>
          <h2>If you subscribe</h2>
          <div>
            <table className="legal-table">
              <thead><tr><th scope="col">What we keep</th><th scope="col">Why</th></tr></thead>
              <tbody>
                <tr><th scope="row">Your email address</th><td>To send you the issue</td></tr>
                <tr><th scope="row">Your name, only if you gave one</th><td>To greet you by it. The form here doesn’t ask</td></tr>
                <tr><th scope="row">Language, and daily or weekly</th><td>To send the edition you picked</td></tr>
                <tr><th scope="row">When and where you signed up, and when you confirmed, if we asked you to</th><td>To show that you asked for these emails, which Canadian law requires</td></tr>
                <tr><th scope="row">A record of each issue sent to you, and whether it arrived, bounced or was marked as spam</th><td>So nobody gets an issue twice, and so we stop writing to addresses that don’t want it</td></tr>
              </tbody>
            </table>
            <p>We don’t add tracking pixels or tracked links to emails, so we don’t know whether you opened one.</p>
            <p>When you use a form, we count attempts from your connection to stop abuse. The count is stored under a scrambled code, not your IP address, and it’s cleared after it expires.</p>
          </div>
        </section>
        <section>
          <h2>Who else handles it</h2>
          <div>
            <p>Three companies store or move this information for us, and only to run the newsletter:</p>
            <ul>
              <li><strong>Resend</strong> sends the emails, and may hold a copy of the subscriber list to do it.</li>
              <li><strong>Neon</strong> hosts the database.</li>
              <li><strong>Vercel</strong> hosts the site and counts visits.</li>
            </ul>
            <p>They may keep it on servers outside Canada, where other laws apply. AI drafts many of the issues, but it’s never given the subscriber list.</p>
          </div>
        </section>
        <section>
          <h2>Leaving</h2>
          <div>
            <p>Every email has an Unsubscribe link. It works at once and you don’t need a password. We keep your address marked as unsubscribed, so that a mistake can’t put you back on the list.</p>
            <p>If you want your address erased completely, ask and we’ll delete it. One unreadable mark stays, so that an old list can’t bring you back. You can also ask what we have about you, or have it corrected.</p>
          </div>
        </section>
        <section>
          <h2>Getting in touch</h2>
          <div>
            <p>Reply to any issue, or use one of the links on the <a href="/about">About page</a>. If you aren’t happy with the answer, you can complain to the <a href="https://www.priv.gc.ca/en/report-a-concern/">Office of the Privacy Commissioner of Canada</a>.</p>
            <p>If you’re under 13, ask a parent before you sign up.</p>
            <p>The date at the top changes whenever this page does.</p>
          </div>
        </section>
      </div>
    </>
  )
}

function Chinese() {
  return (
    <>
      <h1 className="page-h">隐私说明</h1>
      <p className="page-p">简单说：我们保存你的邮箱，只为了把每一期发给你。不出售，只有替我们运营通讯的三家公司会经手。我们统计访问次数，但不记录是谁。</p>
      <div className="legal">
        <p className="when">最近修改：2026年12月22日。Daily Brief由加拿大安大略省的Joseph Leung运营，他对这些信息负责。</p>
        <section>
          <h2>如果你只是浏览网站</h2>
          <div>
            <p>公开页面不使用cookie，也没有广告。我们统计每个页面的访问次数，但不记录是谁。统计工具由托管本站的Vercel提供，每次访问会记下页面、你从哪个网站或应用来、大致位置，以及设备和浏览器类型。邮件里用来确认、修改或退订的页面不做统计。</p>
            <p>网站托管在Vercel，它处理每一次访问，所以它的短期日志里可能有你的IP地址和浏览器类型。</p>
            <p>你按下“收藏”时，列表只保存在你自己的浏览器里，不会传给我们。清除浏览器数据就会删掉它。</p>
          </div>
        </section>
        <section>
          <h2>如果你订阅</h2>
          <div>
            <table className="legal-table">
              <thead><tr><th scope="col">我们保存什么</th><th scope="col">为什么</th></tr></thead>
              <tbody>
                <tr><th scope="row">你的邮箱地址</th><td>把每一期发给你</td></tr>
                <tr><th scope="row">你的名字（只有你填过才有）</th><td>用来称呼你。这里的表单不会问</td></tr>
                <tr><th scope="row">语言，以及每天还是每周</th><td>发送你选的版本</td></tr>
                <tr><th scope="row">你在什么时候、从哪里订阅，以及什么时候确认（如果需要确认）</th><td>证明是你自己要求收信，这是加拿大法律的要求</td></tr>
                <tr><th scope="row">每一期的发送记录，以及是否送达、被退回或被标为垃圾邮件</th><td>避免同一期发两次，也避免继续给不想收的人写信</td></tr>
              </tbody>
            </table>
            <p>我们不在邮件里放追踪像素或追踪链接，所以不知道你有没有打开。</p>
            <p>你提交表单时，我们会统计来自你网络的提交次数，防止滥用。记录用的是打乱后的代码，不是你的IP地址，过期后会清除。</p>
          </div>
        </section>
        <section>
          <h2>还有谁会处理这些信息</h2>
          <div>
            <p>有三家公司替我们保存或传送这些信息，只用于运营这份通讯：</p>
            <ul>
              <li><strong>Resend</strong>：发送邮件，为此可能保存一份订阅名单。</li>
              <li><strong>Neon</strong>：存放数据库。</li>
              <li><strong>Vercel</strong>：托管网站并统计访问次数。</li>
            </ul>
            <p>它们的服务器可能在加拿大以外，适用当地法律。很多期由AI起草，但订阅名单从来不会交给AI。</p>
          </div>
        </section>
        <section>
          <h2>退订</h2>
          <div>
            <p>每封邮件底部都有退订链接，立刻生效，不需要密码。我们会保留你的邮箱并标记为已退订，这样就不会因为失误又把你加回来。</p>
            <p>如果你想彻底删除，告诉我们就会删掉，只留下一个无法还原成邮箱的记号，这样旧名单就不会把你加回来。你也可以询问我们保存了什么，或者要求更正。</p>
          </div>
        </section>
        <section>
          <h2>联系我们</h2>
          <div>
            <p>回复任意一期邮件，或者使用<a href="/about">“关于”页面（英文）</a>上的链接。如果你对答复不满意，可以向<a href="https://www.priv.gc.ca/en/report-a-concern/">加拿大隐私专员办公室</a>投诉。</p>
            <p>如果你未满13岁，订阅前请先问过家长。</p>
            <p>这一页一有改动，最上面的日期就会跟着更新。</p>
          </div>
        </section>
      </div>
    </>
  )
}

export default function Privacy({ lang }: { lang: Lang }) {
  return (
    <>
      <Header lang={lang} twin={at(lang === 'zh' ? 'en' : 'zh', '/privacy')} />
      <main id="main" className="page">{lang === 'zh' ? <Chinese /> : <English />}</main>
      <Footer lang={lang} />
    </>
  )
}
