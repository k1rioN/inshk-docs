/** Типы для core.js (порт certs.js одногруппника). */
export type Participant = {
  name: string
  team: string
  school: string
  grade: string
  theme: string
  score: string
  award: string
  type: string
  mentor: string
  date: string
  /** Название мероприятия на бланке, без кавычек. */
  event?: string
}
export type AwardGroup = 'winner' | 'prizer' | 'part'
export type Variant = { id: string; bg: string; group: AwardGroup; label: string }

export const REQUIRED: Record<string, string>
export const VARIANTS: Variant[]
export const DOC_TYPES: Record<AwardGroup, string>
export const CW: number
export const CH: number
export function awardGroup(award: string): AwardGroup
export function norm(s: string): string
export function dativeFIO(fio: string): string
export function parseParticipants(data: string | unknown[][]): { list: Participant[]; error: string }
export function renderCert(canvas: HTMLCanvasElement, p: Participant, v: Variant): Promise<void>
export function jpegBlob(canvas: HTMLCanvasElement): Promise<Blob>
export function pdfFromJpegs(jpegs: Uint8Array[], w: number, h: number): Blob
export function downloadBlob(blob: Blob, name: string): void
