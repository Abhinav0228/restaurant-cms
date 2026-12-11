using RestaurantCms.Application.Common;
using RestaurantCms.Application.Features.Dashboard;
using RestaurantCms.Application.Features.Menu;
using RestaurantCms.Application.Features.Orders;
using RestaurantCms.Application.Features.Platform;
using RestaurantCms.Application.Features.Tables;
using RestaurantCms.Domain;
using RestaurantCms.Domain.Common;
using RestaurantCms.Domain.Reporting;
using RestaurantCms.Domain.Tenancy;

namespace RestaurantCms.Application.Tests;

public class PipelineTests
{
    [Fact]
    public async Task Invalid_command_is_rejected_with_field_errors_before_reaching_the_handler()
    {
        var host = new TestHost();
        var result = await host.Send(new CreateMenuItem.Command(new MenuItemFields(Guid.Empty, "", null, -5, 10, null, "not a url", null, null)));

        Assert.True(result.IsFailure);
        Assert.Equal(ErrorType.Validation, result.Error!.Type);
        Assert.Contains("name", result.Error.Fields!.Keys);
        Assert.Contains("price", result.Error.Fields.Keys);
        Assert.Contains("imageUrl", result.Error.Fields.Keys);
        Assert.Equal(0, host.Saves);
    }

    [Fact]
    public async Task Every_handler_resolves_from_the_container()
    {
        var host = new TestHost();
        // A query that touches several ports proves the DI graph is complete.
        var floor = await host.Ask(new GetFloor.Query());
        Assert.True(floor.IsSuccess);
    }
}

public class OrderingTests
{
    [Fact]
    public async Task Guests_cannot_reach_a_table_by_its_code()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        host.AddTable("T1");

        var placed = await host.Send(new PlaceQrOrder.Command("T1", null, null, [new OrderLine(pizza.Id, 1, null, null)]));
        var shown = await host.Ask(new GetPublicTable.Query("T1"));

