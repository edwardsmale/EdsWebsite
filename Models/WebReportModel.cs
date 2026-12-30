namespace EdWeb.Models;

/// <summary>
/// A web report: a Ren report whose page is Reports/{Name}.cshtml (optional) and whose settings,
/// including its data while there is no database, are Reports/{Name}.json.
/// </summary>
public class WebReportModel
{
    public required string ReportName { get; init; }

    /// <summary>
    /// The text of the report's settings file, passed to Ren as it is, as Ren reads settings
    /// leniently (comments, delimited multi-line strings and so on).  Null when it has none.
    /// </summary>
    public string? SettingsJson { get; init; }

    /// <summary>
    /// Gets a value indicating whether the report has no view, so declares everything in its
    /// settings.
    /// </summary>
    public bool IsSettingsOnly { get; init; }
}
