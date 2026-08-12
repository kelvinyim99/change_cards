const missing = (inventory, cardId) => Number(inventory?.[cardId] || 0) === 0;
const spare = (inventory, cardId) => Number(inventory?.[cardId] || 0) >= 2;

export function findMatches(current, profiles, cards) {
  if (!current) return [];

  return profiles
    .filter((profile) => profile.id !== current.id)
    .map((partner) => {
      const theyGive = cards.filter(
        ({ id }) => missing(current.inventory, id) && spare(partner.inventory, id),
      );
      const youGive = cards.filter(
        ({ id }) => spare(current.inventory, id) && missing(partner.inventory, id),
      );
      const possibleTrades = Math.min(theyGive.length, youGive.length);

      return {
        partner: {
          playerName: partner.playerName,
          updatedAt: partner.updatedAt,
        },
        theyGive,
        youGive,
        possibleTrades,
        score: possibleTrades * 100 + theyGive.length * 10 + youGive.length,
      };
    })
    .filter(({ possibleTrades }) => possibleTrades > 0)
    .sort((a, b) => b.score - a.score || a.partner.playerName.localeCompare(b.partner.playerName));
}
