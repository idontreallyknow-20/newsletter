/** A piece of the street beside a page that is one form (scripts/art/pages.mjs). It stands on the footer, which is its ground, and on a phone it comes after the form. */
export default function Cut({ of }: { of: 'door' | 'box' | 'sill' | 'sill-out' }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="cut" src={`/sky/${of}.svg`} alt="" width={240} height={160} fetchPriority="low" decoding="async" />
}
