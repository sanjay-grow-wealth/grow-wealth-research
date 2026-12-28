'use client'
import dynamic from 'next/dynamic'
const Workspace = dynamic(() => import('./Workspace'), {
  ssr: false,
  loading: () => (
    <p className="loading" role="status">
      Opening workspace…
    </p>
  ),
})
export default Workspace
