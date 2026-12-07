using System.Text;
using System.Text.Json.Serialization;

namespace Smooth;

/// <summary>
/// Colors and shape of the content. Leave a value null to keep the package default.
/// Class mode: becomes <c>--se-*</c> CSS variables (SmoothContent and the editor apply them for you).
/// Inline mode: the values are written into the saved HTML.
/// </summary>
public sealed class SmoothTheme
{
    public string? Text { get; set; }
    public string? Muted { get; set; }
    public string? Border { get; set; }
    public string? BorderStrong { get; set; }
    public string? Surface { get; set; }
    public string? SurfaceAlt { get; set; }
    public string? Accent { get; set; }
    /// <summary>Corner radius of callouts, images and sliders, e.g. "12px".</summary>
    public string? Radius { get; set; }
    /// <summary>Font family of the content. Null inherits the page font.</summary>
    public string? Font { get; set; }
    public string? MonoFont { get; set; }
    /// <summary>Gap between images in a grid, e.g. "8px".</summary>
    public string? Gap { get; set; }

    /// <summary>Badge and callout colors by variant name (see <see cref="SmoothVariants"/>). Keys must be lower case.</summary>
    public Dictionary<string, SmoothVariantColors>? Variants { get; set; }

    /// <summary>The theme as a <c>style</c> attribute value of <c>--se-*</c> variables. Unsafe values are skipped.</summary>
    public string ToCssVariables()
    {
        var sb = new StringBuilder();
        void Add(string name, string? value)
        {
            if (IsSafe(value)) sb.Append("--se-").Append(name).Append(':').Append(value).Append(';');
        }

        Add("text", Text);
        Add("muted", Muted);
        Add("border", Border);
        Add("border-strong", BorderStrong);
        Add("surface", Surface);
        Add("surface-alt", SurfaceAlt);
        Add("accent", Accent);
        Add("radius", Radius);
        Add("font", Font);
        Add("mono-font", MonoFont);
        Add("gap", Gap);
        if (Variants is not null)
        {
            foreach (var (name, colors) in Variants)
            {
                if (colors is null || !IsSafeName(name)) continue;
                Add($"{name}-bg", colors.Bg);
                Add($"{name}-fg", colors.Fg);
                Add($"{name}-border", colors.Border);
            }
        }
        return sb.ToString();
    }

    private static bool IsSafe(string? value) =>
        !string.IsNullOrWhiteSpace(value) && value.IndexOfAny([';', '{', '}', '<', '>', '\\']) < 0;

    private static bool IsSafeName(string name) =>
        name.Length > 0 && name.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-');
}

public sealed class SmoothVariantColors
{
    [JsonPropertyName("bg")] public string? Bg { get; set; }
    [JsonPropertyName("fg")] public string? Fg { get; set; }
    [JsonPropertyName("border")] public string? Border { get; set; }
}
