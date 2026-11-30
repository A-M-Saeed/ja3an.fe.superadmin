import { Injector, InjectionToken, inject } from '@angular/core'
import { Observable, defer, from, shareReplay, switchMap } from 'rxjs'
import { ApiError } from '@core/http/api-error'
import { loadMockGrantEditApi } from '@core/mocks/mock-registry'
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
import { GrantEditHttpService } from './grant-edit-http.service'
import { GRANT_EDIT_MOCK_ACTIVE } from './grant-edit-mock-active'

/**
 * Production-safe stand-in for the mock: it loads the mock service on the
 * first call through the mock registry, which the dev and production builds
 * replace with a no-op (research R1).
 */
class LazyGrantEditApi implements GrantEditApi {
  private readonly api$: Observable<GrantEditApi>

  constructor(injector: Injector) {
    this.api$ = defer(() => from(loadMockGrantEditApi(injector))).pipe(
      switchMap(async (api) => {
        if (!api) throw new ApiError({ status: 0, code: 'Unknown' })
        return api
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    )
  }

  updateBasics(
    grantId: string,
    body: BasicsRequest
  ): Observable<EditResponse<Basics>> {
    return this.api$.pipe(switchMap((api) => api.updateBasics(grantId, body)))
  }

  updateOrderingSettings(
    grantId: string,
    body: OrderingSettingsRequest
  ): Observable<EditResponse<OrderingSettings>> {
    return this.api$.pipe(
      switchMap((api) => api.updateOrderingSettings(grantId, body))
    )
  }

  updateSettings(
    grantId: string,
    body: SettingsRequest
  ): Observable<EditResponse<Settings>> {
    return this.api$.pipe(switchMap((api) => api.updateSettings(grantId, body)))
  }

  uploadLogo(
    grantId: string,
    file: File
  ): Observable<EditResponse<LogoSection>> {
    return this.api$.pipe(switchMap((api) => api.uploadLogo(grantId, file)))
  }

  updateBranchInfo(
    grantId: string,
    branchId: string,
    body: BranchInfoRequest
  ): Observable<EditResponse<Branch>> {
    return this.api$.pipe(
      switchMap((api) => api.updateBranchInfo(grantId, branchId, body))
    )
  }

  updateWorkingHours(
    grantId: string,
    branchId: string,
    body: WorkingHoursRequest
  ): Observable<EditResponse<Branch>> {
    return this.api$.pipe(
      switchMap((api) => api.updateWorkingHours(grantId, branchId, body))
    )
  }

  updateBranchLocation(
    grantId: string,
    branchId: string,
    body: LocationRequest
  ): Observable<EditResponse<Branch>> {
    return this.api$.pipe(
      switchMap((api) => api.updateBranchLocation(grantId, branchId, body))
    )
  }

  updateBranchDelivery(
    grantId: string,
    branchId: string,
    body: DeliveryRequest
  ): Observable<EditResponse<Branch>> {
    return this.api$.pipe(
      switchMap((api) => api.updateBranchDelivery(grantId, branchId, body))
    )
  }

  renameDevice(
    grantId: string,
    deviceId: string,
    body: DeviceNameRequest
  ): Observable<EditResponse<Device>> {
    return this.api$.pipe(
      switchMap((api) => api.renameDevice(grantId, deviceId, body))
    )
  }

  deactivateDevice(
    grantId: string,
    deviceId: string
  ): Observable<EditResponse<Device>> {
    return this.api$.pipe(
      switchMap((api) => api.deactivateDevice(grantId, deviceId))
    )
  }
}

/** Picks the mock (lazy, through the registry) or the HTTP service by flag. */
export function createGrantEditApi(): GrantEditApi {
  return inject(GRANT_EDIT_MOCK_ACTIVE)
    ? new LazyGrantEditApi(inject(Injector))
    : inject(GrantEditHttpService)
}

/** Also provided on the shell route: every edit store injects it. */
export const GRANT_EDIT_API = new InjectionToken<GrantEditApi>(
  'GRANT_EDIT_API',
  { providedIn: 'root', factory: createGrantEditApi }
)
