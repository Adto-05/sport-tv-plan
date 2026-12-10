// Teamnamen vergleichbar machen ("FC Bayern München" ~ "Bayern Munich" klappt nicht immer, aber Varianten wie "Borussia Dortmund"/"Dortmund" schon)
export function normTeam(n) {
  return String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\b(fc|sc|sv|vfb|vfl|tsg|1\.|bv|ac|cf|afc|fk|frauen|women)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function sameTeam(a, b) {
  const x = normTeam(a);
  const y = normTeam(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // "dortmund" in "borussia dortmund"
  return (x.length >= 5 && y.includes(x)) || (y.length >= 5 && x.includes(y));
}

export const isFavTeamIn = (list, name) => (list || []).some((t) => sameTeam(t, name));
