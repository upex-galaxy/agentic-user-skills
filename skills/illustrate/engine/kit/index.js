// illustrate/kit: components that return SVG strings (base) and layouts that return rectangles. Pure, no DOM.
export { callout, chip, edge, esc, fitWidth, group, icon, label, motion, node, scene, textWidth, wrap } from './base.js';
export { contain, links, nodes } from './compose.js';
export { compare, flow, map, NARROW_W, sequence, steps, timeline } from './diagrams.js';
export { layered } from './layered.js';
export { anchors, connect, createRegistry, grid, nearestEdge, radial, rectCenter, row, stack, tree, union } from './layout.js';
export { apiCallHeight, cardHeight, clip, uiApiCall, uiBadge, uiBody, uiButton, uiCard, uiClick, uiCode, uiCursor, uiHit, uiRow, uiSlot, uiStatus, uiTabs, uiTerminal, uiWindow } from './mockup.js';
export { evaluate, focus, lit, morph, queue, token } from './motion.js';
