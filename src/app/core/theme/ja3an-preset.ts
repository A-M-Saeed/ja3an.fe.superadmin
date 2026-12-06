import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

/**
 * Aura with the Ja3an brand: plum primary (#52194f), orange focus ring, and
 * plum-tinted neutrals. Prefer changing tokens here over CSS overrides.
 * Light only; add `colorScheme.dark` blocks when a dark theme is introduced.
 */
export const Ja3anPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#fbf4fb',
      100: '#f5e6f4',
      200: '#ebcce8',
      300: '#dba5d7',
      400: '#a24f9d',
      500: '#7a2e77',
      600: '#52194f',
      700: '#3f123d',
      800: '#311530',
      900: '#230e22',
      950: '#170916'
    },
    focusRing: {
      width: '2px',
      style: 'solid',
      color: '#ef9b6f',
      offset: '1px'
    },
    colorScheme: {
      light: {
        primary: {
          color: '#52194f',
          contrastColor: '#ffffff',
          hoverColor: '#3f123d',
          activeColor: '#311530'
        },
        highlight: {
          background: '#f5e6f4',
          focusBackground: '#ebcce8',
          color: '#52194f',
          focusColor: '#3f123d'
        },
        surface: {
          0: '#ffffff',
          50: '#f6f4f7',
          100: '#f5f0f6',
          200: '#e8e1e9',
          300: '#d9ccdc',
          400: '#a798a9',
          500: '#827687',
          600: '#6b5f70',
          700: '#4a3f4e',
          800: '#3a3040',
          900: '#29212d',
          950: '#1d171f'
        }
      }
    }
  },
  components: {
    // Small text on white must reach 4.5:1: surface.600 instead of surface.500.
    togglebutton: {
      colorScheme: {
        light: { root: { color: '{surface.600}', hoverColor: '{surface.700}' } }
      }
    },
    select: {
      colorScheme: { light: { root: { placeholderColor: '{surface.600}' } } }
    },
    toast: {
      root: { borderRadius: '8px' },
      colorScheme: {
        light: {
          success: {
            background: '#eaf5ef',
            borderColor: '#c7e8d2',
            color: '#1f7a47',
            detailColor: '#1f7a47',
            shadow: '0 2px 8px rgba(34, 163, 90, 0.12)'
          },
          error: {
            background: '#fdeeee',
            borderColor: '#f7caca',
            color: '#9f2d2d',
            detailColor: '#9f2d2d',
            shadow: '0 2px 8px rgba(220, 53, 69, 0.12)'
          },
          warn: {
            background: '#f8f3e7',
            borderColor: '#eadfc9',
            color: '#7a4b24',
            detailColor: '#7a4b24',
            shadow: '0 2px 8px rgba(243, 156, 18, 0.12)'
          },
          info: {
            background: '#f1edfb',
            borderColor: '#dcd1f3',
            color: '#5b3691',
            detailColor: '#5b3691',
            shadow: '0 2px 8px rgba(125, 75, 198, 0.12)'
          }
        }
      }
    }
  }
})
