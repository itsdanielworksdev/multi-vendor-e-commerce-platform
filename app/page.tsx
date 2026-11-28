import { MarketplaceStorefront } from '@/components/marketplace-storefront'
import { getPublicCatalog } from '@/lib/marketplace/catalog'

export default async function Page() {
  const catalog = await getPublicCatalog()
  return <MarketplaceStorefront {...catalog} demoMode={catalog.demoMode ?? false} />
}
