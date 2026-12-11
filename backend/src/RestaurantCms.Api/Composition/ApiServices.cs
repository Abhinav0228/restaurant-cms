using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Options;
using Npgsql;
using OpenTelemetry;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using RestaurantCms.Api.Caching;
using RestaurantCms.Api.Errors;
using RestaurantCms.Api.Security;
using RestaurantCms.Application;
using RestaurantCms.Infrastructure;
using RestaurantCms.Infrastructure.Caching;
using RestaurantCms.Infrastructure.Identity;
using RestaurantCms.Infrastructure.Realtime;

namespace RestaurantCms.Api.Composition;

public static class ApiServices
{
    public static WebApplicationBuilder AddApi(this WebApplicationBuilder builder)
    {
        var services = builder.Services;
        var config = builder.Configuration;

        services.AddApplication();
        services.AddInfrastructure(config, runHangfireServer: config.GetValue("Hangfire:RunServer", true));

        // JSON: enums as strings everywhere (HTTP and SignalR)
        services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
        services.AddSignalR().AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

        // Auth: JWT bearer (SignalR passes the token in the query string)
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<IOptions<JwtOptions>>((bearer, jwt) =>
            {
                bearer.MapInboundClaims = false;
                bearer.TokenValidationParameters = jwt.Value.ValidationParameters();
                bearer.Events = new JwtBearerEvents
                {
                    OnMessageReceived = ctx =>
                    {
                        var token = ctx.Request.Query["access_token"];
                        if (!string.IsNullOrEmpty(token) && ctx.HttpContext.Request.Path.StartsWithSegments(OrdersHub.Path))
                            ctx.Token = token;
                        return Task.CompletedTask;
                    }
                };
            });
        Policies.Configure(services.AddAuthorizationBuilder());

        // Errors, docs, health
        services.AddProblemDetails();
        services.AddExceptionHandler<GlobalExceptionHandler>();
        services.AddOpenApi();
        services.AddMemoryCache();

        services.AddCors(o => o.AddDefaultPolicy(p => p
            .WithOrigins(config.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:4200"])
            .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

        // Behind nginx every request comes from the proxy. Trust its X-Forwarded-For/-Proto (and only its),
        // so rate limits see the real client and HSTS / secure cookies know the request was HTTPS.
        services.Configure<ForwardedHeadersOptions>(o =>
        {
            o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            o.ForwardLimit = 1;
            foreach (var cidr in config.GetSection("ForwardedHeaders:KnownNetworks").Get<string[]>() ?? [])
                o.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(cidr));
            foreach (var ip in config.GetSection("ForwardedHeaders:KnownProxies").Get<string[]>() ?? [])
                o.KnownProxies.Add(System.Net.IPAddress.Parse(ip));
        });

        // Rate limits. Keys use the real client IP (see forwarded headers) and the lower-cased slug,
        // so "Ember-Oak" and "ember-oak" share a bucket.
        services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            static string Client(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
            static string Tenant(HttpContext ctx) => ctx.GetRouteValue("tenant")?.ToString()?.ToLowerInvariant() ?? "";

            // Backstop for every request (including unknown slugs and staff routes): per client IP.
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx => RateLimitPartition.GetTokenBucketLimiter(
                Client(ctx), _ => new TokenBucketRateLimiterOptions
                {
                    TokenLimit = 600, TokensPerPeriod = 300, ReplenishmentPeriod = TimeSpan.FromSeconds(30), QueueLimit = 0
                }));
            // Guest reads (menu, table status polling): generous, so a full dining room on one Wi-Fi still works.
            o.AddPolicy(Policies.PublicRateLimit, ctx => RateLimitPartition.GetTokenBucketLimiter(
                $"{Tenant(ctx)}|{Client(ctx)}", _ => new TokenBucketRateLimiterOptions
                {
                    TokenLimit = 300, TokensPerPeriod = 150, ReplenishmentPeriod = TimeSpan.FromSeconds(30), QueueLimit = 0
                }));
            // Guest writes (QR orders, reservations): tight.
            o.AddPolicy(Policies.PublicWriteRateLimit, ctx => RateLimitPartition.GetFixedWindowLimiter(
                $"{Tenant(ctx)}|{Client(ctx)}",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
            // Sign-in attempts per client IP. LoginThrottle adds a per-account lockout on top.
            var loginsPerMinute = config.GetValue("RateLimits:LoginsPerMinute", 10);
            o.AddPolicy(Policies.LoginRateLimit, ctx => RateLimitPartition.GetFixedWindowLimiter(
                Client(ctx), _ => new FixedWindowRateLimiterOptions { PermitLimit = loginsPerMinute, Window = TimeSpan.FromMinutes(1) }));
        });
        services.AddSingleton<LoginThrottle>();

        // Output cache for the public menu, evicted per restaurant on change
        services.AddOutputCache(o => o.AddPolicy(PublicMenuCachePolicy.Name, new PublicMenuCachePolicy()));
        services.AddSingleton<ITenantCacheInvalidator, OutputCacheInvalidator>();

        // Observability: traces + metrics; exported when OTEL_EXPORTER_OTLP_ENDPOINT is set
        var otel = services.AddOpenTelemetry()
            .ConfigureResource(r => r.AddService("restaurant-cms-api"))
            .WithTracing(t => t.AddAspNetCoreInstrumentation().AddHttpClientInstrumentation().AddNpgsql())
            .WithMetrics(m => m.AddAspNetCoreInstrumentation().AddHttpClientInstrumentation().AddRuntimeInstrumentationIfAvailable());
        if (!string.IsNullOrWhiteSpace(config["OTEL_EXPORTER_OTLP_ENDPOINT"]))
            otel.UseOtlpExporter();

        return builder;
    }

    private static MeterProviderBuilder AddRuntimeInstrumentationIfAvailable(this MeterProviderBuilder m) =>
        m.AddMeter("System.Runtime");
}
