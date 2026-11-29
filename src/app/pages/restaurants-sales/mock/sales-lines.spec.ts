import { SalesCandidate, selectSalesLines } from './sales-lines'

let seq = 0
const c = (
  name: string,
  totalSales: number,
  totalNetSales: number,
  id = `id-${String(++seq).padStart(3, '0')}`
): SalesCandidate => ({
  id,
  nameEn: name,
  nameAr: null,
  totalSales,
  totalNetSales
})

const names = (rows: SalesCandidate[]): (string | null | undefined)[] =>
  rows.map((r) => r.nameEn)

describe('selectSalesLines', () => {
  const six = [
    c('F', 600, 500),
    c('B', 900, 800),
    c('A', 1000, 900),
    c('E', 700, 600),
    c('D', 800, 700),
    c('C', 850, 750)
  ]

  describe('0 selected', () => {
    it('draws the top 4 by net sales and averages the other restaurants with sales', () => {
      const { drawn, averaged } = selectSalesLines(six, 0)
      expect(names(drawn)).toEqual(['A', 'B', 'C', 'D'])
      expect(names(averaged)).toEqual(['E', 'F'])
    })

    it('never draws a zero-sales restaurant and excludes it from the average', () => {
      const rows = [...six, c('Z1', 0, 0), c('Z2', 0, 0)]
      const { drawn, averaged } = selectSalesLines(rows, 0)
      expect(names([...drawn, ...averaged])).not.toContain('Z1')
      expect(names([...drawn, ...averaged])).not.toContain('Z2')
      expect(averaged).toHaveLength(2)
    })

    it('has no average when nobody else has sales', () => {
      const rows = [c('A', 10, 10), c('B', 20, 20), c('Z', 0, 0)]
      const { drawn, averaged } = selectSalesLines(rows, 0)
      expect(names(drawn)).toEqual(['B', 'A'])
      expect(averaged).toEqual([])
    })

    it('has no lines at all when nobody has sales', () => {
      const { drawn, averaged } = selectSalesLines([c('Z', 0, 0)], 0)
      expect(drawn).toEqual([])
      expect(averaged).toEqual([])
    })

    it('does not rank a zero-sales restaurant over a negative-net one with sales', () => {
      const rows = [c('Neg', 50, -30), c('Z', 0, 0)]
      expect(names(selectSalesLines(rows, 0).drawn)).toEqual(['Neg'])
    })
  })

  describe('1 selected', () => {
    it('draws that restaurant only, with no average', () => {
      const { drawn, averaged } = selectSalesLines([six[0]], 1)
      expect(names(drawn)).toEqual(['F'])
      expect(averaged).toEqual([])
    })

    it('draws it even with zero sales', () => {
      const { drawn, averaged } = selectSalesLines([c('Z', 0, 0)], 1)
      expect(names(drawn)).toEqual(['Z'])
      expect(averaged).toEqual([])
    })
  })

  describe('2 to 4 selected', () => {
    it.each([2, 3, 4])('draws one line each for %d, no average', (n) => {
      const picked = [...six.slice(0, n)]
      const { drawn, averaged } = selectSalesLines(picked, n)
      expect(drawn).toHaveLength(n)
      expect(averaged).toEqual([])
    })

    it('keeps zero-sales restaurants', () => {
      const rows = [c('A', 100, 90), c('Z', 0, 0)]
      const { drawn, averaged } = selectSalesLines(rows, 2)
      expect(names(drawn)).toEqual(['A', 'Z'])
      expect(averaged).toEqual([])
    })
  })

  describe('more than 4 selected', () => {
    it('draws the top 4 of the selection and averages the remaining with sales', () => {
      const { drawn, averaged } = selectSalesLines(six, 6)
      expect(names(drawn)).toEqual(['A', 'B', 'C', 'D'])
      expect(names(averaged)).toEqual(['E', 'F'])
    })

    it('excludes zero-sales restaurants from the average', () => {
      const rows = [...six, c('Z', 0, 0)]
      const { drawn, averaged } = selectSalesLines(rows, 7)
      expect(names(drawn)).toEqual(['A', 'B', 'C', 'D'])
      expect(names(averaged)).toEqual(['E', 'F'])
    })

    it('has no average when exactly 5 are selected and the fifth has no sales', () => {
      const rows = [
        c('A', 10, 10),
        c('B', 20, 20),
        c('C', 30, 30),
        c('D', 40, 40),
        c('Z', 0, 0)
      ]
      const { drawn, averaged } = selectSalesLines(rows, 5)
      expect(drawn).toHaveLength(4)
      expect(names(drawn)).not.toContain('Z')
      expect(averaged).toEqual([])
    })
  })

  describe('ranking', () => {
    it('ranks by net sales, not by sales', () => {
      const rows = [c('HighSales', 1000, 100), c('HighNet', 500, 400)]
      expect(names(selectSalesLines(rows, 2).drawn)).toEqual([
        'HighNet',
        'HighSales'
      ])
    })

    it('breaks ties by name, then by id', () => {
      const rows = [
        c('Beta', 10, 10, 'b-2'),
        c('Alpha', 10, 10, 'a-9'),
        c('Beta', 10, 10, 'b-1')
      ]
      const { drawn } = selectSalesLines(rows, 3)
      expect(drawn.map((r) => r.id)).toEqual(['a-9', 'b-1', 'b-2'])
    })

    it('falls back to the Arabic name when there is no English name', () => {
      const rows: SalesCandidate[] = [
        { id: '1', nameEn: null, nameAr: 'ب', totalSales: 5, totalNetSales: 5 },
        { id: '2', nameEn: null, nameAr: 'أ', totalSales: 5, totalNetSales: 5 }
      ]
      expect(selectSalesLines(rows, 2).drawn.map((r) => r.id)).toEqual([
        '2',
        '1'
      ])
    })

    it('sorts negative net sales last', () => {
      const rows = [c('Neg', 50, -30), c('Pos', 10, 5), c('Zero', 0, 0)]
      expect(names(selectSalesLines(rows, 3).drawn)).toEqual([
        'Pos',
        'Zero',
        'Neg'
      ])
    })

    it('does not change the input array', () => {
      const rows = [c('B', 1, 1), c('A', 2, 2)]
      selectSalesLines(rows, 2)
      expect(names(rows)).toEqual(['B', 'A'])
    })
  })
})
