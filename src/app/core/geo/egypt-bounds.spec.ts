import {
  MAX_LATITUDE,
  MAX_LONGITUDE,
  MIN_LATITUDE,
  MIN_LONGITUDE,
  isInsideEgypt,
  isValidCoordinate,
  isValidLatitude,
  isValidLongitude
} from './egypt-bounds'

describe('egypt-bounds', () => {
  it('uses the backend constants', () => {
    expect([MIN_LONGITUDE, MAX_LONGITUDE, MIN_LATITUDE, MAX_LATITUDE]).toEqual([
      24.6, 37.0, 21.9, 31.8
    ])
  })

  it('accepts a point inside (Cairo)', () => {
    expect(isInsideEgypt(30.0444, 31.2357)).toBe(true)
  })

  it.each([
    ['lon min', 30, 24.6],
    ['lon max', 30, 37.0],
    ['lat min', 21.9, 30],
    ['lat max', 31.8, 30],
    ['corner SW', 21.9, 24.6],
    ['corner NE', 31.8, 37.0]
  ])('the %s edge is inside (inclusive)', (_n, lat, lng) => {
    expect(isInsideEgypt(lat, lng)).toBe(true)
  })

  it.each([
    ['just west', 30, 24.5999],
    ['just east', 30, 37.0001],
    ['just south', 21.8999, 30],
    ['just north', 31.8001, 30]
  ])('%s of the box is outside', (_n, lat, lng) => {
    expect(isInsideEgypt(lat, lng)).toBe(false)
  })

  it('a swapped latitude/longitude pair is outside (Aswan)', () => {
    expect(isInsideEgypt(24.0889, 32.8998)).toBe(true)
    expect(isInsideEgypt(32.8998, 24.0889)).toBe(false)
  })

  it('NaN and infinite values are outside', () => {
    expect(isInsideEgypt(NaN, 31)).toBe(false)
    expect(isInsideEgypt(30, NaN)).toBe(false)
    expect(isInsideEgypt(Infinity, 31)).toBe(false)
    expect(isInsideEgypt(30, -Infinity)).toBe(false)
  })

  it('checks the -90..90 and -180..180 ranges', () => {
    expect(isValidLatitude(-90)).toBe(true)
    expect(isValidLatitude(90)).toBe(true)
    expect(isValidLatitude(90.0001)).toBe(false)
    expect(isValidLatitude(-90.0001)).toBe(false)
    expect(isValidLongitude(-180)).toBe(true)
    expect(isValidLongitude(180)).toBe(true)
    expect(isValidLongitude(180.1)).toBe(false)
    expect(isValidLongitude(-180.1)).toBe(false)
    expect(isValidLatitude(NaN)).toBe(false)
    expect(isValidCoordinate(30, 31)).toBe(true)
    expect(isValidCoordinate(95, 31)).toBe(false)
    expect(isValidCoordinate(30, 200)).toBe(false)
    expect(isValidCoordinate(30, Infinity)).toBe(false)
  })
})
