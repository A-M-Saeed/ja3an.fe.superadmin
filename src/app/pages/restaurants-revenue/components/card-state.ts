import type { DashCardState } from '@shared/components/charts/dash-card/dash-card.component'
import type { DashResource } from '../restaurants-revenue.store'

/** The card shell's state for a resource: skeleton only before any data. */
export function cardState(res: DashResource<unknown>): DashCardState {
  if (res.status === 'error') return 'error'
  if (res.data === null) return 'loading'
  return 'ready'
}

/** Old numbers stay visible, dimmed, while a new filter loads. */
export function isStale(res: DashResource<unknown>): boolean {
  return res.status === 'loading' && res.data !== null
}

/** Styles several dashboard cards share (inner sections, dividers, tables). */
export const CARD_SHARED_STYLES = `
  :host {
    display: block;
    min-width: 0;
  }
  app-dash-card {
    height: 100%;
  }
  .divider {
    height: 1px;
    background: var(--dash-line);
  }
  .sub {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .sub__title {
    margin: 0;
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
    color: var(--dash-ink);
  }
  .sub__text {
    margin: 0;
    font-size: 12px;
    line-height: 18px;
    color: var(--dash-muted);
  }
  .muted-note {
    margin: 0;
    padding: 16px;
    border-radius: 12px;
    background: var(--dash-subtle);
    font-size: 14px;
    line-height: 22px;
    color: var(--dash-muted);
  }
  .table-scroll {
    min-width: 0;
    overflow-x: auto;
  }
  .dash-table {
    width: 100%;
    margin: 0;
    border: 0;
    border-collapse: collapse;
    background: transparent;
    font-variant-numeric: tabular-nums;
  }
  .dash-table th,
  .dash-table td {
    background: transparent;
    box-shadow: none;
    border: 0;
    border-bottom: 1px solid var(--dash-line);
    text-align: end;
    white-space: nowrap;
    vertical-align: middle;
  }
  .dash-table th {
    padding: 0 0 8px;
    font-size: 12px;
    line-height: 18px;
    font-weight: 400;
    color: var(--dash-muted);
  }
  .dash-table td {
    padding: 10px 0;
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
    color: var(--dash-ink);
  }
  .dash-table tbody tr:last-child td {
    border-bottom: 0;
  }
  .dash-table th:first-child,
  .dash-table td:first-child {
    text-align: start;
    font-weight: 400;
    white-space: normal;
  }
  .dash-table th + th,
  .dash-table td + td {
    padding-inline-start: 12px;
  }
`
