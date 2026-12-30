using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace EdWeb.Services;

/// <summary>
/// The saved games of the 1825 report: a settings file each, in the settings folder's Games\1825
/// folder, apart from the report's own file, which is the initial setup every new game starts from.
/// </summary>
/// <remarks>
/// Anyone may save a game, so what's posted isn't trusted: a saved game is the initial setup, with
/// only the values that change in a game (StateKeys) taken from what's posted, and only where
/// they're harmless.  Otherwise a visitor could save HTML or scripts for others to open.  Anything
/// new that's to be saved with a game must be added to StateKeys.
/// </remarks>
public partial class SavedGames(ReportFiles reportFiles)
{
    public const string ReportName = "1825";

    /// <summary>
    /// What the report's own settings are called where a game's name is chosen.
    /// </summary>
    public const string InitialSetupName = "Initial Setup";

    private const int MaxGames = 500;
    private const int MaxPlayers = 5;
    private const int MaxCompanies = 6;
    private const int MaxPlayerNameLength = 100;

    private static readonly JsonDocumentOptions ReadOptions = new()
    {
        CommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true
    };

    // The default encoder escapes HTML's characters, as players' names can be anything.
    private static readonly JsonSerializerOptions WriteOptions = new()
    {
        Encoder = JavaScriptEncoder.Default
    };

    private static readonly string[] StateKeys =
    [
        // Where a piece is, and whose it is.
        "column", "row", "rotation", "trayX", "trayY", "boardX", "boardY", "spiX", "spiY",
        "containerVisualisationId", "containerOrder", "containerSlot",
        "playerNumber", "ownerCompanyCode", "bankWidth",

        // Where the board and the popup windows are.
        "boardLeft", "boardTop", "boardWidth",
        "popupLeft", "popupTop", "popupRight", "popupWidth", "popupHeight",
        "popupZoom", "popupContentScaleBaseWidth", "popupIsPoppedIn",
        "visualisationLeft", "visualisationTop", "visualisationWidth", "visualisationHeight",

        // The players, the bank, and the state of the game.
        "players", "cash", "priorityDealPlayerNumber", "balance", "gameState", "passCount",
        "counterRound", "companies"
    ];

    [GeneratedRegex(@"\A[A-Za-z0-9](?:[A-Za-z0-9 _-]{0,48}[A-Za-z0-9_-])?\z")]
    private static partial Regex NameRegex();

    // Names Windows keeps for devices, whatever their extension.
    [GeneratedRegex(@"\A(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])\z", RegexOptions.IgnoreCase)]
    private static partial Regex DeviceNameRegex();

    [GeneratedRegex(@"\A[A-Za-z0-9 _.%-]{0,100}\z")]
    private static partial Regex HarmlessTextRegex();

    private string Folder => Path.Combine(reportFiles.SettingsFolder, "Games", ReportName);

