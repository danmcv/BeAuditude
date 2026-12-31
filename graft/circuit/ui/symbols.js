// WHY: how a part looks on screen, and nothing else. One entry per kind, drawn around (0,0) before it is turned,
// with its pins where graph/layout.js says they are. A new kind of part needs one entry here and one there.
const R = '<path class="lead" d="M-40,0H-22M22,0H40"/><rect class="body" x="-22" y="-8" width="44" height="16"/>';
export const SHAPES = {
  resistor: () => R,
  variable: () => R + '<path class="body" d="M-17,17L15,-15"/><path class="ink" d="M18,-18l-10,3l7,7z"/>',
  capacitor: () => '<path class="lead" d="M-40,0H-5M5,0H40"/><path class="plate" d="M-5,-14V14M5,-14V14"/>',
  diode: () => '<path class="lead" d="M-40,0H-10M10,0H40"/><path class="ink" d="M-10,-10L10,0L-10,10Z"/><path class="plate" d="M10,-11V11"/>',
  link: () => '<path class="body" d="M-40,0H40"/>',
  npn: () => '<path class="lead" d="M-40,0H0"/><path class="plate" d="M0,-16V16"/><path class="body" d="M0,-8L20,-24V-40M0,8L20,24V40"/><path class="ink" d="M17,21.6L7.2,19.5L12.8,12.5Z"/>',
  nmos: () => '<path class="lead" d="M-40,0H-9"/><path class="plate" d="M-9,-13V13M0,-17V-7M0,-5V5M0,7V17"/><path class="body" d="M0,-12H20V-40M0,12H20V40M0,0H20V12"/><path class="ink" d="M1,0l9,-5v10z"/>',
  pnp: () => '<path class="lead" d="M-40,0H0"/><path class="plate" d="M0,-16V16"/><path class="body" d="M0,-8L20,-24V-40M0,8L20,24V40"/><path class="ink" d="M2,9.6L11.8,11.7L6.2,18.7Z"/>',
  njf: () => '<path class="lead" d="M-40,0H-2"/><path class="plate" d="M0,-18V18"/><path class="body" d="M0,-12H20V-40M0,12H20V40"/><path class="ink" d="M-3,0l-10,-5v10z"/>',
  opamp: () => '<path class="lead" d="M-40,-20H-24M-40,20H-24M26,0H40"/><path class="body" d="M-24,-34V34L28,0Z"/><path class="body" d="M-19,-20h8M-15,-24v8M-19,20h8"/>',
  inductor: () => '<path class="lead" d="M-40,0H-24M24,0H40"/><path class="body" d="M-24,0a8,8 0 0 1 16,0a8,8 0 0 1 16,0a8,8 0 0 1 16,0"/>',
  pot: () => '<path class="lead" d="M0,-60V-36M0,36V60"/><rect class="body" x="-10" y="-36" width="20" height="72"/><path class="body" d="M40,0H16"/><path class="ink" d="M10,0l10,-6v12z"/>',
  gnd: s => `<path class="rail" d="M0,0V6M-12,6H12M-7,11H7M-2,16H2" ${s.up ? 'transform="scale(1,-1)"' : ''}/>`,
  vcc: s => s.down ? '<path class="rail" d="M0,0V10M-10,10H10"/><text class="railt" y="25" text-anchor="middle">VCC</text>' : '<path class="rail" d="M0,0V-10M-10,-10H10"/><text class="railt" y="-15" text-anchor="middle">VCC</text>',
  port: s => `<circle class="ink" r="3.5"/><text class="port" x="${s.side === 'right' ? 10 : -10}" y="6" text-anchor="${s.side === 'right' ? 'start' : 'end'}">${s.text || ''}</text>`,
  box: () => '<rect class="body" x="-40" y="-24" width="80" height="48"/>',
};
