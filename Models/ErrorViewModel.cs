namespace EdWeb.Models;

public class ErrorViewModel
{
    public string? RequestId { get; set; }

    /// <summary>
    /// The path of the request that failed.
    /// </summary>
    public string? Path { get; set; }

    /// <summary>
    /// The exception, with its stack trace, when the request may be shown it; otherwise null.
    /// </summary>
    public string? ExceptionDetails { get; set; }

    /// <summary>
    /// Gets a value indicating whether there is a request ID to show.
    /// </summary>
    public bool ShowRequestId => !string.IsNullOrEmpty(RequestId);
}
