// The site's one icon family (docs/DESIGN.md, "Icons"): 24 grid, 1.8 outline, round ends, text colour.
export const ICON_PATHS = {
  bolt: 'M13 3 5 13.5h6L10.5 21 19 10.5h-6z',
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2v4M12 18v4M2 12h4M18 12h4',
  shield: 'M12 3 5 5.5V11c0 4.5 2.8 8 7 10 4.2-2 7-5.5 7-10V5.5z',
  sound: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  soundOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
  feather: 'M4 20 15 9M19 5c-4-2-12 1-12 8v4h4c7 0 10-8 8-12zM10.5 13.5H16',
  chat: 'M20.5 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.5a8 8 0 1 1 15-4z',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  save: 'M7 4h10v16l-5-4-5 4z',
  cart: 'M3 4h2.5l2 11h10l2-8H6.2M9 19.5h.01M16.5 19.5h.01',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-3.5 3.8-5.5 7.5-5.5s6.7 2 7.5 5.5',
  pin: 'M12 21.5c4.5-5 7-8.5 7-12a7 7 0 1 0-14 0c0 3.5 2.5 7 7 12zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  play: 'M8 5v14l11-7z',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 5 3.7 5M16 6h3.5c0 3-1.5 5-3.7 5M12 14v5M8 20h8',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
}

export type IconName = keyof typeof ICON_PATHS
