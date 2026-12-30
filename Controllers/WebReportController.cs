using System.Diagnostics;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ViewEngines;
using EdWeb.Models;
using EdWeb.Services;

namespace EdWeb.Controllers;

/// <summary>
/// Serves every page of the site as a Ren web report: /{reportName} shows the report of that name,
/// and / redirects to the Home report.  Also saves a report's settings, from Ren's Ctrl+S.
/// </summary>
public partial class WebReportController(
    ReportFiles reportFiles,
    SavedGames savedGames) : Controller
{
    public const string HomeReportName = "Home";

    /// <summary>
    /// The endpoint Ren posts a report's settings to, named in the page's Ren config as its
    /// saveDefaultReportSettings endpoint.
    /// </summary>
    public const string SaveSettingsUrl = "/api/report-settings/save";

    private const string ReportsFolder = "Reports";

    private static readonly JsonSerializerOptions SettingsFileOptions = new()
    {
        WriteIndented = true,
        IndentSize = 4,

        // Keeps HTML in the settings, such as an HtmlContent's markup, readable in the file.
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    [GeneratedRegex("^[A-Za-z0-9_-]+$")]
    private static partial Regex ReportNameRegex();

    /// <summary>
    /// Shows the Home report at /Home, as Ren keeps / for the Ren server's own Home page: there it
    /// sets up none of a report's features, such as saving its settings with Ctrl+S.
    /// </summary>
    [HttpGet("/")]
    public IActionResult Index() => this.Redirect("/" + HomeReportName);

    /// <summary>
    /// Shows a report.  For 1825, game names the saved game to open, in place of its initial setup.
    /// </summary>
    [HttpGet("/{reportName}")]
    public IActionResult Show(string reportName, [FromQuery] string? game = null)
    {
        if (!IsValidReportName(reportName)) return this.NotFound();

        // Settings are read from disk on each request, so editing a .json file needs no rebuild.
        var settingsPath = reportFiles.GetSettingsPath(reportName);
        string? settingsJson = null;

        if (reportName == SavedGames.ReportName && !string.IsNullOrEmpty(game))
        {
            if (!SavedGames.IsValidName(game) || !savedGames.Exists(game)) return this.NotFound();

            settingsJson = savedGames.GetSettingsJson(game);
        }
        else if (System.IO.File.Exists(settingsPath))
        {
            settingsJson = System.IO.File.ReadAllText(settingsPath);
        }

        var hasSettings = settingsJson is not null;

        // Views are compiled into the app, so a published site has no .cshtml files: ask the view
        // engine whether the report has one.
        var viewName = GetViewName(reportName);
        var hasView = this.HasView(viewName);

        if (!hasSettings && !hasView) return this.NotFound();

        var model = new WebReportModel
        {
            ReportName = reportName,
            SettingsJson = settingsJson,
            IsSettingsOnly = !hasView
        };

        return this.View(hasView ? viewName : $"~/{ReportsFolder}/_SettingsOnly.cshtml", model);
    }

    /// <summary>
    /// Saves a report's settings to its .json file, as Ren posts them: the query string names the
    /// report, and the body is { "serializedReportSettings": "..." }.
    /// </summary>
    [HttpPost(SaveSettingsUrl)]
    public IActionResult SaveSettings(
        [FromQuery] string? reportName,
        [FromBody] SaveReportSettingsRequest? request)
    {
        if (!reportFiles.CanSave(this.HttpContext))
        {
            return SaveError(StatusCodes.Status403Forbidden, "Reports can't be saved from here.");
        }

        if (reportName is null || !IsValidReportName(reportName))
        {
            return SaveError(
                StatusCodes.Status400BadRequest,
                $"There is no report called '{reportName}'.");
        }

        var settingsPath = reportFiles.GetSettingsPath(reportName);

        if (!System.IO.File.Exists(settingsPath) && !this.HasView(GetViewName(reportName)))
        {
            return SaveError(
                StatusCodes.Status404NotFound,
                $"There is no report called '{reportName}'.");
        }

        JsonObject? settings;

        try
        {
            settings = JsonNode.Parse(request?.SerializedReportSettings ?? "") as JsonObject;
        }
        catch (JsonException exception)
        {
            return SaveError(
                StatusCodes.Status400BadRequest,
                "The report settings aren't valid JSON: " + exception.Message);
        }

        if (settings is null)
        {
            return SaveError(
                StatusCodes.Status400BadRequest,
                "The report settings must be a JSON object.");
        }

        ReportFiles.WriteSettings(
            settingsPath,
            Stamp(settings, this.ReadLastUpdatedBy(settingsPath)),
            SettingsFileOptions);

        return this.Ok();
    }

    /// <summary>
    /// The page an unhandled exception shows, for any method of request that failed.  It shows the
    /// exception itself only to those who may save reports (see ReportFiles.CanSave), as it can
    /// give away the server's paths and settings.
    /// </summary>
    [Route("/Error")]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        var exceptionFeature = this.HttpContext.Features.Get<IExceptionHandlerPathFeature>();

        return this.View(
            "~/Views/Shared/Error.cshtml",
            new ErrorViewModel
            {
                RequestId = Activity.Current?.Id ?? this.HttpContext.TraceIdentifier,
                Path = exceptionFeature?.Path,
                ExceptionDetails = reportFiles.CanSave(this.HttpContext)
                    ? exceptionFeature?.Error.ToString()
                    : null
            });
    }

    // Names beginning with an underscore are the Reports folder's view imports and partials.
    private static bool IsValidReportName(string reportName) =>
        ReportNameRegex().IsMatch(reportName) && !reportName.StartsWith('_');

    private static string GetViewName(string reportName) =>
        $"~/{ReportsFolder}/{reportName}.cshtml";

    /// <summary>
    /// A failed save, in the form Ren reads a server's errors from, whose Error it shows.  A
    /// dictionary, as its key would otherwise be camel-cased.
    /// </summary>
    private ObjectResult SaveError(int statusCode, string message) =>
        this.StatusCode(statusCode, new Dictionary<string, string> { ["Error"] = message });

    /// <summary>
    /// Puts lastUpdated (now) and lastUpdatedBy first in the settings, as in the settings files.
    /// </summary>
    private static JsonObject Stamp(JsonObject settings, string lastUpdatedBy)
    {
        var stamped = new JsonObject
        {
            ["lastUpdated"] = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"),
            ["lastUpdatedBy"] = lastUpdatedBy
        };

        foreach (var (key, value) in settings.ToList())
        {
            if (key is "lastUpdated" or "lastUpdatedBy") continue;

            settings.Remove(key);
            stamped[key] = value;
        }

        return stamped;
    }

    /// <summary>
    /// Gets who the settings file says last updated it, to keep, as there are no user accounts.
    /// </summary>
    private string ReadLastUpdatedBy(string settingsPath)
    {
        const string defaultName = "Ed";

        if (!System.IO.File.Exists(settingsPath)) return defaultName;

        var match = Regex.Match(
            System.IO.File.ReadAllText(settingsPath),
            "\"lastUpdatedBy\"\\s*:\\s*\"([^\"]*)\"");

        return match.Success ? match.Groups[1].Value : defaultName;
    }

    private bool HasView(string viewName)
    {
        var viewEngine =
            this.HttpContext.RequestServices.GetRequiredService<ICompositeViewEngine>();

        var result = viewEngine.GetView(
            executingFilePath: null,
            viewPath: viewName,
            isMainPage: true);

        return result.Success;
    }
}

public class SaveReportSettingsRequest
{
    public string? SerializedReportSettings { get; set; }
}
