// <BackupTools>: <st-backup-tools> for Vue. Props are the element's properties; listen with `@st-…`.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrapVue } from '../internal/vue'
import type { VueWrapper } from '../internal/vue'
import type { BackupImporter } from '../backup-tools'
import '../backup-tools'

export type BackupToolsProps = {
  readonly noun?: string | undefined
  readonly count?: number | undefined
  readonly large?: boolean | undefined
  readonly failed?: string | undefined
  readonly importer?: BackupImporter | undefined
}

export const BackupTools: VueWrapper<BackupToolsProps> = wrapVue<BackupToolsProps>(
  'StBackupTools',
  'st-backup-tools',
  ['noun', 'count', 'large', 'failed', 'importer']
)
