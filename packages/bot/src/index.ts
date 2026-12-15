// @kithtown/bot: the Discord plumbing every SRD site's bot repeats, on
// @randsum/discord. Sites import Discord from here, never @randsum/discord.
export * from '@randsum/discord'
export type {
  CommandJson,
  CommandListEntry,
  CommandListModuleOptions,
  CommandListOptions,
  CommandOptionJson
} from './command-list'
export { commandList, renderCommandListModule } from './command-list'
export type { CreditOptions } from './credit'
export { JRVS_WORKS, ROLLS_BY_RANDSUM, botFooter, familyCredit, sourceField } from './credit'
export type {
  DeployAuth,
  DeployCommandsOptions,
  DeployCommandsResult
} from './deploy-commands'
export { DeployCommandsError, deployCommands, deployCommandsFromEnv } from './deploy-commands'
export type { CustomIdOptions, CustomIds, Field, ParsedCustomId } from './custom-id'
export {
  CUSTOM_ID_MAX,
  CustomIdError,
  customIds,
  joinFields,
  readFlag,
  readInt,
  splitFields
} from './custom-id'
export type { DiceLimits, DiceProblem, DiceResult, NotationRollOptions } from './dice'
export { DICE_LIMITS, notationProblem, rollDie, rollNotation } from './dice'
export type { GeneratedExport, GeneratedModuleOptions } from './generated'
export { renderGeneratedModule } from './generated'
export type { PicturedComponent, SampleRepliesModuleOptions, SampleReply } from './samples'
export { renderSampleRepliesModule, sampleReply } from './samples'
export type { StopSignWords } from './stop-sign'
export { stopSignContent, stopSignWords } from './stop-sign'
export type { FoundTerm, Term, TermFinderOptions } from './terms'
export { createTermFinder } from './terms'
