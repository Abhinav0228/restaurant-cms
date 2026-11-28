import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { syncThemeColor } from '@core/theme/palette';
import { storage } from '@core/storage/storage';
import { Icon } from '@shared/ui/icon/icon';

@Component({
  selector: 'app-theme-toggle',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button class="icon-btn" (click)="toggle()" [attr.aria-label]="dark() ? 'Switch to light theme' : 'Switch to dark theme'"
      [title]="dark() ? 'Light theme' : 'Dark theme'">
      <app-icon [name]="dark() ? 'sun' : 'moon'" />
    </button>
  `,
})
export class ThemeToggle {
  protected readonly dark = signal(document.documentElement.dataset['theme'] === 'dark');

  toggle() {
    const next = !this.dark();
    this.dark.set(next);
    document.documentElement.dataset['theme'] = next ? 'dark' : 'light';
    syncThemeColor();
    storage.set('rcms.theme', next ? 'dark' : 'light');
  }
}
