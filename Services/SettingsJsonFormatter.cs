using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace EdWeb.Services;

/// <summary>
/// Writes a report's settings as its settings file lays them out: indented by four spaces, but
/// with each list of numbers, such as a point [x, y], and each list of such lists, such as a
/// shape's points, on one line, so that a board's shapes don't run to a line a number.
/// </summary>
public static class SettingsJsonFormatter
{
    private const string Indent = "    ";

    public static string Format(JsonNode? node, JsonSerializerOptions options)
    {
        var builder = new StringBuilder();

        Write(builder, node, options, 0);

        return builder.ToString();
    }

    private static void Write(
        StringBuilder builder,
        JsonNode? node,
        JsonSerializerOptions options,
        int depth)
    {
        switch (node)
        {
            case JsonObject jsonObject when jsonObject.Count > 0:
                builder.Append('{');

                var isFirstProperty = true;

                foreach (var (key, value) in jsonObject)
                {
                    builder.Append(isFirstProperty ? "" : ",").AppendLine();
                    AppendIndent(builder, depth + 1);
                    builder.Append(JsonSerializer.Serialize(key, options)).Append(": ");
                    Write(builder, value, options, depth + 1);
                    isFirstProperty = false;
                }

                builder.AppendLine();
                AppendIndent(builder, depth);
                builder.Append('}');
                break;

            case JsonArray jsonArray
                when jsonArray.Count > 0 && !IsNumberListOrListOfThem(jsonArray):
                builder.Append('[');

                for (var i = 0; i < jsonArray.Count; i++)
                {
                    builder.Append(i == 0 ? "" : ",").AppendLine();
                    AppendIndent(builder, depth + 1);
                    Write(builder, jsonArray[i], options, depth + 1);
                }

                builder.AppendLine();
                AppendIndent(builder, depth);
                builder.Append(']');
                break;

            case JsonArray jsonArray:
                WriteOnOneLine(builder, jsonArray, options);
                break;

            default:
                builder.Append(node is null ? "null" : node.ToJsonString(options));
                break;
        }
    }

    private static void AppendIndent(StringBuilder builder, int depth)
    {
        for (var i = 0; i < depth; i++)
        {
            builder.Append(Indent);
        }
    }

    private static void WriteOnOneLine(
        StringBuilder builder,
        JsonNode? node,
        JsonSerializerOptions options)
    {
        if (node is not JsonArray jsonArray)
        {
            builder.Append(node is null ? "null" : node.ToJsonString(options));
            return;
        }

        builder.Append('[');

        for (var i = 0; i < jsonArray.Count; i++)
        {
            if (i > 0) builder.Append(", ");

            WriteOnOneLine(builder, jsonArray[i], options);
        }

        builder.Append(']');
    }

    /// <summary>
    /// Gets a value indicating whether the list holds only numbers, or only non-empty lists of only
    /// numbers.
    /// </summary>
    private static bool IsNumberListOrListOfThem(JsonArray jsonArray) =>
        jsonArray.All(IsNumber) ||
        jsonArray.All(item => item is JsonArray inner && inner.Count > 0 && inner.All(IsNumber));

    private static bool IsNumber(JsonNode? node) =>
        node is JsonValue value && value.GetValueKind() == JsonValueKind.Number;
}
