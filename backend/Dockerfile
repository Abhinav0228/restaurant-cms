FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props Directory.Packages.props RestaurantCms.sln ./
COPY src/ src/
COPY tests/ tests/
RUN dotnet restore src/RestaurantCms.Api/RestaurantCms.Api.csproj
RUN dotnet publish src/RestaurantCms.Api/RestaurantCms.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
EXPOSE 8080
# The aspnet image ships a non-root "app" user; never run the API as root.
USER $APP_UID
ENTRYPOINT ["dotnet", "RestaurantCms.Api.dll"]
