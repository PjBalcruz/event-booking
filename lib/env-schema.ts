import { z } from 'zod'

export const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  META_APP_SECRET: z.string().min(1).optional(),
})

export const parseEnv = (source: Record<string, string | undefined>) =>
  envSchema.parse(source)