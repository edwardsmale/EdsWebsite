using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc;
using EdWeb.Services;

namespace EdWeb.Controllers;

/// <summary>
/// Lists, saves and deletes the 1825 report's games, for the dialogs there.  A saved game is
/// opened at /1825?game={name} (see WebReportController).
/// </summary>
[Route("/api/1825/games")]
public class SavedGamesController(SavedGames savedGames, ReportFiles reportFiles) : Controller
{
    private const int MaxRequestBytes = 2 * 1024 * 1024;

    /// <summary>
    /// Gets the saved games' names, and whether the visitor may also save the initial setup, as
    /// only a developer may, by their address (see ReportFiles.CanSave).  That's saved as any
    /// report's settings are, by WebReportController, which checks it again.
    /// </summary>
    [HttpGet]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult List() => this.Ok(new
    {
        names = savedGames.GetNames(),
        canSaveInitialSetup = reportFiles.CanSave(this.HttpContext)
    });

    /// <summary>
    /// Saves a game, its body being as Ren posts settings.  If there's already one of that name,
    /// it's a conflict unless it's to be overwritten.
    /// </summary>
    [HttpPost]
    [RequestSizeLimit(MaxRequestBytes)]
    public IActionResult Save(
        [FromQuery] string? name,
        [FromQuery] bool overwrite,
        [FromBody] SaveReportSettingsRequest? request)
    {
        if (name is null || !SavedGames.IsValidName(name))
        {
            return this.SaveError(
                StatusCodes.Status400BadRequest,
                "A game's name can be up to 50 letters, numbers, spaces, hyphens and " +
                "underscores, starting with a letter or number, and can't be " +
                $"'{SavedGames.InitialSetupName}'.");
        }

        var exists = savedGames.Exists(name);

        if (exists && !overwrite)
        {
            return this.SaveError(
                StatusCodes.Status409Conflict,
                $"There's already a saved game called '{name}'.");
        }

        if (!exists && savedGames.IsFull)
        {
            return this.SaveError(
                StatusCodes.Status403Forbidden,
                "There are too many saved games to add another.");
        }

        try
        {
            if (JsonNode.Parse(request?.SerializedReportSettings ?? "") is not JsonObject settings)
            {
                return this.SaveError(
                    StatusCodes.Status400BadRequest,
                    "The game must be a JSON object.");
            }

            savedGames.Save(name, settings);
        }
        catch (Exception exception) when (exception is JsonException or ArgumentException)
        {
            // An ArgumentException is for an object with the same key twice.
            return this.SaveError(StatusCodes.Status400BadRequest, "The game isn't valid JSON.");
        }

        return this.Ok();
    }

    /// <summary>
    /// Deletes a saved game.  As anyone may save over one, anyone may delete one. It isn't an error
    /// if it's already gone.  It's a POST, as IIS can refuse a DELETE.
    /// </summary>
    [HttpPost("delete")]
    public IActionResult Delete([FromQuery] string? name)
    {
        if (name is null || !SavedGames.IsValidName(name))
        {
            return this.SaveError(
                StatusCodes.Status400BadRequest,
                "There can't be a game of that name.");
        }

        savedGames.Delete(name);

        return this.Ok();
    }

    /// <summary>
    /// A failed save, in the form WebReportController gives one in.
    /// </summary>
    private ObjectResult SaveError(int statusCode, string message) =>
        this.StatusCode(statusCode, new Dictionary<string, string> { ["Error"] = message });
}