    /// <summary>
    /// Gets a value indicating whether a game can have the name.
    /// </summary>
    public static bool IsValidName(string? name) =>
        name is not null &&
        NameRegex().IsMatch(name) &&
        !DeviceNameRegex().IsMatch(name) &&
        !name.Equals(InitialSetupName, StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Gets the path of the saved game's settings file, whether or not there is one.  The name must
    /// be valid.
    /// </summary>
    public string GetPath(string name) =>
        IsValidName(name)
            ? Path.Combine(this.Folder, name + ".json")
            : throw new ArgumentException("The game's name isn't valid.", nameof(name));

    /// <summary>
    /// Gets the saved game's settings, with any visualisations that have been added to the initial
    /// setup since it was saved.  There must be one of the name.
    /// </summary>
    public string GetSettingsJson(string name)
    {
        var gameText = File.ReadAllText(this.GetPath(name));
        var game = JsonNode.Parse(gameText, documentOptions: ReadOptions)!.AsObject();
        var initialText = File.ReadAllText(reportFiles.GetSettingsPath(ReportName));
        var initialSetup = JsonNode.Parse(initialText, documentOptions: ReadOptions)!.AsObject();

        if (game["visualisations"] is JsonArray visualisations)
        {
            var ids = visualisations.OfType<JsonObject>().Select(GetId).ToHashSet();

            var initialVisualisations = initialSetup["visualisations"] as JsonArray ?? [];

            foreach (var visualisation in initialVisualisations.OfType<JsonObject>())
            {
                if (ids.Add(GetId(visualisation))) visualisations.Add(visualisation.DeepClone());
            }
        }

        return game.ToJsonString(WriteOptions);
    }

    /// <summary>
    /// Gets a value indicating whether there's a saved game of the name.
    /// </summary>
    public bool Exists(string name) => File.Exists(this.GetPath(name));

    /// <summary>
    /// Gets the saved games' names, the last saved first.
    /// </summary>
    public IReadOnlyList<string> GetNames() =>
        !Directory.Exists(this.Folder)
            ? []
            : [.. new DirectoryInfo(this.Folder)
                .EnumerateFiles("*.json")
                .OrderByDescending(file => file.LastWriteTimeUtc)
                .Select(file => Path.GetFileNameWithoutExtension(file.Name))
                .Where(IsValidName)];

    /// <summary>
    /// Gets a value indicating whether there are as many saved games as are allowed.
    /// </summary>
    public bool IsFull => this.GetNames().Count >= MaxGames;

    /// <summary>
    /// Saves the game, over any there is of the same name.
    /// </summary>
    public void Save(string name, JsonObject postedSettings)
    {
        var path = this.GetPath(name);
        var settings = this.ApplyToInitialSetup(postedSettings);

        settings["lastUpdated"] = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss");
        settings.Remove("lastUpdatedBy");

        Directory.CreateDirectory(this.Folder);
        ReportFiles.WriteSettings(path, settings, WriteOptions);
    }

    /// <summary>
    /// Deletes the saved game, if there is one of the name.
    /// </summary>
    public void Delete(string name)
    {
        var path = this.GetPath(name);

        // File.Delete ignores a missing file, but not a missing folder.
        if (File.Exists(path)) File.Delete(path);
    }

    private JsonObject ApplyToInitialSetup(JsonObject postedSettings)
    {
        var initialText = File.ReadAllText(reportFiles.GetSettingsPath(ReportName));
        var settings = JsonNode.Parse(initialText, documentOptions: ReadOptions)!.AsObject();

        var postedById = new Dictionary<string, JsonObject>();

        foreach (var posted in postedSettings["visualisations"] as JsonArray ?? [])
        {
            if (posted is JsonObject visualisation && GetId(visualisation) is { } id)
            {
                postedById.TryAdd(id, visualisation);
            }
        }

        foreach (var node in settings["visualisations"] as JsonArray ?? [])
        {
            if (node is not JsonObject visualisation ||
                GetId(visualisation) is not { } id ||
                !postedById.TryGetValue(id, out var posted))
            {
                continue;
            }

            // One that's left out has been removed, as a tile's place in the tray is once it's
            // laid.
            foreach (var key in StateKeys)
            {
                visualisation.Remove(key);

                if (GetHarmless(key, posted[key]) is { } value) visualisation[key] = value;
            }
        }

        return settings;
    }

    private static string? GetId(JsonObject visualisation) =>
        visualisation["visualisationId"] is JsonValue value && value.TryGetValue<string>(out var id)
            ? id
            : null;

    /// <summary>
    /// Gets a copy of the posted value, or null if it isn't what the key should have.
    /// </summary>
    private static JsonNode? GetHarmless(string key, JsonNode? value)
    {
        switch (key)
        {
            case "players":

                return value is JsonArray players
                    ? new JsonArray([.. players.Take(MaxPlayers).Select(GetHarmlessPlayer)])
                    : null;

            case "cash":

                return value is JsonArray cash && cash.Count <= MaxPlayers && cash.All(IsNumber)
                    ? cash.DeepClone()
                    : null;

            case "companies":

                return value is JsonArray companies
                    ? new JsonArray([.. companies
                        .Take(MaxCompanies)
                        .Select(GetHarmlessCompany)
                        .OfType<JsonNode>()])
                    : null;

            case "gameState":

                if (value is not JsonObject gameState) return null;

                var harmlessState = new JsonObject();

                foreach (var (stateKey, stateValue) in gameState.Take(20))
                {
                    if (HarmlessTextRegex().IsMatch(stateKey) && IsHarmlessScalar(stateValue))
                    {
                        harmlessState[stateKey] = stateValue!.DeepClone();
                    }
                }

                return harmlessState;

            default:

                return IsHarmlessScalar(value) ? value!.DeepClone() : null;
        }
    }

    private static JsonNode GetHarmlessPlayer(JsonNode? player)
    {
        // Any text, as it's only ever shown as text.
        var name = player is JsonObject playerObject &&
            playerObject["name"] is JsonValue value &&
            value.TryGetValue<string>(out var text)
                ? text
                : "";

        var harmlessPlayer = new JsonObject
        {
            ["name"] = name.Length > MaxPlayerNameLength ? name[..MaxPlayerNameLength] : name
        };

        // Left out when it isn't, as it is by the page.
        if ((player as JsonObject)?["isTheirTurn"]?.GetValueKind() == JsonValueKind.True)
        {
            harmlessPlayer["isTheirTurn"] = true;
        }

        return harmlessPlayer;
    }

    /// <summary>
    /// Gets a copy of a company that's been formed, with its initials and its company credits, or
    /// null if it doesn't have them.
    /// </summary>
    private static JsonObject? GetHarmlessCompany(JsonNode? company)
    {
        if (company is not JsonObject companyObject ||
            companyObject["code"]?.GetValueKind() != JsonValueKind.String ||
            !IsHarmlessScalar(companyObject["code"]) ||
            !IsNumber(companyObject["credits"]))
        {
            return null;
        }

        return new JsonObject
        {
            ["code"] = companyObject["code"]!.DeepClone(),
            ["credits"] = companyObject["credits"]!.DeepClone()
        };
    }

    private static bool IsNumber(JsonNode? value) => value?.GetValueKind() == JsonValueKind.Number;

    private static bool IsHarmlessScalar(JsonNode? value) => value?.GetValueKind() switch
    {
        JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => true,
        JsonValueKind.String => HarmlessTextRegex().IsMatch(value.GetValue<string>()),
        _ => false
    };
}
