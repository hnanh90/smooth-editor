using System.ComponentModel;
using System.Linq.Expressions;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;

namespace Smooth;

/// <summary>
/// Block-based rich text editor. Needs an interactive render mode (e.g. <c>@rendermode InteractiveServer</c>).
/// <code>&lt;SmoothEditor @bind-Value="article.Body" Labels="SmoothEditorLabels.Vietnamese" /&gt;</code>
/// </summary>
public partial class SmoothEditor : ComponentBase, IAsyncDisposable
{
    private const string ModulePath = "./_content/SmoothEditor/smooth-editor.js";

    [Inject] private IJSRuntime JS { get; set; } = default!;

    /// <summary>The HTML. Updated a moment after typing stops (see <see cref="ChangeDelay"/>) and when the editor loses focus.</summary>
    [Parameter] public string? Value { get; set; }
    [Parameter] public EventCallback<string?> ValueChanged { get; set; }
    [Parameter] public Expression<Func<string?>>? ValueExpression { get; set; }

    [Parameter] public SmoothOutputMode OutputMode { get; set; } = SmoothOutputMode.Classes;

    /// <summary>The blocks offered. Changing it after the editor started only narrows the toolbar: blocks not loaded at start stay unavailable.</summary>
    [Parameter] public SmoothBlocks Blocks { get; set; } = SmoothBlocks.All;

    /// <summary>Theme of the editor frame and the inline output. The editor applies it to its frame inside the wrapper.</summary>
    [Parameter] public SmoothTheme? Theme { get; set; }
    [Parameter] public SmoothEditorLabels? Labels { get; set; }
    [Parameter] public string? Placeholder { get; set; }
    [Parameter] public bool ReadOnly { get; set; }

    /// <summary>Minimum height of the writing area, any CSS length.</summary>
    [Parameter] public string MinHeight { get; set; } = "240px";

    /// <summary>Milliseconds after the last keystroke before <see cref="ValueChanged"/> fires. Read when the editor starts.</summary>
    [Parameter] public int ChangeDelay { get; set; } = 300;

    /// <summary>Largest HTML the component will read back from the browser, in bytes.</summary>
    [Parameter] public long MaxHtmlBytes { get; set; } = 2 * 1024 * 1024;

    /// <summary>
    /// Enables Upload in the image grid, slider and media dialogs. The handler receives a real <see cref="IBrowserFile"/>
    /// from a hidden <c>InputFile</c>, so <c>RequestImageFileAsync</c> works. Return a URL (<c>https://…</c> or
    /// <c>/path</c>), or null. <see cref="MaxUploadBytes"/> is checked on the picked file before the handler runs.
    /// </summary>
    [Parameter] public Func<IBrowserFile, Task<string?>>? OnUploadImage { get; set; }

    /// <summary>Largest picked file passed to <see cref="OnUploadImage"/>, in bytes; larger files are reported as failed uploads.</summary>
    [Parameter] public long MaxUploadBytes { get; set; } = 10 * 1024 * 1024;

    /// <summary>Require alt text for every image in the dialogs.</summary>
    [Parameter] public bool RequireAltText { get; set; } = true;

    /// <summary>CSS classes of the wrapper <c>div.se-editor-root</c>. The editor frame inside it is <c>.se-editor</c>.</summary>
    [Parameter] public string? Class { get; set; }

    /// <summary>Extra attributes, rendered on the wrapper <c>div.se-editor-root</c>.</summary>
    [Parameter(CaptureUnmatchedValues = true)] public IReadOnlyDictionary<string, object>? AdditionalAttributes { get; set; }

    private ElementReference _mount;
    private InputFile? _imagesInput;
    private InputFile? _imageInput;
    private IJSObjectReference? _module;
    private DotNetObjectReference<SmoothEditor>? _self;
    private int _id;
    private string? _current;
    private bool _disposed;
    private bool _starting; // the module is loading or create is running

