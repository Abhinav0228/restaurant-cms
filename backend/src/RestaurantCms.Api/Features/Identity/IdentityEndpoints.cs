using RestaurantCms.Api.Endpoints;
using RestaurantCms.Api.Security;
using RestaurantCms.Application.Abstractions;
using RestaurantCms.Application.Features.Identity;

namespace RestaurantCms.Api.Features.Identity;

public sealed class IdentityEndpoints : IEndpointModule
{
    public void Map(ApiRoutes routes)
    {
        routes.Anonymous.MapPost("/auth/login", async (Login.Command body, ICommandHandler<Login.Command, LoginResponse> h,
                LoginThrottle throttle, HttpContext http, CancellationToken ct) =>
            {
                var email = body.Email ?? "";
                if (throttle.RetryAfter(email) is { } wait)
                {
                    http.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString();
                    return Results.Problem(title: "Too many failed sign-in attempts. Try again later.",
                        statusCode: StatusCodes.Status429TooManyRequests);
                }
                var result = await h.Handle(body, ct);
                if (result.IsSuccess) throttle.Succeeded(email);
                else throttle.Failed(email);
                return result.ToOk();
            })
            .WithTags("Auth").RequireRateLimiting(Policies.LoginRateLimit);

        var staff = routes.Staff.MapGroup("/staff").WithTags("Staff").RequireAuthorization(Policies.Admin);
        staff.MapGet("", async (IQueryHandler<GetStaff.Query, IReadOnlyList<StaffDto>> h, CancellationToken ct) =>
            (await h.Handle(new GetStaff.Query(), ct)).ToOk());
        staff.MapPost("", async (CreateStaff.Command body, ICommandHandler<CreateStaff.Command, StaffDto> h, CancellationToken ct) =>
            (await h.Handle(body, ct)).ToCreated(u => $"/api/v1/staff/{u.Id}"));
    }
}
