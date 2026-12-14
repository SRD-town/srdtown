/**
 * Bulk-overwrites the application's command set, globally (phase 14): the
 * same four commands in every server Kith's bot is in, and in a DM with it.
 * PUT replaces the whole set, it does not merge. Run it after any change to
 * src/discord/commands.ts; Discord can take a while to show a global change.
 *
 *   DISCORD_APPLICATION_ID=… DISCORD_BOT_TOKEN=… bun run commands:register
 *
 * With DISCORD_GUILD_ID set as well, it also clears that server's own
 * guild-scoped set, which Kith registered before its commands went global, so
 * the server doesn't list every command twice.
 *
 * Pass --guild to register to DISCORD_GUILD_ID only (to try a change in one
 * server first), and --clear to remove every command instead.
 */
import { commands } from "../src/discord/commands.ts";

const applicationId = process.env.DISCORD_APPLICATION_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;
const guildId = process.env.DISCORD_GUILD_ID;
const guildOnly = process.argv.includes("--guild");
const clear = process.argv.includes("--clear");

if (!applicationId || !botToken || (guildOnly && !guildId)) {
  console.error("Set DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN (and DISCORD_GUILD_ID with --guild).");
  process.exit(1);
}

const base = `https://discord.com/api/v10/applications/${applicationId}`;

async function put(url: string, body: unknown): Promise<{ name: string }[]> {
  const response = await fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bot ${botToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    console.error(response.status, await response.text());
    process.exit(1);
  }
  return (await response.json()) as { name: string }[];
}

const where = guildOnly ? `guild ${guildId}` : "every server (global)";
const registered = await put(guildOnly ? `${base}/guilds/${guildId}/commands` : `${base}/commands`, clear ? [] : commands);
console.log(`${clear ? "Cleared" : "Registered"} ${registered.length} command(s) in ${where}`);
for (const command of registered) console.log(`  /${command.name}`);

if (!guildOnly && guildId) {
  await put(`${base}/guilds/${guildId}/commands`, []);
  console.log(`Cleared guild ${guildId}'s own command set, so it lists each command once.`);
}
