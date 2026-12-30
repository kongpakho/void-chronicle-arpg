import data from './catalog.json' with { type: 'json' };
export const categories = data.categories;
export const schools = data.schools;
export const effects = data.effects;
export const loadCounts = data.loadCounts;
export const effectIds = data.effects.map(e => e.id);
export default data;
