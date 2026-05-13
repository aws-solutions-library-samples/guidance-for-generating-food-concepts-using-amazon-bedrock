// Customer-specific configuration
// Change ACTIVE_CUSTOMER to switch between customer profiles

export const ACTIVE_CUSTOMER = 'iceland'

export const CUSTOMER_CONFIGS: Record<string, CustomerConfig> = {
  default: {
    name: 'Default',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  iceland: {
    name: 'Iceland',
    fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  },
}

export interface CustomerConfig {
  name: string
  fontFamily: string
}

export function getConfig(): CustomerConfig {
  return CUSTOMER_CONFIGS[ACTIVE_CUSTOMER] || CUSTOMER_CONFIGS.default
}
