import type { Cell, Model } from './types.ts';

/** Fennwick Coffee is made up. The same numbers come out every time. */
function dice(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const DAY = 86_400_000, iso = (t: number) => new Date(t).toISOString().slice(0, 10), START = Date.UTC(2025, 0, 1), END = Date.UTC(2026, 11, 1);
export type Data = Record<string, { columns: string[]; rows: Cell[][] }>;
const PRODUCTS: [string, string, number, number, string][] = [
  ['Harbor House Blend', 'Beans', 16, 6.6, '2021-03-01'], ['Night Ferry Dark Roast', 'Beans', 17, 7.1, '2021-03-01'], ['Lantern Light Roast', 'Beans', 18, 7.6, '2022-05-10'], ['Quiet Cove Decaf', 'Beans', 18, 8.2, '2022-09-01'], ['Single Farm Huila', 'Beans', 22, 10.4, '2023-04-15'],
  ['House Blend Pods', 'Pods', 14, 5.2, '2023-02-01'], ['Dark Roast Pods', 'Pods', 14, 5.3, '2023-02-01'], ['Vanilla Pods', 'Pods', 15, 6.1, '2025-01-01'],
  ['Cold Brew Cans, 6 pack', 'Ready to drink', 19, 9.3, '2023-06-01'], ['Oat Latte Cans, 6 pack', 'Ready to drink', 21, 11.2, '2024-05-01'],
  ['Pour Over Kit', 'Equipment', 38, 21, '2021-11-01'], ['Hand Grinder', 'Equipment', 64, 37, '2022-10-01'], ['Travel Mug', 'Equipment', 24, 10, '2021-11-01'], ['Gift Box', 'Gifts', 45, 20, '2022-11-01'],
];
const REGIONS = ['West', 'South', 'Midwest', 'Northeast'], CITY: Record<string, string[]> = { West: ['Portland', 'Oakland', 'Tacoma'], South: ['Austin', 'Raleigh', 'Tampa'], Midwest: ['Madison', 'Columbus', 'Omaha'], Northeast: ['Albany', 'Providence', 'Hartford'] };
const FIRST = 'Ana Ben Cleo Dev Elsa Finn Gita Hugo Ines Jon Kira Leo Maya Nico Opal Pia Quin Rosa Sam Tess'.split(' '), LAST = 'Adler Boone Castor Dunne Ellery Frost Gale Hale Iver Joss Kerr Lund Marsh Noor Orr Pell Quill Reed Stroud Vance'.split(' ');

export function sampleData(): Data {
  const r = dice(20261201), pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)], weigh = (w: number[]) => { let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; } return w.length - 1; };
  const customers: Cell[][] = [], orders: Cell[][] = [], items: Cell[][] = [], returns: Cell[][] = [], deliveries: Cell[][] = [];
  const people: { id: number; region: string; segment: string; joined: number }[] = [];
  for (let id = 1; id <= 2600; id++) {
    const region = REGIONS[weigh([30, 28, 22, 20])], segment = ['Subscriber', 'One-time', 'Business'][weigh([30, 62, 8])], joined = START - 400 * DAY + Math.floor(r() * 1060) * DAY, name = `${pick(FIRST)} ${pick(LAST)}`;
    people.push({ id, region, segment, joined }); customers.push([id, name, r() < 0.04 ? null : `${name.toLowerCase().replace(' ', '.')}${id}@example.com`, segment, pick(CITY[region]), region, iso(joined)]);
  }
  const by = { Subscriber: people.filter((p) => p.segment === 'Subscriber'), 'One-time': people.filter((p) => p.segment === 'One-time'), Business: people.filter((p) => p.segment === 'Business') };
  let order = 100_000, item = 0, back = 0; const revenue = new Map<string, number>();
  for (let t = START; t < END; t += DAY) {
    const d = new Date(t), month = d.getUTCMonth(), year = d.getUTCFullYear(), summer = year === 2026 && month >= 6 && month <= 8;
    const season = [0.92, 0.9, 0.95, 0.96, 0.98, 0.95, 0.94, 0.95, 1, 1.05, 1.25, 1.5][month], growth = 1 + (t - START) / DAY / 365 * 0.05;
    const n = Math.round(19 * season * growth * (0.8 + r() * 0.4));
    for (let k = 0; k < n + (summer ? 2 : 0); k++) {
      let who = pick(by[(['Subscriber', 'One-time', 'Business'] as const)[weigh([52, 38, 10])]]); for (let tries = 0; who.joined > t && tries < 6; tries++) who = pick(by[who.segment as 'Business']);
      if (summer && k >= n) who = pick(by['One-time'].filter((p) => p.region === 'West'));
      const channel = who.segment === 'Business' ? 'Wholesale' : who.segment === 'Subscriber' ? (r() < 0.86 ? 'Online' : 'Cafe') : r() < 0.62 || k >= n ? 'Online' : 'Cafe';
      const promo = summer && who.region === 'West' && channel === 'Online' && r() < 0.93;
      const discount = promo ? 30 : channel === 'Wholesale' ? 15 : who.segment === 'Subscriber' ? (r() < 0.3 ? 10 : 0) : r() < 0.12 ? 10 : 0;
      const id = ++order, x = r(), status = x < 0.018 ? 'test' : x < 0.055 ? 'cancelled' : 'completed';
      orders.push([id, who.id, iso(t), channel, status, discount]);
      const lines = 1 + weigh([50, 32, 18]), used = new Set<number>(); let sum = 0;
      const mine: { p: number; q: number; price: number }[] = [];
      for (let l = 0; l < lines; l++) {
        const p = weigh([18, 15, 11, 6, 7, 13, 11, 7, summer ? 13 : 7, summer ? 8 : 4, 3, 2, 4, month > 9 ? 9 : 1]); if (used.has(p)) continue; used.add(p);
        const [, , price, cost] = PRODUCTS[p], q = channel === 'Wholesale' ? 4 + Math.floor(r() * 9) : 1 + weigh([68, 24, 8]), lift = year === 2026 ? 1.03 : 1;
        const paid = Math.round(price * lift * 100) / 100, made = Math.round(cost * (year === 2026 ? (month >= 3 ? 1.07 : 1.03) : 1) * 100) / 100;
        items.push([++item, id, p + 1, q, paid, made]); mine.push({ p, q, price: paid }); sum += q * paid * (1 - discount / 100);
      }
      if (status === 'completed') { const key = `${iso(t).slice(0, 7)}|${who.region}`; revenue.set(key, (revenue.get(key) ?? 0) + sum); }
      let late = false;
      if (channel !== 'Cafe' && status === 'completed') {
        const carrier = ['Northway', 'Bluebird Post', 'Swift Parcel'][weigh(who.region === 'South' ? [65, 18, 17] : who.region === 'Midwest' ? [50, 28, 22] : [15, 45, 40])], bad = carrier === 'Northway' && t >= Date.UTC(2026, 5, 1);
        late = r() < (bad ? 0.48 : 0.07); const promised = 4, took = late ? promised + 1 + Math.floor(r() * (bad ? 7 : 3)) : 2 + Math.floor(r() * 3);
        deliveries.push([id, carrier, iso(t + DAY), iso(t + promised * DAY), iso(t + took * DAY), late ? 'Late delivery' : 'On-time delivery']);
      }
      if (status === 'completed') for (const m of mine) {
        const base = PRODUCTS[m.p][0] === 'Vanilla Pods' ? 0.15 : PRODUCTS[m.p][1] === 'Equipment' ? 0.06 : 0.025;
        if (r() < base * (late ? 6 : 1)) { const reason = late && r() < 0.75 ? 'Arrived late' : PRODUCTS[m.p][0] === 'Vanilla Pods' ? pick(['Pods leaked', 'Pods leaked', 'Taste']) : pick(['Changed mind', 'Taste', 'Damaged', 'Wrong item']); returns.push([++back, id, m.p + 1, iso(Math.min(t + (6 + Math.floor(r() * 15)) * DAY, END - DAY)), m.q, reason, Math.round(m.q * m.price * (1 - discount / 100) * 100) / 100]); }
      }
    }
  }
  const targets: Cell[][] = [], old: Cell[][] = [];
  for (let m = 0; m < 23; m++) for (const region of REGIONS) {
    const month = iso(Date.UTC(2025, m, 1)), real = revenue.get(`${month.slice(0, 7)}|${region}`) ?? 0;
    targets.push([month, region, Math.round(real * (0.97 + r() * 0.1) / 100) * 100]);
    if (m < 17) old.push([month, region, Math.round(real * 1.056)]);
  }
  return {
    orders: { columns: ['order_id', 'customer_id', 'order_date', 'channel', 'status', 'discount_pct'], rows: orders },
    order_items: { columns: ['item_id', 'order_id', 'product_id', 'quantity', 'unit_price', 'unit_cost'], rows: items },
    customers: { columns: ['customer_id', 'full_name', 'email', 'segment', 'city', 'region', 'joined_on'], rows: customers },
    products: { columns: ['product_id', 'product', 'category', 'launched_on'], rows: PRODUCTS.map(([n, c, , , d], i) => [i + 1, n, c, d]) },
    deliveries: { columns: ['order_id', 'carrier', 'shipped_on', 'promised_on', 'delivered_on', 'arrived'], rows: deliveries },
    returns: { columns: ['return_id', 'order_id', 'product_id', 'returned_on', 'quantity', 'reason', 'refund'], rows: returns },
    targets: { columns: ['month', 'region', 'revenue_target'], rows: targets },
    sales_summary_old: { columns: ['month', 'region', 'sales'], rows: old },
  };
}

