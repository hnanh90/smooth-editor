// Locations outside this package that the tests read (the RCL sources, the demo's sample content).
export const repo = new URL('../../../', import.meta.url);
export const rcl = new URL('src/SmoothEditor/', repo);
