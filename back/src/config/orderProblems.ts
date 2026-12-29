// Category slugs are stable across databases. The API also supplies the choices to the form.
const problems = new Map<string, string[]>([
  ['santexnik', [
    'Suv oqyapti', 'Quvur yorilgan', 'Kran buzilgan', 'Kran o‘rnatish',
    'Kanalizatsiya tiqilgan', 'Unitaz o‘rnatish yoki ta’mirlash',
    'Rakovina o‘rnatish', 'Suv isitkich muammosi',
  ]],
  ['elektrik', [
    'Elektr toki yo‘q', 'Rozetka buzilgan', 'Chiroq o‘rnatish',
    'Elektr simlarini ta’mirlash', 'Avtomat o‘chib qolyapti',
    'Elektr jihozlarini ulash', 'Elektr tarmog‘ini o‘rnatish',
  ]],
]);

export function orderProblems(slug: string) {
  const titles = problems.get(slug);
  if (!titles) return [];
  return [
    ...titles.map(title => ({ title, requiresDescription: false })),
    { title: 'Boshqa muammo', requiresDescription: true },
  ];
}
