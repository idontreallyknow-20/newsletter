// Vercel's own visit counter. It sets no cookie and keeps no name or address.
// Links in emails open these pages with a reader's address or a signed code in
// the address bar, so the counter never runs there, and everywhere else the part
// after the ? is cut off before a visit is counted.
export const UNCOUNTED = ['/confirm', '/preferences', '/unsubscribe', '/unsubscribed']

export const COUNT_VISITS = `(function(){var no=${JSON.stringify(UNCOUNTED)};function own(p){return no.indexOf(p.replace(/\\/+$/,''))>-1}
window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};
window.va('beforeSend',function(e){var u=new URL(e.url,location.origin);return own(u.pathname)?null:Object.assign({},e,{url:u.origin+u.pathname})});
if(own(location.pathname))return;
var s=document.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';document.head.appendChild(s)})()`
