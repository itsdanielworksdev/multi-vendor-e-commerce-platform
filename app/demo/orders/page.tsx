import { notFound } from 'next/navigation'
import { DemoOrderWalkthrough } from '@/components/demo/demo-order-walkthrough'
import { marketplaceDemoEnabled } from '@/lib/marketplace/demo-mode'

export const metadata = { title: 'Demo order walkthrough | MarketPlace' }

export default function DemoOrdersPage() {
  if (!marketplaceDemoEnabled()) notFound()
  return <DemoOrderWalkthrough />
}