const NOTES: Record<string, { about: string; key?: string; avoid?: string; columns?: Record<string, string>; personal?: string[] }> = {
  orders: { about: 'One row for each order: who, when, where, and the discount.', key: 'order_id', columns: { status: 'completed, cancelled or test', discount_pct: 'Percent taken off the whole order', channel: 'Online, Cafe or Wholesale' } },
  order_items: { about: 'One row for each product in an order. Prices and costs live here.', key: 'item_id', columns: { unit_price: 'Price before the discount', unit_cost: 'What one unit cost to make' } },
  customers: { about: 'One row for each customer, with their region and type.', key: 'customer_id', personal: ['full_name', 'email'] },
  products: { about: 'The products and their categories.', key: 'product_id' },
  deliveries: { about: 'One row for each shipped order, with promised and real dates.', key: 'order_id' },
  returns: { about: 'One row for each returned product, with the reason.', key: 'return_id', columns: { quantity: 'Units sent back', refund: 'Money given back' } },
  targets: { about: 'The monthly sales target for each region.', columns: { month: 'First day of the month' } },
  sales_summary_old: { about: 'A monthly sales summary that someone built by hand.', avoid: 'It stops in May 2026 and counts cancelled and test orders, so its totals are too high.' },
};
const DONE = "orders[status] = \"completed\"";
export const SAMPLE_PARTS: Pick<Model, 'links' | 'metrics' | 'dims' | 'date' | 'rules' | 'own'> & { notes: typeof NOTES } = {
  notes: NOTES,
  links: [
    { from: 'order_items', fromCol: 'order_id', to: 'orders', toCol: 'order_id' }, { from: 'order_items', fromCol: 'product_id', to: 'products', toCol: 'product_id' }, { from: 'orders', fromCol: 'customer_id', to: 'customers', toCol: 'customer_id' },
    { from: 'deliveries', fromCol: 'order_id', to: 'orders', toCol: 'order_id' }, { from: 'returns', fromCol: 'order_id', to: 'orders', toCol: 'order_id' }, { from: 'returns', fromCol: 'product_id', to: 'products', toCol: 'product_id' },
    { from: 'orders', fromCol: 'order_id', to: 'deliveries', toCol: 'order_id', none: 'No delivery' },
  ],
  date: { table: 'orders', column: 'order_date' },
  rules: [{ table: 'orders', column: 'status', sql: "orders.status = 'completed'", why: 'Test and cancelled orders are in the same table. Without this filter, sales come out about 5% too high.' }],
  own: { targets: { date: 'targets.month', dims: { region: 'targets.region' } } },
  dims: [
    { id: 'region', name: 'Region', many: 'regions', words: ['region', 'regions', 'area', 'territory'], table: 'customers', column: 'region' },
    { id: 'channel', name: 'Channel', many: 'channels', words: ['channel', 'channels', 'online', 'cafe', 'store', 'stores'], table: 'orders', column: 'channel' },
    { id: 'segment', name: 'Customer type', many: 'customer types', words: ['segment', 'segments', 'customer type', 'subscriber', 'subscribers', 'one-time', 'one time', 'business customers'], table: 'customers', column: 'segment' },
    { id: 'category', name: 'Category', many: 'categories', words: ['category', 'categories', 'range'], table: 'products', column: 'category' },
    { id: 'product', name: 'Product', many: 'products', words: ['product', 'products', 'item', 'items', 'sku'], table: 'products', column: 'product' },
    { id: 'carrier', name: 'Carrier', many: 'carriers', words: ['carrier', 'carriers', 'courier', 'shipper'], table: 'deliveries', column: 'carrier' },
    { id: 'arrived', name: 'Delivery', many: 'delivery results', words: ['on time or late'], table: 'deliveries', column: 'arrived' },
    { id: 'reason', name: 'Return reason', many: 'return reasons', words: ['reason', 'reasons'], table: 'returns', column: 'reason' },
    { id: 'city', name: 'City', many: 'cities', words: ['city', 'cities'], table: 'customers', column: 'city' },
  ],
  metrics: [
    { id: 'revenue', name: 'Revenue', about: 'What customers paid for products, after discounts.', words: ['revenue', 'sales', 'turnover', 'income', 'top line'], format: 'money', good: 'up', fact: 'order_items', how: 'sum', row: 'order_items.quantity * order_items.unit_price * (1 - orders.discount_pct / 100.0)', drivers: ['orders', 'order_value', 'discount', 'return_rate'], dax: `CALCULATE(\n    SUMX(\n        order_items,\n        order_items[quantity] * order_items[unit_price] * (1 - RELATED(orders[discount_pct]) / 100)\n    ),\n    ${DONE}\n)`, act: 'Agree what a good month of revenue looks like, and look at it next to profit.' },
    { id: 'profit', name: 'Profit', about: 'Revenue minus what the products cost to make. Rent, pay and shipping are not in this data.', words: ['profit', 'profits', 'profitability', 'earnings', 'bottom line', 'making money', 'losing money'], format: 'money', good: 'up', fact: 'order_items', how: 'sum', row: 'order_items.quantity * (order_items.unit_price * (1 - orders.discount_pct / 100.0) - order_items.unit_cost)', drivers: ['discount', 'unit_cost', 'units'], dax: `CALCULATE(\n    SUMX(\n        order_items,\n        order_items[quantity] * (order_items[unit_price] * (1 - RELATED(orders[discount_pct]) / 100) - order_items[unit_cost])\n    ),\n    ${DONE}\n)`, act: 'Check profit, not only revenue, before a sales plan is called a success.' },
    { id: 'margin', name: 'Profit margin', about: 'The part of each sale that is left after product cost.', words: ['margin', 'margins'], format: 'percent', good: 'up', ratio: ['profit', 'revenue'], per: 100, drivers: ['discount', 'unit_cost'], dax: 'DIVIDE([Profit], [Revenue])', act: 'Set the lowest margin that a promotion may go to.' },
    { id: 'orders', name: 'Orders', about: 'How many completed orders were placed.', words: ['orders', 'order count', 'number of orders', 'transactions'], format: 'number', good: 'up', fact: 'orders', how: 'count', row: 'orders.order_id', dax: `CALCULATE(DISTINCTCOUNT(orders[order_id]), ${DONE})` },
    { id: 'units', name: 'Units sold', about: 'How many single products were sold.', words: ['units', 'volume', 'quantity'], format: 'number', good: 'up', fact: 'order_items', how: 'sum', row: 'order_items.quantity', dax: `CALCULATE(SUM(order_items[quantity]), ${DONE})` },
    { id: 'buyers', name: 'Active customers', about: 'How many different customers bought something.', words: ['customers', 'buyers', 'active customers', 'shoppers'], format: 'number', good: 'up', fact: 'orders', how: 'count', row: 'orders.customer_id', dax: `CALCULATE(DISTINCTCOUNT(orders[customer_id]), ${DONE})` },
    { id: 'order_value', name: 'Average order', about: 'Revenue divided by the number of orders.', words: ['average order', 'order value', 'aov', 'basket', 'basket size'], format: 'money', good: 'up', ratio: ['revenue', 'orders'], dax: 'DIVIDE([Revenue], [Orders])' },
    { id: 'customer_value', name: 'Revenue per customer', about: 'Revenue divided by the number of customers who bought.', words: ['worth', 'worth more', 'value of a customer', 'customer value', 'lifetime value', 'ltv', 'per customer', 'spend more', 'valuable'], format: 'money', good: 'up', ratio: ['revenue', 'buyers'], drivers: ['frequency', 'order_value', 'margin'], dax: 'DIVIDE([Revenue], [Active customers])', act: 'Compare what it costs to win each type of customer before moving any budget.' },
    { id: 'frequency', name: 'Orders per customer', about: 'How often each active customer ordered.', words: ['how often', 'frequency', 'repeat', 'loyalty', 'come back'], format: 'number', good: 'up', ratio: ['orders', 'buyers'], dax: 'DIVIDE([Orders], [Active customers])' },
    { id: 'given', name: 'Discounts given', about: 'The money taken off the full price.', words: ['discounts given', 'cost of discounts'], format: 'money', good: 'down', fact: 'order_items', how: 'sum', row: 'order_items.quantity * order_items.unit_price * orders.discount_pct / 100.0', dax: `CALCULATE(\n    SUMX(order_items, order_items[quantity] * order_items[unit_price] * RELATED(orders[discount_pct]) / 100),\n    ${DONE}\n)` },
    { id: 'gross', name: 'Sales at full price', about: 'What the same products would have brought in without discounts.', words: ['gross sales', 'full price'], format: 'money', good: 'up', fact: 'order_items', how: 'sum', row: 'order_items.quantity * order_items.unit_price', dax: `CALCULATE(SUMX(order_items, order_items[quantity] * order_items[unit_price]), ${DONE})` },
    { id: 'discount', name: 'Average discount', about: 'Discounts given as a part of sales at full price.', words: ['discount', 'discounts', 'discounting', 'promo', 'promos', 'promotion', 'promotions', 'sale prices'], format: 'percent', good: 'down', ratio: ['given', 'gross'], per: 100, dax: 'DIVIDE([Discounts given], [Sales at full price])', act: 'Cap the discount and try it in one region before repeating it.' },
    { id: 'made', name: 'Product cost', about: 'What the sold products cost to make.', words: ['costs', 'product cost', 'cogs'], format: 'money', good: 'down', fact: 'order_items', how: 'sum', row: 'order_items.quantity * order_items.unit_cost', dax: `CALCULATE(SUMX(order_items, order_items[quantity] * order_items[unit_cost]), ${DONE})` },
    { id: 'unit_cost', name: 'Cost per unit', about: 'Product cost divided by units sold. It also moves when people buy different products.', words: ['cost per unit', 'unit cost', 'bean prices', 'ingredient cost'], format: 'money', good: 'down', ratio: ['made', 'units'], dax: 'DIVIDE([Product cost], [Units sold])', act: 'Ask suppliers about the cost rise and check which products carry most of it.' },
    { id: 'back', name: 'Units returned', about: 'How many units were sent back, counted by the day they were ordered.', words: ['units returned', 'number of returns'], format: 'number', good: 'down', fact: 'returns', how: 'sum', row: 'returns.quantity', dax: `CALCULATE(SUM(returns[quantity]), ${DONE})` },
    { id: 'refunds', name: 'Refunds', about: 'Money given back for returned products.', words: ['refund', 'refunds'], format: 'money', good: 'down', fact: 'returns', how: 'sum', row: 'returns.refund', dax: `CALCULATE(SUM(returns[refund]), ${DONE})` },
    { id: 'return_rate', name: 'Return rate', about: 'Units returned as a part of units sold.', words: ['returns', 'return rate', 'returned', 'sent back', 'send back', 'returning products'], format: 'percent', good: 'down', ratio: ['back', 'units'], per: 100, drivers: ['late_rate', 'refunds'], dax: 'DIVIDE([Units returned], [Units sold])', act: 'Fix the product or the delivery problem behind the highest return rate first.' },
    { id: 'shipped', name: 'Deliveries', about: 'How many orders were shipped.', words: ['shipments', 'shipped orders'], format: 'number', good: 'up', fact: 'deliveries', how: 'count', row: 'deliveries.order_id', dax: `CALCULATE(COUNTROWS(deliveries), ${DONE})` },
    { id: 'late', name: 'Deliveries that were late', about: 'Deliveries that came after the promised day.', words: ['number of late deliveries'], format: 'number', good: 'down', fact: 'deliveries', how: 'sum', row: '(deliveries.delivered_on > deliveries.promised_on)', dax: `CALCULATE(\n    COUNTROWS(FILTER(deliveries, deliveries[delivered_on] > deliveries[promised_on])),\n    ${DONE}\n)` },
    { id: 'late_rate', name: 'Late delivery rate', about: 'Late deliveries as a part of all deliveries.', test: 'arrived', words: ['late deliveries', 'late', 'delivery', 'deliveries', 'shipping', 'delays', 'delayed', 'on time'], format: 'percent', good: 'down', ratio: ['late', 'shipped'], per: 100, dax: 'DIVIDE([Deliveries that were late], [Deliveries])', act: 'Talk to the carrier with the most late deliveries, and move some orders to another one.' },
    { id: 'target', name: 'Target', about: 'The sales target set for each region and month.', words: ['target', 'targets', 'plan', 'goal', 'goals', 'quota'], format: 'money', good: 'none', fact: 'targets', how: 'sum', row: 'targets.revenue_target', dax: 'SUM(targets[revenue_target])' },
  ],
};
export const REQUESTS = [
  { title: 'Profit in the West', from: 'Chief operating officer', text: 'Profit in the West looks off last quarter even though the stores say they were busy. What is going on? Is it the summer promo? I need something clear for the leadership meeting on Thursday.' },
  { title: 'Returns and deliveries', from: 'Head of operations', text: 'Returns keep going up this year and support is swamped. Which products are the problem, and are late deliveries to blame? Please send me a summary by Friday.' },
  { title: 'Are subscribers worth it?', from: 'Head of marketing', text: 'Are subscribers really worth more than one-time customers? We want to decide where to spend next year’s budget. Please compare them over the last 12 months.' },
];
