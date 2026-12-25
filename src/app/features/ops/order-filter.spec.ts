import { Shipment } from '../../core/models/types';
import { filterOrders, EMPTY_FILTER, slaState, sortOrders } from './order-filter';

const H = 3_600_000;
const mk = (id: string, over: Partial<Shipment> = {}, from = 'JKT', to = 'SUB'): Shipment =>
  ({
    id, createdAt: 1000, service: 'regular', status: 'created', codIdr: 0, slaAt: 100 * H,
    sender: { name: 'Budi Santoso', hub: from }, receiver: { name: 'Siti Rahayu', hub: to },
    fee: { chargeableKg: 2, total: 50000 }, ...over,
  }) as unknown as Shipment;

describe('order filter', () => {
  const list = [mk('LJ1'), mk('LJ2', { codIdr: 5, status: 'delivery-failed', createdAt: 2000, fee: { chargeableKg: 9, total: 10 } as never }), mk('LJ3', { slaAt: 1 }, 'BDG', 'MLG')];

  it('filters by text, hub, cod and status', () => {
    expect(filterOrders(list, { ...EMPTY_FILTER, q: 'surabaya' }, 0).map((s) => s.id)).toEqual(['LJ1', 'LJ2']);
    expect(filterOrders(list, { ...EMPTY_FILTER, q: 'lj3' }, 0).length).toBe(1);
    expect(filterOrders(list, { ...EMPTY_FILTER, from: 'BDG' }, 0).length).toBe(1);
    expect(filterOrders(list, { ...EMPTY_FILTER, cod: true }, 0).map((s) => s.id)).toEqual(['LJ2']);
    expect(filterOrders(list, { ...EMPTY_FILTER, status: 'delivery-failed' }, 0).length).toBe(1);
  });

  it('late-only uses the sim clock', () => {
    expect(filterOrders(list, { ...EMPTY_FILTER, late: true }, 10 * H).map((s) => s.id)).toEqual(['LJ3']);
  });

  it('sla states', () => {
    expect(slaState(mk('a', { slaAt: 10 * H }), 20 * H)).toBe('late');
    expect(slaState(mk('a', { slaAt: 10 * H }), 5 * H)).toBe('risk');
    expect(slaState(mk('a', { slaAt: 10 * H }), 1 * H)).toBeNull();
    expect(slaState(mk('a', { slaAt: 10 * H, status: 'cancelled' }), 20 * H)).toBeNull();
  });

  it('sorts numerically and flips direction', () => {
    expect(sortOrders(list, 'weight', 'desc')[0].id).toBe('LJ2');
    expect(sortOrders(list, 'weight', 'asc')[2].id).toBe('LJ2');
    expect(sortOrders(list, 'createdAt', 'desc')[0].id).toBe('LJ2');
  });
});
