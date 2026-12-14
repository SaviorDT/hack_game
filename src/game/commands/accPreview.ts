import type { WorldState } from '../domain/WorldState.ts'
import type { MousePoint } from './CommandContext.ts'
import { resolveAccSources, resolveAccTarget } from './executors/accTargets.ts'

/** What a drafted, not yet submitted, `acc` command points at. */
export interface AccPreview {
  readonly sourceIds: readonly string[]
  /** Absent until the second argument resolves. */
  readonly target?: { readonly x: number; readonly y: number; readonly objectId?: string }
}

export const EMPTY_ACC_PREVIEW: AccPreview = { sourceIds: [] }

/** Reads a command draft. Pass `mouse` only when the Mouse Target is enabled. */
export function resolveAccPreview(state: WorldState, draft: string, mouse?: MousePoint): AccPreview {
  const [name, label1, label2, ...rest] = draft.trim().split(/\s+/)
  if (state.outcome !== 'playing' || name.toLowerCase() !== 'acc' || !label1 || rest.length > 0) {
    return EMPTY_ACC_PREVIEW
  }

  const target = label2 ? resolveAccTarget(state, label2, mouse) : undefined
  const sourceIds = resolveAccSources(state, label1, target?.object?.id).objects.map((object) => object.id)
  if (!target || (target.object && sourceIds.includes(target.object.id))) return { sourceIds }
  return { sourceIds, target: { x: target.x, y: target.y, objectId: target.object?.id } }
}

/**
 * How far a command draft has come, for staged feedback (music degrade, camera glitch): `off` outside command mode,
 * `command` once it opens, `source` once a drafted `acc` names A, `target` once it names B.
 */
export type AccFeedbackStage = 'off' | 'command' | 'source' | 'target'

export function accFeedbackStage(commandMode: boolean, preview: AccPreview): AccFeedbackStage {
  if (!commandMode) return 'off'
  if (preview.target) return 'target'
  return preview.sourceIds.length > 0 ? 'source' : 'command'
}

/** Whether `after` names a source or a target that `before` did not: A or B has just been finished. */
export function finishesAccArgument(state: WorldState, before: string, after: string, mouse?: MousePoint): boolean {
  const previous = resolveAccPreview(state, before, mouse)
  const next = resolveAccPreview(state, after, mouse)
  if (next.target && !previous.target) return true
  return next.sourceIds.some((id) => !previous.sourceIds.includes(id))
}
