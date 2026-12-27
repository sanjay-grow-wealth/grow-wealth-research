import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/space-grotesk'
import './globals.css'
import './work.css'
import { publicState } from '../lib/server/database.mjs'
import { publicInfo } from '../lib/catalog.mjs'
import { Provider } from '../components/Shared'
export const metadata = {
  title: { default: 'Grow Wealth Research', template: '%s | Grow Wealth Research' },
  description:
    'Explore Indian market research, subscription plans and investor resources from Grow Wealth Research.',
  robots: {
    index: process.env.PUBLIC_INDEXING === 'true',
    follow: process.env.PUBLIC_INDEXING === 'true',
  },
}
export const dynamic = 'force-dynamic'
export default async function Layout({ children }) {
  const initial = await publicState().catch(() => ({
    config: publicInfo,
    plans: [],
    ledger: [],
    me: null,
    offline: true,
  }))

  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('gwr-theme')==='dark'?'dark':'light'}catch{}",
          }}
        />
      </head>
      <body>
        <Provider initial={initial}>{children}</Provider>
      </body>
    </html>
  )
}
