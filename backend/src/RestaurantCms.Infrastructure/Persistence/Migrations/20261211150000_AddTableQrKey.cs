using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestaurantCms.Infrastructure.Persistence.Migrations
{
    /// <summary>
    /// Gives every table a random QR key. Guest URLs use it instead of the guessable table code,
    /// so existing tables get a fresh key here and their QR codes must be reprinted.
    /// </summary>
    public partial class AddTableQrKey : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "QrKey",
                table: "dining_tables",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "");

            // 122 random bits per table (gen_random_uuid is built into PostgreSQL 13+), as 32 hex characters.
            migrationBuilder.Sql("UPDATE dining_tables SET \"QrKey\" = replace(gen_random_uuid()::text, '-', '');");

            migrationBuilder.CreateIndex(
                name: "IX_dining_tables_TenantId_QrKey",
                table: "dining_tables",
                columns: new[] { "TenantId", "QrKey" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_dining_tables_TenantId_QrKey",
                table: "dining_tables");

            migrationBuilder.DropColumn(
                name: "QrKey",
                table: "dining_tables");
        }
    }
}
