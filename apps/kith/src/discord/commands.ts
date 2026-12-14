/**
 * The whole command surface. Four commands, all read-or-initiate, all ephemeral.
 * Administration lives in the dashboard — that is what keeps this list at four.
 *
 * Registered globally (phase 14, `scripts/register-commands.ts`): every one of
 * them is about the person asking, not the server, so each works in any server
 * the bot is in and in a DM with it. Registering this set with a bulk
 * overwrite is also what made Hermuz's commands (/task, /meal, …) cease to exist.
 */

const CHAT_INPUT = 1;
const STRING = 3;
/** Installed to a server (Discord's `GUILD_INSTALL`), never to a person's account. */
const GUILD_INSTALL = 0;
/** Used in a server, or in a DM with the bot. */
const IN_SERVER = 0;
const IN_BOT_DM = 1;
const WHERE = { integration_types: [GUILD_INSTALL], contexts: [IN_SERVER, IN_BOT_DM] } as const;

export const commands = [
  {
    name: "upcoming",
    description: "Everything on the calendar, for you, right now.",
    type: CHAT_INPUT,
    ...WHERE,
  },
  {
    name: "reschedule",
    description: "Suggest another day for an upcoming session.",
    type: CHAT_INPUT,
    ...WHERE,
    options: [
      {
        name: "event",
        description: "Which event?",
        type: STRING,
        required: true,
        autocomplete: true,
      },
    ],
  },
  {
    name: "whos-in",
    description: "Who is in, out and unheard-from — authoritative, not a snapshot.",
    type: CHAT_INPUT,
    ...WHERE,
    options: [
      {
        name: "event",
        description: "Which event? Defaults to the next one you are on the roster for.",
        type: STRING,
        required: false,
        autocomplete: true,
      },
    ],
  },
  {
    name: "console",
    description: "A sign-in link for Kith.",
    type: CHAT_INPUT,
    ...WHERE,
  },
] as const;
