/**
 * The two route strings of the data quality endpoints, in ONE place. The
 * backend may later move them to `SuperAdmin/DataQuality`: change this file only.
 */
export const DATA_QUALITY_ROUTE = 'SuperAdmin/Revenue/DataQuality'

export const dataQualityItemsRoute = (code: string): string =>
  `${DATA_QUALITY_ROUTE}/${encodeURIComponent(code)}/Items`
