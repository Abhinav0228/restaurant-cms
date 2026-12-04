import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toasts } from '@core/ui/toasts';
import { Icon } from '@shared/ui/icon/icon';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet />
    <div class="toasts" role="status" aria-live="polite">
      @for (t of toasts.list(); track t.id) {
        <div class="toast" [class.error]="t.kind === 'error'">
          @if (t.kind === 'error') { <app-icon name="alert" [size]="18" /> }
          <span>{{ t.text }}</span>
          <button class="icon-btn" (click)="toasts.dismiss(t.id)" aria-label="Dismiss"><app-icon name="close" [size]="16" /></button>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts { position: fixed; z-index: 60; left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); transform: translateX(-50%);
      display: grid; gap: 8px; width: min(440px, calc(100vw - 24px)); pointer-events: none; }
    @media (min-width: 900px) { .toasts { bottom: 24px; } }
    .toast { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 16px; border-radius: 14px;
      background: var(--ink); color: var(--cream); font-size: var(--t-sm); animation: slide-up .22s var(--ease); }
    .toast span { flex: 1; }
    .toast .icon-btn { width: 32px; height: 32px; color: inherit; }
    .toast.error { background: var(--accent); color: var(--accent-ink); }
  `,
})
export class App {
  protected readonly toasts = inject(Toasts);
}
