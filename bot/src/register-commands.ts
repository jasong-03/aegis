import { REST, Routes } from 'discord.js';
import dotenv from 'dotenv';
import { delegateCommand } from './commands/delegate.js';
import { revokeCommand } from './commands/revoke.js';
import { statusCommand } from './commands/status.js';
import { simulateCommand } from './commands/simulate.js';

dotenv.config();

const commands = [delegateCommand, revokeCommand, statusCommand, simulateCommand].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN!);

async function register() {
  const clientId = process.env.DISCORD_CLIENT_ID!;
  const guildId = process.env.DISCORD_GUILD_ID!;

  console.log(`Registering ${commands.length} commands for guild ${guildId}...`);

  await rest.put(
    Routes.applicationGuildCommands(clientId, guildId),
    { body: commands },
  );

  console.log('Commands registered.');
}

register().catch(console.error);
