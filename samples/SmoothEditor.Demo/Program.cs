using SmoothEditor.Demo.Components;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents();

var app = builder.Build();

app.UseAntiforgery();
app.MapStaticAssets();
app.UseStaticFiles(); // serves wwwroot/uploads written at runtime by the demo upload handler
app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode();

app.Run();
