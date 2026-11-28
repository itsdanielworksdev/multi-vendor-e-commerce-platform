import { describe, expect, it } from 'vitest'
import { clearHostedDatabaseCredentials } from '../scripts/local-supabase-env.mjs'

describe('clearHostedDatabaseCredentials', () => {
  it('blanks inherited hosted database credentials and credentials loaded from dotenv files', () => {
    const environment = clearHostedDatabaseCredentials({
      SUPABASE_URL: 'https://hosted.example',
      SUPABASE_SERVICE_ROLE_KEY: 'hosted-service-role-key',
      NEXT_PUBLIC_SUPABASE_SECRET_KEY: 'hosted-public-secret',
      POSTGRES_URL: 'postgres://hosted.example/db',
      DATABASE_URL: 'postgres://hosted.example/other-db',
      VERCEL_URL: 'local-preview.example',
    }, ['SUPABASE_JWT_SECRET', 'NEXT_PUBLIC_POSTGRES_PASSWORD'])

    expect(environment).toMatchObject({
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      NEXT_PUBLIC_SUPABASE_SECRET_KEY: '',
      POSTGRES_URL: '',
      DATABASE_URL: '',
      SUPABASE_JWT_SECRET: '',
      NEXT_PUBLIC_POSTGRES_PASSWORD: '',
      VERCEL_URL: 'local-preview.example',
    })
  })
})
