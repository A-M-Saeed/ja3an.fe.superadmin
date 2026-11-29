import { LookupItem } from './lookups-api.types'

/** The three lookup lists of `SuperAdmin/Lookups`. */
export type LookupKind = 'cuisines' | 'priceRanges' | 'businessTypes'

/** Kinds offered in edit dropdowns (`businessTypes` is labelling only). */
export type LookupOptionKind = 'cuisines' | 'priceRanges'

/** One dropdown option: the stored `code` and the label to show. */
export interface LookupOption {
  code: string
  label: string
}

/** Name of an item in `lang` first, the other language as fallback. */
export function itemLabel(item: LookupItem, lang: string): string {
  const [first, second] =
    lang === 'en' ? [item.nameEn, item.nameAr] : [item.nameAr, item.nameEn]
  return first?.trim() || second?.trim() || item.code
}

/** Code-to-label map of one list in `lang` (fallback language included). */
export function buildLabelMap(
  items: readonly LookupItem[] | null | undefined,
  lang: string
): Map<string, string> {
  return new Map((items ?? []).map((i) => [i.code, itemLabel(i, lang)]))
}

/** Label of `code`; the RAW CODE when it is missing from the list. */
export function labelOf(
  items: readonly LookupItem[] | null | undefined,
  code: string | null | undefined,
  lang: string
): string {
  if (code === null || code === undefined || code === '') return ''
  return buildLabelMap(items, lang).get(code) ?? code
}

/**
 * Dropdown options in list order. A `currentCode` that is not in the list is
 * kept as an extra option labelled with the raw code (appended last), so an
 * unknown stored value stays selectable and unchanged.
 */
export function buildOptions(
  items: readonly LookupItem[] | null | undefined,
  lang: string,
  currentCode?: string | null
): LookupOption[] {
  const options = (items ?? []).map((i) => ({
    code: i.code,
    label: itemLabel(i, lang)
  }))
  if (currentCode && !options.some((o) => o.code === currentCode)) {
    options.push({ code: currentCode, label: currentCode })
  }
  return options
}
