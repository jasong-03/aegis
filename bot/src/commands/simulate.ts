import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { simulateScoutOpportunity, simulateSecurityIncident } from '../agents/scout.js';

export const simulateCommand = new SlashCommandBuilder()
  .setName('simulate')
  .setDescription('Trigger a demo simulation')
  .addStringOption(opt =>
    opt.setName('scenario')
      .setDescription('Which scenario to simulate')
      .setRequired(true)
      .addChoices(
        { name: 'Scout finds DeFi opportunity', value: 'opportunity' },
        { name: 'Security incident (blocked protocol)', value: 'incident' },
      ));

export async function handleSimulate(interaction: ChatInputCommandInteraction) {
  const scenario = interaction.options.getString('scenario', true);

  await interaction.reply({ content: `Simulating **${scenario}**...`, ephemeral: true });

  if (scenario === 'opportunity') {
    await simulateScoutOpportunity(interaction.client);
  } else if (scenario === 'incident') {
    await simulateSecurityIncident(interaction.client);
  }
}
