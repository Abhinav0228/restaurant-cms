import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import QRCode from 'qrcode';
import { TenantStore } from '@core/tenant/tenant.store';
import { SettingsApi } from '@features/settings/data-access/settings.api';
import { TablesApi } from '@features/floor/data-access/tables.api';
import { errorMessage } from '@core/http/api-error';
import { AuthStore } from '@core/auth';
import { SaveTable, Settings, Table } from '@shared/models';
import { PALETTES, applyPalette } from '@core/theme/palette';
import { SettingsStore } from '@features/settings/data-access/settings.store';
import { Toasts } from '@core/ui/toasts';
import { Icon } from '@shared/ui/icon/icon';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage implements OnDestroy {
  private readonly tenant = inject(TenantStore);
  private readonly settingsApi = inject(SettingsApi);
  private readonly tablesApi = inject(TablesApi);
  private readonly toasts = inject(Toasts);
  private readonly store = inject(SettingsStore);
  private readonly auth = inject(AuthStore);

  protected readonly tab = signal<'general' | 'tables'>('general');
  protected readonly s = signal<Settings | null>(null);
  protected readonly tables = signal<Table[]>([]);
  protected readonly qr = signal<Record<string, string>>({});
  protected readonly busy = signal(false);
  protected readonly editing = signal<{ id: string | null } | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly isAdmin = computed(() => this.auth.hasRole('Admin'));
  protected readonly areas = computed(() => [...new Set(this.tables().map((t) => t.area))]);
  protected readonly palettes = PALETTES;
  protected tf: SaveTable = { code: '', label: '', seats: 4, area: 'Indoor', gridX: 0, gridY: 0, isActive: true };

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const [s, tables] = await Promise.all([this.settingsApi.get(), this.tablesApi.floor()]);
      this.s.set({ ...s });
      this.tables.set(tables);
      const codes: Record<string, string> = {};
      for (const t of tables) codes[t.id] = await QRCode.toDataURL(this.url(t), { margin: 1, width: 296, color: { dark: '#111111', light: '#ffffff' } });
      this.qr.set(codes);
    } catch (e) {
      this.toasts.error(errorMessage(e));
    }
  }

  /** Leaving without saving drops the preview and restores the saved palette. */
  ngOnDestroy() {
    applyPalette(this.store.value()?.palette);
  }

  /** Live preview; it is only kept if the settings are saved. */
  protected preview(palette: string) {
    applyPalette(palette);
  }

  protected url(t: Table) {
    return this.tenant.tableUrl(t.qrKey);
  }

  protected async saveSettings() {
    const s = this.s();
    if (!s) return;
    this.busy.set(true);
    try {
      const saved = await this.settingsApi.update({ ...s, taxPercent: +s.taxPercent, serviceChargePercent: +s.serviceChargePercent, delayBufferMinutes: +s.delayBufferMinutes });
      this.store.set(saved);
      this.toasts.show('Settings saved');
    } catch (e) {
      this.toasts.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected editTable(t: Table | null) {
    this.error.set(null);
    const nextNumber = this.tables().length + 1;
    this.tf = t
      ? { code: t.code, label: t.label, seats: t.seats, area: t.area, gridX: t.gridX, gridY: t.gridY, isActive: t.isActive }
      : { code: `T${nextNumber}`, label: `Table ${nextNumber}`, seats: 4, area: 'Indoor', gridX: 0, gridY: 0, isActive: true };
    this.editing.set({ id: t?.id ?? null });
  }

  protected async saveTable() {
    const id = this.editing()?.id;
    try {
      const body = { ...this.tf, seats: +this.tf.seats, gridX: +this.tf.gridX, gridY: +this.tf.gridY };
      if (id) await this.tablesApi.update(id, body);
      else await this.tablesApi.create(body);
      this.editing.set(null);
      this.toasts.show('Table saved');
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async deleteTable(id: string) {
    try {
      await this.tablesApi.remove(id);
      this.editing.set(null);
      this.toasts.show('Table deleted');
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  /** Issues a new QR key for the table. Printed codes and saved links with the old one stop working. */
  protected async newQrCode(id: string) {
    if (!confirm('Make a new QR code for this table? The printed code and any saved links stop working, so print and replace it.')) return;
    try {
      await this.tablesApi.rotateQrKey(id);
      this.editing.set(null);
      this.toasts.show('New QR code made. Print and replace the old one.');
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected print() {
    window.print();
  }
}
