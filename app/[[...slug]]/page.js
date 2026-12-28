import { notFound } from 'next/navigation'
import { sections, menuCustomer, publicRoutes } from '../../lib/catalog.mjs'
import Site from '../../components/Site'
import Workspace from '../../components/WorkspaceLoader'
export async function generateMetadata({ params }) {
  const [a, b] = (await params).slug || []
  return {
    ...(['login', 'signup', 'onboarding', 'admin', 'desk', 'crm-preview', 'customer'].includes(a)
      ? { robots: { index: false, follow: false } }
      : {}),
    title:
      (Object.hasOwn(sections, b) && sections[b]) ||
      (Object.hasOwn(menuCustomer, b) && menuCustomer[b]) ||
      {
        pricing: 'Plans & pricing',
        compliance: 'Investor Charter',
        about: 'Our approach',
        faqs: 'Frequently asked questions',
      }[a] ||
      (a ? a[0].toUpperCase() + a.slice(1) : 'Independent market research'),
  }
}
export default async function Page({ params }) {
  let [a = '', b = 'overview', ...more] = (await params).slug || []
  if (more.length) notFound()
  if (a === 'desk') a = 'customer'
  if (a === 'crm-preview') a = 'admin'
  if (a === 'customer' || a === 'admin') {
    if (!Object.hasOwn(a === 'admin' ? sections : menuCustomer, b)) notFound()
    return <Workspace area={a} view={b} />
  }
  if (b !== 'overview' || !publicRoutes.includes(a)) notFound()
  return <Site page={a} />
}
