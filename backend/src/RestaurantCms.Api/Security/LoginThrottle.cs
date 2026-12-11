using Microsoft.Extensions.Caching.Memory;

namespace RestaurantCms.Api.Security;

/// <summary>
/// Locks an account out of sign-in for a while after repeated failures, whichever IPs they come from.
/// The per-IP rate limit alone doesn't stop a password-guessing botnet aimed at one account.
/// In-process: with several API instances, each keeps its own count (still a hard ceiling per instance).
/// </summary>
public sealed class LoginThrottle(IMemoryCache cache)
{
    private readonly TimeProvider clock = TimeProvider.System;

    public const int MaxFailures = 5;
    public static readonly TimeSpan Window = TimeSpan.FromMinutes(15);

    private sealed class Entry
    {
        public int Failures;
        public DateTimeOffset? LockedUntil;
    }

    private static string Key(string email) => "login-fail:" + email.Trim().ToLowerInvariant();

    /// <summary>When the account is locked, how long until it can try again.</summary>
    public TimeSpan? RetryAfter(string email)
    {
        if (!cache.TryGetValue<Entry>(Key(email), out var e) || e?.LockedUntil is not { } until) return null;
        var left = until - clock.GetUtcNow();
        return left > TimeSpan.Zero ? left : null;
    }

    public void Failed(string email)
    {
        var entry = cache.GetOrCreate(Key(email), c =>
        {
            c.AbsoluteExpirationRelativeToNow = Window;
            c.Size = 1;
            return new Entry();
        })!;
        lock (entry)
        {
            entry.Failures++;
            if (entry.Failures >= MaxFailures) entry.LockedUntil = clock.GetUtcNow() + Window;
        }
    }

    public void Succeeded(string email) => cache.Remove(Key(email));
}
