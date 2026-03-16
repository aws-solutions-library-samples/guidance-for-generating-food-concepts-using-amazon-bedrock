// Customer-specific configuration
// Change ACTIVE_CUSTOMER to switch between customer profiles

export const ACTIVE_CUSTOMER = 'iceland'

export const CUSTOMER_CONFIGS: Record<string, CustomerConfig> = {
  default: {
    name: 'Default',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    googleFont: 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap',
  },
  iceland: {
    name: 'Iceland',
    fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    googleFont: null, // Helvetica is a system font, no Google Fonts needed
  },
}

export interface CustomerConfig {
  name: string
  fontFamily: string
  googleFont: string | null
}

export function getConfig(): CustomerConfig {
  return CUSTOMER_CONFIGS[ACTIVE_CUSTOMER] || CUSTOMER_CONFIGS.default
}
