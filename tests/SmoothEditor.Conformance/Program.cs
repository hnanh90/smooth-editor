using System.Globalization;
using System.Text;
using System.Text.Json;
using Smooth;

// Checks SmoothContentPolicy.IsAllowedImageSrc / IsAllowedLinkHref against packages/core/spec/url-vectors.json,
// the same vectors the JS tests run against safeUrl / safeLinkUrl, and SmoothTheme.ToCssVariables() against
// packages/core/spec/theme-vectors.json (JS: themeToCssVariables). Exit code 0 only if every check passed.

var root = FindRepoRoot();
var vectorsPath = Path.Combine(root, "packages", "core", "spec", "url-vectors.json");
var themePath = Path.Combine(root, "packages", "core", "spec", "theme-vectors.json");
using var doc = JsonDocument.Parse(File.ReadAllBytes(vectorsPath));
using var themeDoc = JsonDocument.Parse(File.ReadAllBytes(themePath));

var passed = 0;
var failed = 0;

void Check(string name, bool ok)
{
    if (ok) { passed++; return; }
    failed++;
    Console.WriteLine($"FAIL {name}");
}

void CheckVectors(string list, Func<string?, bool> isAllowed)
{
    var vectors = doc.RootElement.GetProperty(list);
    if (vectors.GetArrayLength() == 0) Check($"{list}: no vectors loaded", false);
    foreach (var v in vectors.EnumerateArray())
    {
        var input = v.GetProperty("input").GetString(); // null is a vector too
        var expected = v.GetProperty("expected").ValueKind != JsonValueKind.Null;
        var actual = isAllowed(input);
        var note = v.TryGetProperty("note", out var n) ? n.GetString() : null;
        Check($"{list} {Escape(input)}: expected {Word(expected)}, got {Word(actual)} ({note})", actual == expected);
    }
}

CheckVectors("image", SmoothContentPolicy.IsAllowedImageSrc);
CheckVectors("link", SmoothContentPolicy.IsAllowedLinkHref);

// Unpaired surrogates cannot travel in the JSON file (System.Text.Json rejects them), so they live here.
// Keep in sync with packages/core/test/url.test.js.
const char hi = '\uD800', lo = '\uDC00';
foreach (var input in new[] { $"/img/{hi}.png", $"/img/{lo}.png", $"/{lo}{hi}", $"/a{hi}", $"https://example.com/{hi}" })
{
    Check($"image {Escape(input)}: unpaired surrogate must be rejected", !SmoothContentPolicy.IsAllowedImageSrc(input));
    Check($"link {Escape(input)}: unpaired surrogate must be rejected", !SmoothContentPolicy.IsAllowedLinkHref(input));
}
// A proper pair is fine.
Check("image /img/U+1F600.png: surrogate pair must be allowed", SmoothContentPolicy.IsAllowedImageSrc("/img/\U0001F600.png"));

// Theme variables: each vector's theme goes through System.Text.Json (web defaults: camelCase, case-insensitive),
// as a SmoothTheme parameter would.
void CheckTheme()
{
    var vectors = themeDoc.RootElement.GetProperty("vectors");
    if (vectors.GetArrayLength() == 0) Check("theme: no vectors loaded", false);
    foreach (var v in vectors.EnumerateArray())
    {
        var theme = JsonSerializer.Deserialize<SmoothTheme>(v.GetProperty("theme").GetRawText(), JsonSerializerOptions.Web)!;
        var expected = v.GetProperty("expected").GetString();
        var actual = theme.ToCssVariables();
        var note = v.TryGetProperty("note", out var n) ? n.GetString() : null;
        Check($"theme ({note}): expected {Escape(expected)}, got {Escape(actual)}", actual == expected);
    }
}

CheckTheme();

Console.WriteLine($"{passed} passed, {failed} failed ({vectorsPath}, {themePath})");
return failed == 0 ? 0 : 1;

static string Word(bool allowed) => allowed ? "allowed" : "rejected";

// Quotes the string and shows every non-printable-ASCII character as \uXXXX.
static string Escape(string? s)
{
    if (s is null) return "null";
    var sb = new StringBuilder("\"");
    foreach (var c in s)
    {
        if (c is >= ' ' and <= '~' && c != '"' && c != '\\') sb.Append(c);
        else sb.Append("\\u").Append(((int)c).ToString("X4", CultureInfo.InvariantCulture));
    }
    return sb.Append('"').ToString();
}

static string FindRepoRoot()
{
    for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
    {
        if (File.Exists(Path.Combine(dir.FullName, "SmoothEditor.slnx"))) return dir.FullName;
    }
    throw new InvalidOperationException($"SmoothEditor.slnx not found above {AppContext.BaseDirectory}");
}
