using System.Text.RegularExpressions;

namespace Smooth;

/// <summary>
/// What SmoothEditor HTML contains, for configuring your HTML sanitizer.
/// Always sanitize editor HTML on the server before saving and before rendering it:
/// the browser can send anything. See README "Sanitizing" for a Ganss.Xss HtmlSanitizer example.
/// </summary>
public static partial class SmoothContentPolicy
{
    // ClassPrefix, AllowedTags, AllowedAttributes, AllowedSchemes and AllowedCssProperties are generated from
    // packages/core/spec/content-policy.json (Generated/SmoothContentPolicy.g.cs).

    /// <summary>True for class names the editor writes (<c>se-*</c>).</summary>
    public static bool IsAllowedClass(string className) =>
        className.StartsWith(ClassPrefix, StringComparison.Ordinal) && className.Length > ClassPrefix.Length;

    // URL rule. Same rule as safeUrl() / safeLinkUrl() in packages/core/src/util.js; both must pass
    // packages/core/spec/url-vectors.json. To change the rule, change the vectors first.
    //  1. Trim invisible characters from both ends: U+0000-U+0020, U+007F-U+00A0, U+00AD, U+1680, U+180E,
    //     U+2000-U+200F, U+2028-U+202F, U+205F-U+2064, U+3000, U+FEFF. Reject an empty result.
    //  2. Reject any of those characters inside, any `\`, any unpaired surrogate, and more than 4096 characters.
    //  3. Allow a site-relative path: `/` not followed by `/` or `\` (`/` alone is allowed).
    //  4. Otherwise require `http://` or `https://` (any case), then an authority made of
    //     - a host name: dot-separated non-empty labels of ASCII letters, digits, `-` and `_`. Hosts are ASCII only
    //       (new URL() and .NET disagree on Unicode hosts), so write an internationalised host in its xn-- form.
    //       If the last label is all digits or `0x...`, the host must be a dotted-decimal IPv4 address
    //       (0-255, no leading zeros);
    //     - or an IPv6 literal: `[`, hex digits, `:` and `.`, `]`;
    //     - then an optional `:port` of 1-5 digits. So no `@` (user info) and no `%`.
    //     The whole value must then parse as an absolute http(s) URL with a non-empty host
    //     (`Uri.TryCreate` here; `new URL()` in JS).
    //  5. Links only: also allow `mailto:` and `tel:` (any case) followed by at least one character.
    // The http(s) checks run after the site-path check, so Unix-style paths never reach Uri.TryCreate
    // (on Linux it would read "/x" as a file:// URI).

    private const int MaxUrlLength = 4096;

    /// <summary>
    /// True for an <c>img src</c> the editor accepts: an http(s) URL or a site-relative path
    /// (see the URL rule in <c>packages/core/spec/url-vectors.json</c>). Surrounding whitespace is ignored.
    /// </summary>
    public static bool IsAllowedImageSrc(string? src) =>
        CleanUrl(src) is { } url && (IsSitePath(url) || IsHttpUrl(url));

    /// <summary>
    /// True for a link <c>href</c> the editor accepts: what <see cref="IsAllowedImageSrc"/> allows,
    /// plus <c>mailto:</c> and <c>tel:</c>. Surrounding whitespace is ignored.
    /// </summary>
    public static bool IsAllowedLinkHref(string? href) =>
        CleanUrl(href) is { } url && (IsSitePath(url) || LinkScheme().IsMatch(url) || IsHttpUrl(url));

    /// <summary>Controls, spaces and invisible format characters (step 1 of the URL rule).</summary>
    private static bool IsInvisible(char c) =>
        c <= 0x20 ||
        (c >= 0x7f && c <= 0xa0) ||
        c == 0xad ||
        c == 0x1680 ||
        c == 0x180e ||
        (c >= 0x2000 && c <= 0x200f) ||
        (c >= 0x2028 && c <= 0x202f) ||
        (c >= 0x205f && c <= 0x2064) ||
        c == 0x3000 ||
        c == 0xfeff;

    /// <summary>Steps 1-2 of the URL rule: the trimmed value, or null when it is empty or has a forbidden character.</summary>
    private static string? CleanUrl(string? value)
    {
        if (value is null) return null;
        int start = 0, end = value.Length;
        while (start < end && IsInvisible(value[start])) start++;
        while (end > start && IsInvisible(value[end - 1])) end--;
        if (start == end || end - start > MaxUrlLength) return null;
        for (var i = start; i < end; i++)
        {
            var c = value[i];
            if (IsInvisible(c) || c == '\\') return null;
            if (char.IsHighSurrogate(c))
            {
                if (i + 1 >= end || !char.IsLowSurrogate(value[i + 1])) return null;
                i++;
            }
            else if (char.IsLowSurrogate(c))
            {
                return null;
            }
        }
        return value[start..end];
    }

    private static bool IsSitePath(string url) => url[0] == '/' && (url.Length == 1 || url[1] != '/');

    private static bool IsHttpUrl(string url)
    {
        var m = HttpAuthority().Match(url);
        if (!m.Success || !IsAllowedAuthority(m.Groups[1].Value)) return false;
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return false;
        if (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) return false;
        return !string.IsNullOrEmpty(uri.Host);
    }

    private static bool IsAllowedAuthority(string authority)
    {
        if (Ipv6Authority().IsMatch(authority)) return true;
        var m = NameAuthority().Match(authority);
        if (!m.Success) return false;
        var host = m.Groups[1].Value;
        return !NumericLastLabel().IsMatch(host) || Ipv4().IsMatch(host);
    }

    // Explicit letter classes instead of IgnoreCase, so case folding cannot differ from JS.
    [GeneratedRegex(@"^[Hh][Tt][Tt][Pp][Ss]?://([^/?#]*)", RegexOptions.CultureInvariant)]
    private static partial Regex HttpAuthority();

    [GeneratedRegex(@"^\[[0-9A-Fa-f:.]+\](?::[0-9]{1,5})?\z", RegexOptions.CultureInvariant)]
    private static partial Regex Ipv6Authority();

    [GeneratedRegex(@"^([A-Za-z0-9_\-]+(?:\.[A-Za-z0-9_\-]+)*)(?::[0-9]{1,5})?\z", RegexOptions.CultureInvariant)]
    private static partial Regex NameAuthority();

    [GeneratedRegex(@"(?:^|\.)(?:[0-9]+|0[xX][0-9A-Fa-f]*)\z", RegexOptions.CultureInvariant)]
    private static partial Regex NumericLastLabel();

    [GeneratedRegex(@"^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])\z", RegexOptions.CultureInvariant)]
    private static partial Regex Ipv4();

    [GeneratedRegex(@"^(?:[Mm][Aa][Ii][Ll][Tt][Oo]|[Tt][Ee][Ll]):.", RegexOptions.CultureInvariant)]
    private static partial Regex LinkScheme();
}
