describe('RevenueLineChartComponent Chart.js registration', () => {
  // Regression: the card drew nothing because the component never registered
  // Chart.js, and `new Chart` threw '"category" is not a registered scale' when
  // no other chart component had loaded first. Component specs stub the chart,
  // so this loads the component alone, in a fresh module registry.
  it('registers the scales and controllers the chart needs on its own', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Chart } = require('chart.js') as typeof import('chart.js')
      expect(() => Chart.registry.getScale('category')).toThrow()

      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./revenue-line-chart.component')

      expect(Chart.registry.getScale('category')).toBeDefined()
      expect(Chart.registry.getScale('linear')).toBeDefined()
      expect(Chart.registry.getController('line')).toBeDefined()
      expect(Chart.registry.getElement('line')).toBeDefined()
      expect(Chart.registry.getElement('point')).toBeDefined()
      expect(Chart.registry.plugins.get('datalabels')).toBeDefined()
    })
  })
})