    // What the editor was last given, so SendChangesAsync sends only what changed.
    private SmoothOutputMode _appliedMode;
    private SmoothTheme? _appliedTheme;
    private bool _appliedReadOnly;
    private SmoothEditorLabels? _appliedLabels;
    private string? _appliedPlaceholder;
    private SmoothBlocks _appliedBlocks;
    private bool _appliedRequireAlt;
    private bool _appliedUpload;

    // The upload the JS dialog started (BeginUpload), if any.
    private int? _uploadToken;
    private int _uploadMax = 1;

    private SmoothEditorLabels L => Labels ?? SmoothEditorLabels.English;
    private bool Ready => _module is not null && _id > 0 && !_disposed;

    private string RootClass
    {
        get
        {
            var css = ReadOnly ? "se-editor-root se-editor-root--readonly" : "se-editor-root";
            return string.IsNullOrWhiteSpace(Class) ? css : $"{css} {Class}";
        }
    }

    // The frame inside the mount inherits it; the theme is set on the frame by JS.
    private string RootStyle => $"--se-min-height:{MinHeight};";

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender) return;

        _starting = true;
        try
        {
            await StartAsync();
        }
        finally
        {
            _starting = false;
            // Disposed while starting: DisposeAsync left the cleanup to this method.
            if (_disposed) await ReleaseAsync();
        }

        // OnParametersSetAsync skips everything until the editor exists, so send what changed meanwhile.
        await SendChangesAsync();
    }

    private async Task StartAsync()
    {
        _module = await JS.InvokeAsync<IJSObjectReference>("import", ModulePath);
        if (_disposed) return;
        _self = DotNetObjectReference.Create(this);
        _current = Value ?? "";
        _appliedMode = OutputMode;
        _appliedTheme = Theme;
        _appliedReadOnly = ReadOnly;
        _appliedLabels = L;
        _appliedPlaceholder = Placeholder;
        _appliedBlocks = Blocks;
        _appliedRequireAlt = RequireAltText;
        _appliedUpload = OnUploadImage is not null;

        _id = await _module.InvokeAsync<int>("create", _mount, new
        {
            html = _current,
            outputMode = ModeName(OutputMode),
            blocks = SmoothBlockNames.From(Blocks).ToArray(),
            placeholder = Placeholder ?? "",
            theme = Theme,
            labels = L, // every label (camelCase JSON keys, the same as packages/core/locales)
            readOnly = ReadOnly,
            debounce = ChangeDelay,
            requireAltText = RequireAltText,
            upload = OnUploadImage is not null,
        }, _self, _imagesInput?.Element, _imageInput?.Element);
    }

    protected override Task OnParametersSetAsync() => SendChangesAsync();

    /// <summary>Sends the parameters that differ from what the editor was last given: Value through setHtml, options through setOptions.</summary>
    private async Task SendChangesAsync()
    {
        if (!Ready) return;

        // The parent changed Value (e.g. loaded another article): push it into the editor.
        if (!string.Equals(Value ?? "", _current ?? "", StringComparison.Ordinal))
        {
            _current = Value ?? "";
            await _module!.InvokeVoidAsync("setHtml", _id, _current);
        }

        // Only the options that changed (Labels is about 3 KB, so it is sent only when it changed).
        var changed = new Dictionary<string, object?>();
        if (OutputMode != _appliedMode) changed["outputMode"] = ModeName(_appliedMode = OutputMode);
        if (!ReferenceEquals(Theme, _appliedTheme)) changed["theme"] = _appliedTheme = Theme;
        if (ReadOnly != _appliedReadOnly) changed["readOnly"] = _appliedReadOnly = ReadOnly;
        if (!Equals(L, _appliedLabels)) changed["labels"] = _appliedLabels = L;
        if (Placeholder != _appliedPlaceholder) changed["placeholder"] = (_appliedPlaceholder = Placeholder) ?? "";
        if (Blocks != _appliedBlocks) changed["blocks"] = SmoothBlockNames.From(_appliedBlocks = Blocks).ToArray();
        if (RequireAltText != _appliedRequireAlt) changed["requireAltText"] = _appliedRequireAlt = RequireAltText;
        if ((OnUploadImage is not null) != _appliedUpload) changed["upload"] = _appliedUpload = OnUploadImage is not null;
        if (changed.Count == 0) return;

        await _module!.InvokeVoidAsync("setOptions", _id, changed);
        // Output mode and theme change the HTML.
        if ((changed.ContainsKey("outputMode") || changed.ContainsKey("theme")) && !ReadOnly) await NotifyChanged();
    }

    /// <summary>Reads the latest HTML from the browser and updates <see cref="Value"/>. Call it before saving if the user may still be typing.</summary>
    public async Task<string> GetHtmlAsync()
    {
        if (!Ready) return Value ?? "";
        await using var stream = await _module!.InvokeAsync<IJSStreamReference>("getHtml", _id);
        await using var read = await stream.OpenReadStreamAsync(MaxHtmlBytes);
        using var reader = new StreamReader(read);
        var html = await reader.ReadToEndAsync();
        if (!string.Equals(html, _current, StringComparison.Ordinal))
        {
            _current = html;
            await ValueChanged.InvokeAsync(html);
        }
        return html;
    }

    public async Task FocusAsync()
    {
        if (Ready) await _module!.InvokeVoidAsync("focus", _id);
    }

    /// <summary>Called by the JS core when the content changed.</summary>
    [JSInvokable]
    public async Task NotifyChanged()
    {
        if (!Ready) return;
        try { await GetHtmlAsync(); }
        catch (JSDisconnectedException) { }
        catch (TaskCanceledException) { }
    }

    /// <summary>Called by the JS dialog just before it opens the file picker.</summary>
    [JSInvokable, EditorBrowsable(EditorBrowsableState.Never)]
    public void BeginUpload(int token, int max)
    {
        _uploadToken = token;
        _uploadMax = Math.Max(1, max);
    }

    /// <summary>Called by the JS dialog when the picker was cancelled or the dialog closed.</summary>
    [JSInvokable, EditorBrowsable(EditorBrowsableState.Never)]
    public void CancelUpload(int token)
    {
        if (_uploadToken == token) _uploadToken = null;
    }

    /// <summary>Both hidden InputFiles: runs <see cref="OnUploadImage"/> per file and sends the URLs back to the dialog.</summary>
    private async Task OnFilesPickedAsync(InputFileChangeEventArgs e)
    {
        if (_uploadToken is not { } token || !Ready) return; // a pick the dialog did not start
        var results = new List<UploadResult>();
        try
        {
            if (OnUploadImage is { } upload)
            {
                // GetMultipleFiles(max) throws when more files were picked, so ask for all of them and take the first ones.
                foreach (var file in e.GetMultipleFiles(e.FileCount).Take(_uploadMax))
                {
                    if (_uploadToken != token || _disposed) return; // the dialog closed, or a newer pick started
                    string? url = null;
                    if (file.Size <= MaxUploadBytes)
                    {
                        try { url = await upload(file); }
                        catch (Exception) { url = null; }
                    }
                    results.Add(new UploadResult(file.Name, SmoothContentPolicy.IsAllowedImageSrc(url) ? url : null));
                }
            }
            if (_uploadToken != token || !Ready) return;
            _uploadToken = null;
            await _module!.InvokeVoidAsync("uploadResult", _id, token, results, e.FileCount);
        }
        catch (JSDisconnectedException) { }
        catch (TaskCanceledException) { }
    }

    /// <summary>One uploaded file, sent to JS as <c>{ name, url }</c>.</summary>
    private sealed record UploadResult(string Name, string? Url);

    private static string ModeName(SmoothOutputMode mode) => mode == SmoothOutputMode.Inline ? "inline" : "classes";

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        GC.SuppressFinalize(this);
        // While the module loads or create runs, there is no id to dispose yet: OnAfterRenderAsync releases
        // the editor and the module once create returns.
        if (!_starting) await ReleaseAsync();
    }

    private async Task ReleaseAsync()
    {
        try
        {
            if (_module is not null)
            {
                if (_id > 0) await _module.InvokeVoidAsync("dispose", _id);
                await _module.DisposeAsync();
            }
        }
        catch (JSDisconnectedException) { }
        catch (TaskCanceledException) { }
        _self?.Dispose();
    }
}
