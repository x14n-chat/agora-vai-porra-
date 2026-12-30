// Localizações das Esferas do Dragão no Dragon Universe (Dragon Ball Z: Budokai 3).
// Cada célula é o cruzamento da linha vertical Vn com a horizontal Hn do mapa.
export const PHASES = Object.freeze([
  { id: 't1', label: 'T1', name: '1ª fase da Terra', color: '#ff9a2e' },
  { id: 't2', label: 'T2', name: '2ª fase da Terra', color: '#39c2ff' },
  { id: 't3', label: 'T3', name: '3ª fase da Terra', color: '#5be08a' },
  { id: 'namek', label: 'Namek', name: 'Planeta Namek', color: '#c081ff' },
]);

export const CHARACTERS = Object.freeze([
  { id: 'goku', name: 'Goku', balls: { t1: ['v1.h1', 'v4.h1'], t2: ['v4.h4'], t3: ['v3.h1', 'v3.h4'], namek: ['v4.h1', 'v1.h2'] } },
  { id: 'vegeta', name: 'Vegeta', balls: { t1: ['v3.h4', 'v1.h2'], t2: ['v2.h4'], t3: ['v1.h2', 'v4.h3'], namek: ['v2.h3', 'v4.h3'] } },
  { id: 'krillin', name: 'Krillin', balls: { t1: ['v3.h4', 'v2.h2', 'v1.h2'], namek: ['v1.h3', 'v2.h4', 'v3.h1', 'v4.h3'] } },
  { id: 'piccolo', name: 'Piccolo', balls: { t1: ['v1.h1', 'v3.h2'], t2: ['v2.h3', 'v3.h3'], t3: ['v4.h4'], namek: ['v1.h3', 'v4.h1'] } },
  { id: 'tien', name: 'Tien', balls: { t1: ['v1.h2', 'v4.h1'], t2: ['v4.h1', 'v1.h1', 'v4.h4'], t3: ['v2.h1', 'v1.h3'] } },
  { id: 'yamcha', name: 'Yamcha', balls: { t1: ['v1.h3', 'v4.h1'], t2: ['v2.h1', 'v3.h1'], t3: ['v3.h4', 'v2.h2'] } },
  { id: 'broly', name: 'Broly', balls: { t1: ['v2.h2', 'v2.h3', 'v1.h2', 'v4.h2', 'v4.h1', 'v3.h1'] } },
  { id: 'kid-gohan', name: 'Kid Gohan', balls: { t1: ['v3.h4', 'v3.h2', 'v3.h1', 'v1.h2'], namek: ['v1.h3', 'v4.h2', 'v4.h1'] } },
  { id: 'teen-gohan', name: 'Teen Gohan', balls: { t1: ['v3.h3', 'v3.h1', 'v2.h4', 'v2.h2', 'v2.h3', 'v1.h3', 'v4.h1'] } },
  { id: 'gohan', name: 'Gohan', balls: { t1: ['v3.h1', 'v2.h2', 'v1.h1', 'v1.h3', 'v4.h2', 'v3.h4', 'v1.h2'] } },
  { id: 'uub', name: 'Uub', balls: { t1: ['v3.h1', 'v4.h2', 'v2.h3', 'v2.h4', 'v4.h4', 'v1.h4', 'v1.h2'] } },
]);
