// <BackupTools>: <st-backup-tools> for React. Props are the element's properties; see ../backup-tools.ts.
// Written by scripts/wrappers.ts from elements.json: edit those, never this file.
import { wrap } from '../internal/react'
import type { Wrapper } from '../internal/react'
import type { BackupImporter, StImportErrorEvent } from '../backup-tools'
import '../backup-tools'

export type { BackupImporter, StImportErrorEvent } from '../backup-tools'

export interface BackupToolsProps {
  readonly noun?: string | undefined
  readonly count?: number | undefined
  readonly large?: boolean | undefined
  readonly failed?: string | undefined
  readonly importer?: BackupImporter | undefined
  readonly onStExport?: ((event: CustomEvent<null>) => void) | undefined
  readonly onStImportError?: ((event: StImportErrorEvent) => void) | undefined
}

export const BackupTools: Wrapper<BackupToolsProps> = wrap<BackupToolsProps>('st-backup-tools', {
  onStExport: 'st-export',
  onStImportError: 'st-import-error'
})
