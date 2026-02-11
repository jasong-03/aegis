import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { Transaction } from '@mysten/sui/transactions';
import { signAndExecute, getPackageId, SUI_CLOCK } from '../sui/client.js';
import { notifyDelegationCreated } from '../agents/vault.js';

export const delegateCommand = new SlashCommandBuilder()
  .setName('delegate')
  .setDescription('Create a DelegationCap for an agent')
  .addStringOption(opt =>
    opt.setName('agent').setDescription('Agent name').setRequired(true))
  .addIntegerOption(opt =>
    opt.setName('budget').setDescription('Daily budget in MIST (1 SUI = 1e9 MIST)').setRequired(true))
  .addIntegerOption(opt =>
    opt.setName('per_tx').setDescription('Per-TX cap in MIST').setRequired(true))
  .addIntegerOption(opt =>
    opt.setName('duration').setDescription('Duration in days').setRequired(true))
  .addStringOption(opt =>
    opt.setName('agent_address').setDescription('Agent Sui address').setRequired(true));

export async function handleDelegate(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply();

  const agentName = interaction.options.getString('agent', true);
  const dailyCap = interaction.options.getInteger('budget', true);
  const perTxCap = interaction.options.getInteger('per_tx', true);
  const duration = interaction.options.getInteger('duration', true);
  const agentAddress = interaction.options.getString('agent_address', true);

  try {
    const pkg = getPackageId();
    const tx = new Transaction();

    const cap = tx.moveCall({
      target: `${pkg}::delegation::create_delegation`,
      arguments: [
        tx.pure.u64(dailyCap),
        tx.pure.u64(perTxCap),
        tx.pure.u64(duration),
        tx.pure.vector('address', []),
        tx.pure.vector('u8', [1, 2, 3]),
        tx.object(SUI_CLOCK),
      ],
    });

    tx.transferObjects([cap], tx.pure.address(agentAddress));

    const result = await signAndExecute(tx);
    const effects = result.effects;

    const createdCap = result.objectChanges?.find(
      (o) => o.type === 'created' && 'objectType' in o && o.objectType?.includes('DelegationCap')
    );
    const capId = createdCap && 'objectId' in createdCap ? createdCap.objectId : 'check explorer';

    await interaction.editReply(
      `**DelegationCap created for ${agentName}** — Status: ${effects?.status?.status ?? 'unknown'}`
    );

    // Post to #vault-control + audit
    await notifyDelegationCreated(
      interaction.client, agentName, capId, dailyCap, perTxCap, duration, agentAddress, result.digest,
    );
  } catch (err) {
    console.error('delegate error:', err);
    await interaction.editReply(`Failed to create delegation: ${err}`);
  }
}
