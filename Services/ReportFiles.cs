using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace EdWeb.Services;

/// <summary>
/// Where the web reports' settings files are, and who may save them.
/// </summary>
public class ReportFiles(IWebHostEnvironment environment, IConfiguration configuration)
{
    /// <summary>
    /// The folder of the reports' .json settings files: Reports:SettingsFolder in appsettings, or
    /// else the app's own Reports folder. The live site uses the project's folder, so that settings
    /// saved there can be committed, and aren't overwritten by the next publish.
    /// </summary>
    public string SettingsFolder =>
        configuration["Reports:SettingsFolder"] is { Length: > 0 } folder
            ? folder
            : Path.Combine(environment.ContentRootPath, "Reports");

    public string GetSettingsPath(string reportName) =>
        Path.Combine(this.SettingsFolder, reportName + ".json");

    /// <summary>
    /// Writes a settings file, over any that's there.  It's written to a temporary file first, so a
    /// failed write can't leave the settings half-saved.
    /// </summary>
    public static void WriteSettings(
        string settingsPath,
        JsonObject settings,
        JsonSerializerOptions options)
    {
        var temporaryPath = settingsPath + ".saving";

        File.WriteAllText(
            temporaryPath,
            SettingsJsonFormatter.Format(settings, options) + Environment.NewLine);
        File.Move(temporaryPath, settingsPath, overwrite: true);
    }

    /// <summary>
    /// Gets a value indicating whether the request may save report settings: from this machine, or
    /// from an address listed in Reports:SaveAllowedFrom in appsettings.  There are no user
    /// accounts, so anyone else could otherwise overwrite the site's pages.
    /// </summary>
    public bool CanSave(HttpContext httpContext)
    {
        var address = httpContext.Connection.RemoteIpAddress;

        if (address is null) return false;

        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();

        // From this machine: by loopback, or through the site's public address, which a browser on
        // the server itself uses.
        var localAddress = httpContext.Connection.LocalIpAddress;

        if (localAddress is not null && localAddress.IsIPv4MappedToIPv6)
        {
            localAddress = localAddress.MapToIPv4();
        }

        if (IPAddress.IsLoopback(address) || address.Equals(localAddress)) return true;

        var allowed = configuration.GetSection("Reports:SaveAllowedFrom").Get<string[]>() ?? [];

        return allowed.Any(entry =>
            IPAddress.TryParse(entry, out var allowedAddress) && allowedAddress.Equals(address));
    }
}
