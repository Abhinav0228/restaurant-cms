import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TenantStore } from '@core/tenant/tenant.store';
import { PublicSiteStore } from '@features/public-site/data-access/public-site.store';
import { ThemeToggle } from '@shared/ui/theme-toggle/theme-toggle';

@Component({
  selector: 'app-public-header',
  imports: [RouterLink, RouterLinkActive, ThemeToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="bar">
      <a [routerLink]="tenant.link()" class="brand"><span class="mark" aria-hidden="true"></span>{{ shown() }}</a>
      <nav>
        <a [routerLink]="tenant.link('menu')" routerLinkActive="on">Menu</a>
        <a [routerLink]="tenant.link('reserve')" routerLinkActive="on" class="book">Book a table</a>
        <app-theme-toggle />
      </nav>
    </header>
  `,
  styles: `
    .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px clamp(16px, 4vw, 48px); }
    .brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 740; font-size: var(--t-lg); text-decoration: none; letter-spacing: -0.02em; }
    .mark { width: 24px; height: 24px; border-radius: 50%; background: var(--ink); position: relative; }
    .mark::after { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: var(--accent); }
    nav { display: flex; align-items: center; gap: 4px; }
    nav a { padding: 8px 14px; border-radius: 999px; text-decoration: none; font-weight: 560; }
    nav a.on { background: var(--ink); color: var(--cream); }
    .book { border: 1.5px solid var(--ink); }
    @media (max-width: 480px) { nav a:not(.book) { display: none; } }
  `,
})
export class PublicHeader {
  protected readonly tenant = inject(TenantStore);
  private readonly site = inject(PublicSiteStore);
  readonly name = input('');
  protected readonly shown = computed(() => this.name() || this.site.name());

  constructor() {
    void this.site.load();
  }
}

@Component({
  selector: 'app-public-footer',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="foot">
      <span>{{ shown() }}</span>
      <a routerLink="/login">Staff sign in</a>
    </footer>
  `,
  styles: `
    .foot { display: flex; justify-content: space-between; gap: 12px; padding: 32px clamp(16px, 4vw, 48px); margin-top: 64px;
      border-top: 1.5px solid var(--line); color: var(--ink-3); font-size: var(--t-sm); }
  `,
})
export class PublicFooter {
  private readonly site = inject(PublicSiteStore);
  readonly name = input('');
  protected readonly shown = computed(() => this.name() || this.site.name());
}