        Assert.Equal(ErrorType.NotFound, placed.Error?.Type);
        Assert.Equal(ErrorType.NotFound, shown.Error?.Type);
    }

    [Fact]
    public async Task Guests_see_their_tables_orders_without_names_or_notes()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T1");
        await host.Send(new PlaceQrOrder.Command(table.QrKey, "Asha", "Birthday", [new OrderLine(pizza.Id, 1, null, "no basil")]));

        var orders = await host.Ask(new GetGuestTableOrders.Query(table.QrKey));

        var order = Assert.Single(orders.Value);
        Assert.Null(order.CustomerName);
        Assert.Null(order.Notes);
        Assert.Null(Assert.Single(order.Items).Notes);
    }

    [Fact]
    public async Task Orders_from_the_table_are_capped()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T1");

        var tooMany = await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(pizza.Id, PlaceQrOrder.MaxQuantity + 1, null, null)]));

        Assert.Equal(ErrorType.Validation, tooMany.Error?.Type);
    }

    [Fact]
    public async Task Rotating_the_qr_key_retires_the_old_link()
    {
        var host = new TestHost();
        var table = host.AddTable("T1");
        var oldKey = table.QrKey;

        var rotated = await host.Send(new RotateTableQrKey.Command(table.Id));

        Assert.True(rotated.IsSuccess, rotated.Error?.Message);
        Assert.NotEqual(oldKey, rotated.Value.QrKey);
        Assert.Equal(ErrorType.NotFound, (await host.Ask(new GetPublicTable.Query(oldKey))).Error?.Type);
        Assert.True((await host.Ask(new GetPublicTable.Query(rotated.Value.QrKey))).IsSuccess);
    }

    [Fact]
    public async Task An_order_joining_a_visit_writes_the_table_row()
    {
        // Settling and ordering at the same moment must collide on the table's row version.
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T1");
        await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(pizza.Id, 1, null, null)]));
        host.UtcNow = host.UtcNow.AddMinutes(5);

        await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(pizza.Id, 1, null, null)]));

        Assert.Equal(host.UtcNow, table.UpdatedAt);
    }

    [Fact]
    public async Task Qr_order_opens_a_visit_and_shows_on_the_table()
    {
        var host = new TestHost();
        var mains = host.AddCategory("Mains");
        var pizza = host.AddItem(mains, "Pizza", 300);
        var table = host.AddTable("T4");

        var placed = await host.Send(new PlaceQrOrder.Command(table.QrKey.ToUpperInvariant(), "Asha", null, [new OrderLine(pizza.Id, 2, null, null)]));

        Assert.True(placed.IsSuccess, placed.Error?.Message);
        Assert.Equal(OrderStatus.Pending, placed.Value.Status);
        Assert.Equal(1001, placed.Value.Number);
        Assert.Equal(TableStatus.Occupied, table.Status);
        Assert.Contains("orderCreated:1001", host.Events);

        var detail = await host.Ask(new GetTableDetail.Query(table.Id));
        Assert.Single(detail.Value.Orders);
        Assert.Equal(placed.Value.Total, detail.Value.Bill!.Total);
    }

    [Fact]
    public async Task Qr_order_is_refused_when_ordering_is_turned_off()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T1");
        var st = host.Settings;
        st.Update(st.Name, st.Tagline, st.Currency, st.TaxPercent, st.ServiceChargePercent, st.TimeZoneId, st.Address, st.Phone,
            st.OpeningHours, qrOrderingEnabled: false, st.DelayBufferMinutes, host.UtcNow);

        var placed = await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(pizza.Id, 1, null, null)]));

        Assert.True(placed.IsFailure);
        Assert.Equal("Qr.Disabled", placed.Error!.Code);
    }

    [Fact]
    public async Task Unknown_menu_item_is_rejected()
    {
        var host = new TestHost();
        var table = host.AddTable("T1");
        var placed = await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(Guid.NewGuid(), 1, null, null)]));
        Assert.True(placed.IsFailure);
    }

    [Fact]
    public async Task Status_change_is_pushed_to_staff_screens()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T1");
        var placed = await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(pizza.Id, 1, null, null)]));

        var accepted = await host.Send(new ChangeOrderStatus.Command(placed.Value.Id, OrderStatus.Accepted, null));

        Assert.True(accepted.IsSuccess, accepted.Error?.Message);
        Assert.Contains("orderUpdated:1001:Accepted", host.Events);
    }

    [Fact]
    public async Task Orders_list_is_paged()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T1");
        for (var i = 0; i < 5; i++)
            await host.Send(new PlaceQrOrder.Command(table.QrKey, null, null, [new OrderLine(pizza.Id, 1, null, null)]));

        var page = await host.Ask(new GetOrders.Query(new OrderFilter(), new PageRequest(2, 2)));

        Assert.Equal(5, page.Value.TotalCount);
        Assert.Equal(2, page.Value.Items.Count);
        Assert.Equal(2, page.Value.Page);
    }
}

public class TableTests
{
    [Fact]
    public async Task Settling_closes_the_visit_and_frees_the_table_for_cleaning()
    {
        var host = new TestHost();
        var pizza = host.AddItem(host.AddCategory("Mains"), "Pizza", 300);
        var table = host.AddTable("T2");
        var seated = await host.Send(new SeatTable.Command(table.Id, 3, "Ravi"));
        Assert.True(seated.IsSuccess, seated.Error?.Message);
        var order = await host.Send(new PlaceStaffOrder.Command(OrderType.DineIn, table.Id, null, null, [new OrderLine(pizza.Id, 1, null, null)]));
        foreach (var s in new[] { OrderStatus.Preparing, OrderStatus.Ready, OrderStatus.Served })
            Assert.True((await host.Send(new ChangeOrderStatus.Command(order.Value.Id, s, null))).IsSuccess);

        var settled = await host.Send(new SettleTable.Command(table.Id));

        Assert.True(settled.IsSuccess, settled.Error?.Message);
        Assert.Equal(TableStatus.Cleaning, table.Status);
        Assert.False(host.Sessions.Single().IsOpen);
        Assert.Contains(host.Events, e => e.StartsWith("tableUpdated:T2"));
    }

    [Fact]
    public async Task Plan_table_limit_is_enforced()
    {
        var host = new TestHost(TenantPlan.Starter);
        for (var i = 1; i <= PlanLimits.For(TenantPlan.Starter).MaxTables; i++) host.AddTable($"T{i}");

        var result = await host.Send(new CreateTable.Command(new TableFields("X1", "Extra", 2, "Patio", 0, 0)));

        Assert.True(result.IsFailure);
        Assert.Equal("Plan.TableLimit", result.Error!.Code);
    }

