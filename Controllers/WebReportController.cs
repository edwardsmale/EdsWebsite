using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using EdWeb.Models;

namespace EdWeb.Controllers;

/// <summary>
/// Serves every page of the site as a Ren web report: /{reportName} shows the report of that name,
/// and / shows the Home report.
/// </summary>
public partial class WebReportController(IWebHostEnvironment environment) : Controller
{
    public const string HomeReportName = "Home";

    private const string ReportsFolder = "Reports";

    [GeneratedRegex("^[A-Za-z0-9_-]+$")]
    private static partial Regex ReportNameRegex();

    [HttpGet("/")]
    [HttpGet("/{reportName}")]
    public IActionResult Show(string? reportName)
    {
        reportName ??= HomeReportName;

        // Names beginning with an underscore are the folder's view imports and partials.
        if (!ReportNameRegex().IsMatch(reportName) || reportName.StartsWith('_'))
        {
            return this.NotFound();
        }

        // Settings are read from disk on each request, so editing a .json file needs no rebuild.
        var settingsPath = Path.Combine(environment.ContentRootPath, ReportsFolder, reportName + ".json");
        var hasSettings = System.IO.File.Exists(settingsPath);

        // Views are compiled into the app, so a published site has no .cshtml files: ask the view
        // engine whether the report has one.
        var viewName = $"~/{ReportsFolder}/{reportName}.cshtml";
        var hasView = this.HasView(viewName);

        if (!hasSettings && !hasView)
        {
            return this.NotFound();
        }

        var model = new WebReportModel
        {
            ReportName = reportName,
            SettingsJson = hasSettings ? System.IO.File.ReadAllText(settingsPath) : null,
            IsSettingsOnly = !hasView
        };

        return this.View(hasView ? viewName : $"~/{ReportsFolder}/_SettingsOnly.cshtml", model);
    }

    [HttpGet("/Error")]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return this.View("~/Views/Shared/Error.cshtml",
            new ErrorViewModel { RequestId = Activity.Current?.Id ?? this.HttpContext.TraceIdentifier });
    }

    private bool HasView(string viewName)
    {
        var viewEngine = this.HttpContext.RequestServices
            .GetRequiredService<Microsoft.AspNetCore.Mvc.ViewEngines.ICompositeViewEngine>();

        return viewEngine.GetView(executingFilePath: null, viewPath: viewName, isMainPage: true).Success;
    }
}
