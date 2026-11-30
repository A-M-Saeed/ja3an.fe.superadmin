/**
 * A form that is dirty or saving. `getText()` returns the typed text so the
 * unsaved-work dialog can offer it for copying.
 */
export interface UnsavedRegistration {
  sectionKey: string
  label: string
  getText(): string
}

/** What `UnsavedChangesService.snapshot()` returns: the text read at that moment. */
export interface UnsavedItem {
  sectionKey: string
  label: string
  text: string
}
