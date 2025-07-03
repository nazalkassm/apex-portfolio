export const trace = vi.fn(() => ({
  id: 'mock-trace-id',
  span: vi.fn(() => ({
    end: vi.fn()
  })),
  update: vi.fn()
}));

export const generation = vi.fn();