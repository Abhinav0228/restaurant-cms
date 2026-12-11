using RestaurantCms.Application.Abstractions;
using RestaurantCms.Application.Common;
using RestaurantCms.Domain;
using RestaurantCms.Domain.Common;
using RestaurantCms.Domain.Orders;
using RestaurantCms.Domain.Reporting;

namespace RestaurantCms.Application.Features.Dashboard;

/// <summary>Sales over the last <c>Days</c> days (today included) next to the same number of days before them.</summary>
public sealed record SalesRangeDto(int Days, DateOnly From, DateOnly To, decimal Revenue, int Orders, decimal AverageTicket,
    decimal PreviousRevenue, int PreviousOrders, IReadOnlyList<DailyPoint> Daily, IReadOnlyList<TopSeller> TopItems);

public static class GetSalesRange
{
    public const int MaxDays = 90;

    public sealed record Query(int Days) : IQuery<SalesRangeDto>;

    internal sealed class Validator : Validator<Query>
    {
        public Validator() => Range("days", q => q.Days, 1, MaxDays);
    }

    /// <summary>
    /// Past days come from the nightly sales snapshots; today is counted live from its orders, so the
    /// figures match the "today" headline on the dashboard.
    /// </summary>
    internal sealed class Handler(IOrderRepository orders, ISalesSnapshotRepository snapshots, ISettingsRepository settings,
        IClock clock) : IQueryHandler<Query, SalesRangeDto>
    {
        public async Task<Result<SalesRangeDto>> Handle(Query query, CancellationToken ct)
        {
            var s = await settings.GetAsync(ct);
            var tz = TimeZoneInfo.FindSystemTimeZoneById(s.TimeZoneId);
            var today = s.LocalDate(clock.UtcNow);
            var from = today.AddDays(1 - query.Days);
            var previousFrom = from.AddDays(-query.Days);

            var (fromUtc, toUtc) = Reporting.DayRangeUtc(today, tz);
            var billable = (await orders.GetPlacedBetweenAsync(fromUtc, toUtc, ct)).Where(o => o.Status != OrderStatus.Cancelled).ToList();
            var history = await snapshots.GetRangeAsync(previousFrom, today.AddDays(-1), ct);

            var daily = Enumerable.Range(0, query.Days).Select(i => from.AddDays(i)).Select(d =>
            {
                if (d == today) return new DailyPoint(d, billable.Count, billable.Sum(o => o.Total));
                var snap = history.FirstOrDefault(h => h.Date == d);
                return new DailyPoint(d, snap?.OrderCount ?? 0, snap?.Revenue ?? 0);
            }).ToList();
            var previous = history.Where(h => h.Date < from).ToList();

            var revenue = daily.Sum(p => p.Revenue);
            var count = daily.Sum(p => p.Orders);
            var top = history.Where(h => h.Date >= from).SelectMany(h => h.TopItems)
                .Concat(Reporting.TopSellers(billable, int.MaxValue))
                .GroupBy(t => t.Name)
                .Select(g => new TopSeller(g.Key, g.Sum(t => t.Quantity), g.Sum(t => t.Revenue)))
                .OrderByDescending(t => t.Quantity).ThenByDescending(t => t.Revenue)
                .Take(5).ToList();

            return new SalesRangeDto(query.Days, from, today, revenue, count, count == 0 ? 0 : Money.Round(revenue / count),
                previous.Sum(h => h.Revenue), previous.Sum(h => h.OrderCount), daily, top);
        }
    }
}
