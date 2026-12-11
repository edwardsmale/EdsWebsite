$ErrorActionPreference = "Stop"

# The site runs from a shadow copy of its files (see web.config), so they can be overwritten while
# it is up: the app restarts by itself once they change, with no app_offline.htm needed.
dotnet publish "C:\EdWeb\EdWeb.csproj" -c Release -o "C:\inetpub\EdWeb" --nologo -v q
if ($LASTEXITCODE -ne 0) {
    throw "dotnet publish failed."
}
