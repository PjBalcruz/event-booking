import { createClient } from '@/lib/supabase/server'

export type CatalogPackage = {
  id: string
  name: string
  slug: string
  event_type: string
  description: string
  inclusions: string[]
  price_centavos: number
}

const columns = 'id, name, slug, event_type, description, inclusions, price_centavos'

// Visitors have no session, so RLS lets them read active packages only.
export async function listPackages(): Promise<CatalogPackage[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('packages').select(columns).order('price_centavos')
  if (error) {
    console.error('listPackages failed:', error.message)
    throw new Error('Could not load packages')
  }
  return data
}

export async function getPackage(slug: string): Promise<CatalogPackage | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('packages').select(columns).eq('slug', slug).maybeSingle()
  if (error) {
    console.error('getPackage failed:', error.message)
    throw new Error('Could not load package')
  }
  return data
}