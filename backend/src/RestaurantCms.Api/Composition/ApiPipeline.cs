using Hangfire;
using RestaurantCms.Api.Endpoints;
using RestaurantCms.Api.Security;
using RestaurantCms.Api.Tenancy;
using RestaurantCms.Infrastructure.Jobs;
using RestaurantCms.Infrastructure.Realtime;
using RestaurantCms.Infrastructure.Seeding;
using Scalar.AspNetCore;

namespace RestaurantCms.Api.Composition;

public static class ApiPipeline
{
    public static async Task<WebApplication> UseApiAsync(this WebApplication app)
    {
        // Database + jobs
        var seeder = app.Services.GetRequiredService<DbSeeder>();
        await seeder.MigrateAsync();
        // Demo accounts share a published password, so they must never reach a real deployment.
        var demoAllowed = app.Environment.IsDevelopment() || app.Environment.IsEnvironment("Testing");
        var demoAsked = app.Configuration.GetValue("Seed:Demo", false);
        if (demoAsked && !demoAllowed)
            throw new InvalidOperationException("Seed:Demo is only allowed in Development or Testing. Use Bootstrap:PlatformAdmin* to create the first admin.");
        if (app.Environment.IsDevelopment() || demoAsked)
            await seeder.SeedDemoAsync();
        await seeder.BootstrapPlatformAdminAsync();
        RecurringJobs.Register(app.Services.GetRequiredService<IRecurringJobManager>());

        app.UseForwardedHeaders(); // first: everything after sees the real client IP and scheme
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        if (!app.Environment.IsDevelopment()) app.UseHsts();
        app.UseMiddleware<SecurityHeadersMiddleware>();

        app.UseRouting();
        app.UseRateLimiter(); // before tenant lookup, so floods of made-up slugs are throttled before they hit the database
        app.UseCors();
        app.UseAuthentication();
        app.UseMiddleware<TenantResolutionMiddleware>(); // needs route values + the signed-in user
        app.UseAuthorization();
        app.UseOutputCache();

        // The API map (including /platform routes) is only published where developers need it.
        if (app.Environment.IsDevelopment())
        {
            app.MapOpenApi();
            app.MapScalarApiReference(o => o.WithTitle("Restaurant CMS API"));
        }
        app.MapHealthChecks("/health");
        app.MapHangfireDashboard("/hangfire", new DashboardOptions
        {
            DashboardTitle = "Restaurant CMS · Jobs",
            Authorization = [],
            AsyncAuthorization = [new HangfireDashboardAuth(app.Environment)]
        });
        app.MapHub<OrdersHub>(OrdersHub.Path);
        app.MapEndpointModules();
        return app;
    }
}
