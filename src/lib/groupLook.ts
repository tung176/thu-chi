// Màu và biểu tượng của từng nhóm lớn trong biểu đồ. Mỗi nhóm giữ nguyên màu qua các tháng.

/** Nét vẽ trong khung 24 x 24. */
const I = {
  wallet: 'M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zm0 0 11-3v3M16 13h1',
  drop: 'M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.600 6-11 6-11z',
  box: 'M3 8l9-4 9 4v8l-9 4-9-4V8zm0 0 9 4 9-4M12 12v8',
  key: 'M14 10a4 4 0 1 0-3 3.9L7 18v2h3v-2h2l2-2v-2.100A4 4 0 0 0 14 10z',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6l1-7z',
  plus: 'M12 5v14M5 12h14',
  users: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zm-6 9c0-3.300 2.700-6 6-6s6 2.700 6 6M16 5.500a3 3 0 0 1 0 5.800M18 15c1.800.9 3 2.800 3 5',
  heart: 'M12 20s-8-4.700-8-10.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15.300 12 20 12 20z',
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8c0-3.900 3.100-6 7-6s7 2.100 7 6',
  bag: 'M5 8h14l-1 12H6L5 8zm4 0V6a3 3 0 0 1 6 0v2',
  medical: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z',
  shield: 'M12 3l8 3v6c0 4.500-3.200 7.600-8 9-4.800-1.400-8-4.500-8-9V6l8-3z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19',
  gift: 'M4 11h16v9H4v-9zm-1-4h18v4H3V7zm9 0v13M12 7S10.500 3 8.500 4.500 9 7 12 7zm0 0s1.500-4 3.500-2.500S15 7 12 7z',
  star: 'M12 4l2.400 5 5.600.8-4 3.900 1 5.500-5-2.700-5 2.700 1-5.500-4-3.900 5.600-.8L12 4z',
  card: 'M3 6h18v12H3V6zm0 4h18M7 15h4',
  briefcase: 'M4 8h16v11H4V8zm5 0V5h6v3M4 13h16',
  question: 'M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 18h.01',
}

const LOOK: Record<string, [string, string]> = {
  'thu-luong': ['#2a78d6', I.wallet],
  'g-thu-giatla': ['#6250d6', I.drop],
  'g-thu-dropship': ['#0e7490', I.box],
  'thu-phong': ['#eb6834', I.key],
  'thu-dv': ['#c98a00', I.bolt],
  'g-thu-khac': ['#1b9a68', I.plus],
  'thu-phatsinh': ['#898781', I.question],
  'chi-angd': ['#eb6834', I.users],
  'g-chi-vocon': ['#1b9a68', I.heart],
  'g-chi-nhao': ['#a0673a', I.home],
  'g-chi-tienich': ['#2a78d6', I.bolt],
  'g-chi-dichuyen': ['#d4537e', I.user],
  'g-chi-muasam': ['#e0457b', I.bag],
  'g-chi-concai': ['#c98a00', I.users],
  'g-chi-suckhoe': ['#e8590c', I.medical],
  'chi-baohiem': ['#0e7490', I.shield],
  'g-chi-giaitri': ['#2f9e44', I.sun],
  'g-chi-quanhe': ['#5f7d8c', I.gift],
  'g-chi-thuenha': ['#8a6d1d', I.key],
  'g-chi-giatla': ['#1c8fd6', I.drop],
  'g-chi-dropship': ['#6250d6', I.box],
  'chi-tiepkhach': ['#9c36b5', I.star],
  'g-chi-taichinh': ['#e03131', I.card],
  'g-chi-kinhdoanh': ['#495057', I.briefcase],
  'chi-phatsinh': ['#898781', I.question],
}

const SPARE = ['#6250d6', '#0e7490', '#a0673a', '#d4537e']

/** Nhóm bạn tự tạo thì lấy một màu dự phòng theo thứ tự. */
export function groupLook(id: string, index: number): { color: string; icon: string } {
  const [color, icon] = LOOK[id] ?? [SPARE[index % SPARE.length], I.star]
  return { color, icon }
}
