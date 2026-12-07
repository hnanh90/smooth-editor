namespace Smooth;

// SmoothBlocks, SmoothVariants and the other value lists are generated from packages/core/spec/enums.json
// (Generated/SmoothEnums.g.cs).

/// <summary>How the editor writes its HTML.</summary>
public enum SmoothOutputMode
{
    /// <summary>Classes only (<c>se-*</c>). The page that displays it must load smooth-content.css. Smallest HTML; restyle every article by editing one file.</summary>
    Classes,

    /// <summary>Classes plus inline <c>style</c> attributes, so the HTML keeps its look anywhere (another site, a newsletter). Theme changes only apply to content saved afterwards.</summary>
    Inline,
}
