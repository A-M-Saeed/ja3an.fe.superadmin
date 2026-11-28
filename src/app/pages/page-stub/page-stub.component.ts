import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { ActivatedRoute } from '@angular/router'
import { TranslocoDirective } from '@jsverse/transloco'

/**
 * Temporary placeholder for the sidebar pages: shows the title key of the
 * route (`data.titleKey`) and an empty state. Each later story replaces its
 * stub route; the Polish phase deletes this component.
 */
@Component({
  selector: 'app-page-stub',
  imports: [TranslocoDirective],
  template: `
    <section class="stub" *transloco="let t">
      <h1>{{ titleKey ? t(titleKey) : '' }}</h1>
      <p>{{ t('COMMON.empty') }}</p>
    </section>
  `,
  styles: `
    .stub {
      padding: 1.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PageStubComponent {
  protected readonly titleKey: string | null =
    (inject(ActivatedRoute).snapshot.data['titleKey'] as string | undefined) ??
    null
}