    [Fact]
    public async Task Duplicate_table_code_is_a_conflict()
    {
        var host = new TestHost();
        host.AddTable("T1");
        var result = await host.Send(new CreateTable.Command(new TableFields("t1", "Again", 2, "Indoor", 0, 0)));
        Assert.Equal(ErrorType.Conflict, result.Error!.Type);
    }
}

public class OnboardingTests
{
    [Fact]
    public async Task Creating_a_restaurant_adds_its_owner_settings_and_starter_content()
    {
        var host = new TestHost();
        var result = await host.Send(new CreateTenant.Command("blue-door", "Blue Door Cafe", TenantPlan.Starter,
            "owner@bluedoor.in", "Meera", "Str0ng!pass", WithSampleData: true));

        Assert.True(result.IsSuccess, result.Error?.Message);
        var tenant = host.Tenants.Single(t => t.Slug == "blue-door");
        Assert.Equal(tenant.Id, host.TenantId); // context switched to the new restaurant
        Assert.Contains(host.Staff, u => u.Email == "owner@bluedoor.in" && u.TenantId == tenant.Id && u.Role == StaffRole.Admin);
        Assert.Equal(2, host.SettingsRows.Count);
        Assert.True(host.StarterContentAdded);
    }

    [Fact]
    public async Task Slug_already_taken_is_a_conflict()
    {
        var host = new TestHost();
        var result = await host.Send(new CreateTenant.Command("ember-oak", "Copycat", TenantPlan.Starter, "a@b.in", "A", "Str0ng!pass"));
        Assert.True(result.IsFailure);
        Assert.Equal(ErrorType.Conflict, result.Error!.Type);
    }
}

public class SalesRangeTests
{
    private static readonly DateOnly Today = new(2026, 11, 9); // TestHost's clock, in the restaurant's time zone

    [Fact]
    public async Task Sums_the_range_from_snapshots_and_compares_it_with_the_days_before()
    {
        var host = new TestHost();
        host.Snapshots.Add(DailySalesSnapshot.Create(Today.AddDays(-1), 10, 1, 5000, [new TopSeller("Dal makhani", 6, 1800)]));
        host.Snapshots.Add(DailySalesSnapshot.Create(Today.AddDays(-6), 4, 0, 2000, [new TopSeller("Naan", 9, 540), new TopSeller("Dal makhani", 2, 600)]));
        host.Snapshots.Add(DailySalesSnapshot.Create(Today.AddDays(-7), 8, 0, 3000, [new TopSeller("Old favourite", 50, 9000)]));
        host.Snapshots.Add(DailySalesSnapshot.Create(Today.AddDays(-13), 2, 0, 1000, []));
        host.Snapshots.Add(DailySalesSnapshot.Create(Today.AddDays(-14), 99, 0, 99999, []));

        var range = (await host.Ask(new GetSalesRange.Query(7))).Value;

        Assert.Equal(Today.AddDays(-6), range.From);
        Assert.Equal(Today, range.To);
        Assert.Equal(7, range.Daily.Count);
        Assert.Equal(7000m, range.Revenue);
        Assert.Equal(14, range.Orders);
        Assert.Equal(500m, range.AverageTicket);
        Assert.Equal(4000m, range.PreviousRevenue);
        Assert.Equal(10, range.PreviousOrders);
        Assert.Equal(["Naan", "Dal makhani"], range.TopItems.Select(t => t.Name));
        Assert.Equal(8, range.TopItems[1].Quantity);
    }

    [Fact]
    public async Task A_one_day_range_is_just_today()
    {
        var host = new TestHost();
        host.Snapshots.Add(DailySalesSnapshot.Create(Today.AddDays(-1), 10, 0, 5000, []));

        var range = (await host.Ask(new GetSalesRange.Query(1))).Value;

        Assert.Equal(Today, range.From);
        Assert.Equal(0m, range.Revenue);
        Assert.Equal(5000m, range.PreviousRevenue);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(GetSalesRange.MaxDays + 1)]
    public async Task Rejects_ranges_outside_one_to_ninety_days(int days)
    {
        var result = await new TestHost().Ask(new GetSalesRange.Query(days));
        Assert.True(result.IsFailure);
        Assert.Equal(ErrorType.Validation, result.Error!.Type);
        Assert.Contains("days", result.Error.Fields!.Keys);
    }
}
