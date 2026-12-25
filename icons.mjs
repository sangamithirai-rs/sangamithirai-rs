// Logos come from simple-icons. If a brand is not in the package (e.g. LinkedIn was removed),
// a simple line icon is drawn instead.
import * as si from "simple-icons";

const cap = (s) => s[0].toUpperCase() + s.slice(1);

// 24x24 line icons (stroke only)
const LINE = {
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3.5"/><path d="M8 10.5V17M8 7.5v.01M12 17v-3.6a2.4 2.4 0 0 1 4.8 0V17M12 10.5V17"/>',
  gmail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6.2L20.5 7"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6.2L20.5 7"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7v.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  github: '<path d="M9 19c-4 1.2-4-2-6-2.5M15 21v-3.2a2.8 2.8 0 0 0-.8-2.2c2.700-.3 5.500-1.300 5.500-6A4.600 4.600 0 0 0 18.500 6.200 4.300 4.300 0 0 0 18.400 3S17.400 2.700 15 4.300a11.500 11.500 0 0 0-6 0C6.600 2.700 5.600 3 5.600 3a4.300 4.300 0 0 0-.1 3.200A4.600 4.600 0 0 0 4.300 9.400c0 4.700 2.800 5.700 5.500 6A2.800 2.800 0 0 0 9 17.600V21"/>',
  box: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12h8M12 8v8"/>',
};

export function hasBrand(name) { return !!si["si" + cap(name)]; }

// Returns markup for a size x size icon at (x, y), coloured with `color`. No transform on the outer element.
export function iconMarkup(name, x, y, size, color) {
  const brand = si["si" + cap(name)];
  const k = size / 24;
  if (brand) {
    return `<g><g transform="translate(${x} ${y}) scale(${k})"><path d="${brand.path}" fill="${color}"/></g></g>`;
  }
  const line = LINE[name] ?? LINE.box;
  return `<g><g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${line}</g></g>`;
}
