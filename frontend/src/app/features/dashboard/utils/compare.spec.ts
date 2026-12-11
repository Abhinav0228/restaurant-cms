import { change, changeText } from '@features/dashboard/utils/compare';

describe('change', () => {
  it('reports rises and falls as whole percentages', () => {
    expect(change(1120, 1000)).toEqual({ direction: 'up', pct: 12 });
    expect(change(750, 1000)).toEqual({ direction: 'down', pct: 25 });
    expect(change(3000, 1000)).toEqual({ direction: 'up', pct: 200 });
  });

  it('treats tiny movements as flat', () => {
    expect(change(1004, 1000)).toEqual({ direction: 'flat', pct: 0 });
    expect(change(996, 1000)).toEqual({ direction: 'flat', pct: 0 });
  });

  it('does not divide by an empty period', () => {
    expect(change(500, 0)).toEqual({ direction: 'new', pct: null });
    expect(change(0, 0)).toEqual({ direction: 'flat', pct: null });
  });
});

describe('changeText', () => {
  it('names the period it compares with', () => {
    expect(changeText({ direction: 'up', pct: 12 }, 7)).toBe('up 12% on the 7 days before');
    expect(changeText({ direction: 'down', pct: 3 }, 1)).toBe('down 3% on yesterday');
    expect(changeText({ direction: 'flat', pct: 0 }, 30)).toBe('level with the 30 days before');
    expect(changeText({ direction: 'new', pct: null }, 7)).toBe('no sales the 7 days before');
    expect(changeText({ direction: 'flat', pct: null }, 1)).toBe('no sales yesterday either');
  });
});
