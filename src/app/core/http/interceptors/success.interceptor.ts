import { HttpEventType, HttpInterceptorFn } from '@angular/common/http'
import { inject } from '@angular/core'
import { tap } from 'rxjs'
import { ToasterService } from '../../../shared/services/toaster.service'
import { SHOW_SUCCESS_TOAST } from '../http-context'

/** Opt-in: a success toast only for a request carrying `SHOW_SUCCESS_TOAST`. */
export const successInterceptor: HttpInterceptorFn = (req, next) => {
  const key = req.context.get(SHOW_SUCCESS_TOAST)
  if (!key) return next(req)
  const toaster = inject(ToasterService)
  return next(req).pipe(
    tap((event) => {
      if (event.type === HttpEventType.Response) toaster.success(key)
    })
  )
}
