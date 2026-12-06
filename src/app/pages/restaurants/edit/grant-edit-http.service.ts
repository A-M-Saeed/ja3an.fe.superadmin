import { HttpClient, HttpContext } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, catchError, map, throwError } from 'rxjs'
import { toApiError } from '@core/http/api-error'
import { Result, unwrap } from '@core/http/api-result'
import { apiUrl } from '@core/http/api-url'
import { KEEP_HTTP_ERROR, SKIP_RETRY } from '@core/http/http-context'
import {
  Basics,
  Branch,
  Device,
  OrderingSettings,
  Settings
} from '../restaurant-details.types'
import {
  BasicsRequest,
  BranchInfoRequest,
  DeliveryRequest,
  DeviceNameRequest,
  EditResponse,
  GrantEditApi,
  LocationRequest,
  LogoSection,
  OrderingSettingsRequest,
  SettingsRequest,
  WorkingHoursRequest
} from './grant-edit-api.types'

/**
 * `SuperAdmin/Grants/{grantId}/...` edit writes. Every URL carries the grant
 * id and never a restaurant id. Writes are never retried automatically and
 * keep their error (the section shows it inline, no global toast, the change
 * is never shown as saved). `ApiError.holder` is kept by `toApiError` for
 * `Grant.NotHolder`.
 */
@Injectable({ providedIn: 'root' })
export class GrantEditHttpService implements GrantEditApi {
  private readonly http = inject(HttpClient)

  updateBasics(
    grantId: string,
    body: BasicsRequest
  ): Observable<EditResponse<Basics>> {
    return this.write('put', this.restaurant(grantId, 'Basics'), body)
  }

  updateOrderingSettings(
    grantId: string,
    body: OrderingSettingsRequest
  ): Observable<EditResponse<OrderingSettings>> {
    return this.write('put', this.restaurant(grantId, 'OrderingSettings'), body)
  }

  updateSettings(
    grantId: string,
    body: SettingsRequest
  ): Observable<EditResponse<Settings>> {
    return this.write('put', this.restaurant(grantId, 'Settings'), body)
  }

  uploadLogo(
    grantId: string,
    file: File
  ): Observable<EditResponse<LogoSection>> {
    const form = new FormData()
    form.append('file', file)
    return this.write('post', this.restaurant(grantId, 'Logo'), form)
  }

  updateBranchInfo(
    grantId: string,
    branchId: string,
    body: BranchInfoRequest
  ): Observable<EditResponse<Branch>> {
    return this.write('put', this.branch(grantId, branchId, 'Info'), body)
  }

  updateWorkingHours(
    grantId: string,
    branchId: string,
    body: WorkingHoursRequest
  ): Observable<EditResponse<Branch>> {
    return this.write(
      'put',
      this.branch(grantId, branchId, 'WorkingHours'),
      body
    )
  }

  updateBranchLocation(
    grantId: string,
    branchId: string,
    body: LocationRequest
  ): Observable<EditResponse<Branch>> {
    return this.write('put', this.branch(grantId, branchId, 'Location'), body)
  }

  updateBranchDelivery(
    grantId: string,
    branchId: string,
    body: DeliveryRequest
  ): Observable<EditResponse<Branch>> {
    return this.write('put', this.branch(grantId, branchId, 'Delivery'), body)
  }

  renameDevice(
    grantId: string,
    deviceId: string,
    body: DeviceNameRequest
  ): Observable<EditResponse<Device>> {
    return this.write('put', this.device(grantId, deviceId, 'Name'), body)
  }

  deactivateDevice(
    grantId: string,
    deviceId: string
  ): Observable<EditResponse<Device>> {
    return this.write('post', this.device(grantId, deviceId, 'Deactivate'), {})
  }

  private base(grantId: string): string {
    return `SuperAdmin/Grants/${encodeURIComponent(grantId)}`
  }

  private restaurant(grantId: string, action: string): string {
    return `${this.base(grantId)}/Restaurant/${action}`
  }

  private branch(grantId: string, branchId: string, action: string): string {
    return `${this.base(grantId)}/Branches/${encodeURIComponent(branchId)}/${action}`
  }

  private device(grantId: string, deviceId: string, action: string): string {
    return `${this.base(grantId)}/Devices/${encodeURIComponent(deviceId)}/${action}`
  }

  private write<T>(
    method: 'put' | 'post',
    path: string,
    body: object | FormData
  ): Observable<EditResponse<T>> {
    const context = new HttpContext()
      .set(KEEP_HTTP_ERROR, true)
      .set(SKIP_RETRY, true)
    const url = apiUrl(path)
    const request$ =
      method === 'put'
        ? this.http.put<Result<EditResponse<T>>>(url, body, { context })
        : this.http.post<Result<EditResponse<T>>>(url, body, { context })
    return request$.pipe(
      map(unwrap),
      catchError((e: unknown) => throwError(() => toApiError(e)))
    )
  }
}
