export type { CliOptions } from './cli'
export { CONFIG_FILES, configOrder, main } from './cli'
export type { BotOnlyOptions, NoRulesTextOptions } from './hygiene'
export { botOnly, noRulesText, trackedFiles } from './hygiene'
export type {
  CheckResult,
  CheckSpec,
  GatesConfig,
  RunGatesOptions,
  RunOptions
} from './registry'
export {
  defineGates,
  formatFailure,
  formatTable,
  GatesConfigError,
  gatesConfigProblems,
  parseArgs,
  runCheck,
  runChecks,
  runGates,
  selectChecks,
  UsageError
} from './registry'
export type {
  Exemption,
  Finding,
  Rule,
  RuleSet,
  RuleSetRunOptions,
  RuleVerdict,
  SetVerdict
} from './rules'
export {
  evaluate,
  exemptionProblems,
  formatFailures,
  isExempt,
  runRuleSets
} from './rules'
export {
  assertScanFloor,
  DEFAULT_SKIP,
  listFiles,
  ScanFloorError,
  scanFloorProblem,
  walk
} from './scan'
export type { BuiltinName, BuiltinOptions } from './checks'
export { BUILTINS, builtinProblems, isBuiltin, runBuiltin } from './checks'
export type { FileSizeOptions } from './checks/file-size'
export { lineCount, runFileSize, scannedFiles, sizeProblems } from './checks/file-size'
export type { Git } from './checks/git'
export { gitIn, listedPaths } from './checks/git'
export type { BuiltinIo } from './checks/io'
export type { MigrationsOptions } from './checks/migrations'
export {
  baseMigrations,
  blobId,
  migrationProblems,
  runMigrations,
  withoutComments
} from './checks/migrations'
export type { TestLayoutOptions } from './checks/test-layout'
export { runTestLayout, scriptDrift, siblingTests, strayTests } from './checks/test-layout'
export type { Manifest, Workspaces } from './checks/workspaces'
export { readWorkspaces, workspaceManifests } from './checks/workspaces'
