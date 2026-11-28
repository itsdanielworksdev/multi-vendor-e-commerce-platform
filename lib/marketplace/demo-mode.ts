export type DemoEnvironment = {
  enabled: string | undefined
  nodeEnvironment: string | undefined
  deploymentEnvironment: string | undefined
}

export function isDemoModeEnabled(environment: DemoEnvironment) {
  if (environment.enabled !== 'true') return false
  if (environment.deploymentEnvironment === 'production') return false
  if (environment.deploymentEnvironment === 'preview' || environment.deploymentEnvironment === 'development') return true
  return environment.nodeEnvironment === 'development' || environment.nodeEnvironment === 'test'
}

export function marketplaceDemoEnabled() {
  return isDemoModeEnabled({
    enabled: process.env.MARKETPLACE_DEMO_MODE,
    nodeEnvironment: process.env.NODE_ENV,
    deploymentEnvironment: process.env.VERCEL_ENV,
  })
}
