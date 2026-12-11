namespace RestaurantCms.Api.Security;

/// <summary>
/// Baseline security headers on every API response (nginx adds the page-level CSP for the web app).
/// Signed-in responses also get Cache-Control: no-store, so staff data never lands in a shared or browser cache.
/// </summary>
public sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext http)
    {
        http.Response.OnStarting(() =>
        {
            var h = http.Response.Headers;
            h.XContentTypeOptions = "nosniff";
            h.XFrameOptions = "DENY";
            h["Referrer-Policy"] = "no-referrer";
            // JSON is never a document; if one is opened directly, it can't run or load anything.
            if (!http.Request.Path.StartsWithSegments("/hangfire") && !http.Request.Path.StartsWithSegments("/scalar"))
                h.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
            if (http.Request.Headers.Authorization.Count > 0 || http.Request.Cookies.Count > 0)
                h.CacheControl = "no-store";
            return Task.CompletedTask;
        });
        return next(http);
    }
}
