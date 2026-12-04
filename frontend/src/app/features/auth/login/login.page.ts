import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { APP_CONFIG } from '@core/config/app-config';
import { errorMessage } from '@core/http/api-error';
import { AuthStore } from '@core/auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Shown in mock/dev builds only. */
  protected readonly demo = !inject(APP_CONFIG).production;

  protected fill(email: string) {
    this.email = email;
    this.password = 'ChangeMe!123';
    void this.submit();
  }

  protected async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      const user = await this.auth.login(this.email, this.password);
      const next = this.route.snapshot.queryParamMap.get('next');
      await this.router.navigateByUrl(next && /^\/(admin|platform)(\/|$)/.test(next) ? next : this.auth.homeFor(user.role));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
