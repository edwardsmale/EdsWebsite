var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddControllersWithViews();
builder.Services.AddSingleton<EdWeb.Services.ReportFiles>();
builder.Services.AddSingleton<EdWeb.Services.SavedGames>();

// Every page loads the site's stylesheets and scripts as one bundle of each, joined in the order
// they must load in, with Ren's between the reset and the site's own.  A page with stylesheets or
// scripts of its own, such as 1825, loads them as bundles of its own after the site's.  They're
// joined but not minified, as Ren's are minified already and the site's are small.
builder.Services.AddWebOptimizer(pipeline =>
{
    pipeline.AddBundle("/bundles/site.css", "text/css; charset=UTF-8",
            "css/reset.css",
            "ren/ren.min.css",
            "css/site.css")
        .AdjustRelativePaths()
        .Concatenate();

    pipeline.AddBundle("/bundles/site.js", "text/javascript; charset=UTF-8",
            "ren/ren.min.js",
            "js/static-svg.js",
            "js/site.js")
        .Concatenate();

    pipeline.AddBundle("/bundles/1825.css", "text/css; charset=UTF-8",
            "css/board-game-1825.css")
        .AdjustRelativePaths()
        .Concatenate();

    pipeline.AddBundle("/bundles/1825.js", "text/javascript; charset=UTF-8",
            "js/board-game-1825.js")
        .Concatenate();

    pipeline.AddBundle("/bundles/facts.js", "text/javascript; charset=UTF-8",
            "js/facts.js")
        .Concatenate();
});

var app = builder.Build();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error");
    // The default HSTS value is 30 days.  You may want to change this for production scenarios, see
    // https://aka.ms/aspnetcore-hsts.
    app.UseHsts();
}

app.UseHttpsRedirection();

app.UseWebOptimizer();
app.UseRouting();

app.UseAuthorization();

app.MapStaticAssets();

// The music player that was here is now Continua, a site of its own.
app.MapGet("/Temper", () => Results.Redirect("https://www.continuamusic.com/", permanent: true));

// Every page is a Ren web report: / is the Home report and /{reportName} the report of that name
// (see WebReportController).  Static files are matched first.
app.MapControllers()
    .WithStaticAssets();

app.Run();
