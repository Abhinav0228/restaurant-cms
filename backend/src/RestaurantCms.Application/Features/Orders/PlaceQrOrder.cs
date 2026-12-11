using RestaurantCms.Application.Abstractions;
using RestaurantCms.Application.Common;
using RestaurantCms.Domain;
using RestaurantCms.Domain.Common;

namespace RestaurantCms.Application.Features.Orders;

/// <summary>An order placed by a guest after scanning the table's QR code. It starts as "New"
/// so staff can accept it, and is linked to the table's current visit.</summary>
public static class PlaceQrOrder
{
    /// <param name="TableKey">The table's QR key from the scanned URL.</param>
    public sealed record Command(string TableKey, string? CustomerName, string? Notes, IReadOnlyList<OrderLine> Lines) : ICommand<OrderDto>;

    /// <summary>Guests can't be asked who they are, so their orders are capped tighter than staff orders.</summary>
    public const int MaxLines = 20, MaxQuantity = 10;

    internal sealed class Validator : Validator<Command>
    {
        public Validator()
        {
            Required("tableKey", x => x.TableKey);
            Include(x => x.Lines, new OrderLinesRules());
            Rule("lines", x => x.Lines is null || x.Lines.Count <= MaxLines, $"An order from the table can have at most {MaxLines} lines. Ask staff for bigger orders.");
            Rule("lines", x => x.Lines is null || x.Lines.All(l => l.Quantity <= MaxQuantity), $"Order at most {MaxQuantity} of each item from the table.");
            MaxLength("customerName", x => x.CustomerName, 80);
            MaxLength("notes", x => x.Notes, 500);
        }
    }

    internal sealed class Handler(ITableRepository tables, ISettingsRepository settings, OrderPlacement placement)
        : ICommandHandler<Command, OrderDto>
    {
        public async Task<Result<OrderDto>> Handle(Command command, CancellationToken ct)
        {
            if (!(await settings.GetAsync(ct)).QrOrderingEnabled)
                return Error.Conflict("Qr.Disabled", "Ordering from the table is turned off right now. Please ask a staff member.");

            var table = await tables.GetByQrKeyAsync(command.TableKey, ct);
            if (table is null) return Tables.TableErrors.UnknownQrKey;

            var placed = await placement.PlaceAsync(OrderType.QrDineIn, table, 1, command.CustomerName, command.Notes,
                command.Lines, OrderStatus.Pending, ct);
            return placed.IsSuccess ? placed.Value.ToDto().ForGuest() : placed.Error!;
        }
    }
}
