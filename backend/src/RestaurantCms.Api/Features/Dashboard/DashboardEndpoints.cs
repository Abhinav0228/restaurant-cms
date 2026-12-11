using RestaurantCms.Api.Endpoints;
using RestaurantCms.Api.Security;
using RestaurantCms.Application.Abstractions;
using RestaurantCms.Application.Features.Dashboard;

namespace RestaurantCms.Api.Features.Dashboard;

public sealed class DashboardEndpoints : IEndpointModule
{
    public void Map(ApiRoutes routes)
    {
        routes.Staff.MapGet("/dashboard", async (IQueryHandler<GetDashboard.Query, DashboardDto> h, CancellationToken ct) =>
                (await h.Handle(new GetDashboard.Query(), ct)).ToOk())
            .WithTags("Dashboard").RequireAuthorization(Policies.Floor);

        routes.Staff.MapGet("/dashboard/sales", async (int? days, IQueryHandler<GetSalesRange.Query, SalesRangeDto> h, CancellationToken ct) =>
                (await h.Handle(new GetSalesRange.Query(days ?? 7), ct)).ToOk())
            .WithTags("Dashboard").RequireAuthorization(Policies.Floor);
    }
}
