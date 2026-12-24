// Fixed information: places, and the resort's Challenge route.
window.PLACES = [
  { id: 'goass', kind: 0, name: 'Goaßstall', place: 'Hinterglemm, on the piste', about: 'Party barn with real goats behind glass.', home: ['1.4km', '20 min', 'Easy walk or a short taxi.'] },
  { id: 'hexen', kind: 0, name: 'Hexenhäusl', place: 'Hinterglemm, foot of the Zwölferkogel', about: 'Pizza, snacks and a late finish.', home: ['2.2km', '30 min', 'Walkable. Taxi if it is late.'] },
  { id: 'hinterhag', kind: 0, name: 'Hinterhag Alm', place: 'Above Saalbach, Kohlmais side', about: 'Hearts are thrown to the crowd at 17:00.', home: ['3.8km', '1 hour', 'Taxi. Too far to walk in boots.'] },
  { id: 'bauer', kind: 0, name: "Bauer's Schi-Alm", place: 'Saalbach, foot of the slopes', about: 'Coffee by day, lively from about 16:00.', home: ['2.5km', '35 min', 'Ski bus until about 17:00, then taxi.'] },
  { id: 'c-saal', kind: 1, name: 'Saalbach circuit', place: 'Gentle, about 2 hours', about: 'Good first-day warm-up for everyone.' },
  { id: 'c-hint', kind: 1, name: 'Hinterglemm circuit', place: 'Long runs, about 3½ hours', about: 'Our local loop, and a proper leg burner.' },
  { id: 'zwolfer', kind: 1, name: 'Zwölferkogel', place: 'Hinterglemm', about: 'Home of the World Cup run.' },
  { id: 'wieser', kind: 2, name: 'Wieseralm', place: 'Hinterglemm', about: 'Calmer than the party huts. Good group lunch.' },
  { id: 'sonn', kind: 2, name: 'Sonnalm', place: 'Hinterglemm', about: 'Another quieter stop.' }
];
// Lift, name, number of lifts, pistes afterwards, opens, last boarding (minutes after midnight).
// Order and pistes from saalbach.com, core hours checked 23 December 2026.
window.ROUTE = [['A1+A2', 'Schattberg X-press', 2, '3 2a', 510, 960], ['I1+I2', 'Schönleitenbahn', 2, '162', 510, 960], ['I4', 'Polten 8er', 1, '222', 540, 975], ['L6', 'Muldenbahn', 1, '215 212 211', 540, 960], ['L3+L4', 'Steinbergbahn', 2, '212', 480, 975], ['L5', 'Asitzgipfelbahn', 1, '218', 540, 960], ['L7', 'Asitzkogelbahn', 1, '222 164', 540, 960], ['I3', 'Schönleiten 6er', 1, '166', 540, 975], ['H4', 'Panorama 6er', 1, '160 153a', 540, 975], ['G1', 'Bernkogelbahn', 1, '146', 510, 960], ['G2', 'Bernkogel 6er', 1, '148', 540, 960], ['D6', 'Reiter-Ost 6er', 1, '87 125', 540, 975], ['E5', 'TirolS I', 1, '', 540, 930], ['E4', 'Reckmoos Süd', 1, '121', 540, 945], ['E1', 'Reckmoos Nord I', 1, '109', 525, 960], ['F8', 'Maiskopf 6er', 1, '105', 510, 990], ['F1+F2', 'Streuböden', 2, '110', 495, 960], ['E1+E2', 'Reckmoos Nord', 2, '122a', 540, 945], ['E3', 'Hochhörndl 4er', 1, '122 123 124', 540, 945], ['E6', 'TirolS II', 1, '80 81 82', 540, 960], ['D2', 'Hasenauer 8er', 1, '73 58', 540, 975], ['C2', 'Spieleck 6er', 1, '52 51 50a', 540, 975], ['B4', '12er NORD', 1, '30 31a', 510, 975], ['B5', 'Zehner 6er', 1, '31 30 37', 540, 975], ['A3+A4', 'Westgipfelbahn', 2, '7 4', 510, 960], ['A5', 'Limberg 8er', 1, '1 1b 1a', 540, 975]];
