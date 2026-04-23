// Discord bot integration with web platform
require('dotenv').config();
const { Client, GatewayIntentBits, Events, Collection, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const TicketManager = require('./ticketManager');
const TicketCategory = require('../models/TicketCategory');
const TicketPanel = require('../models/TicketPanel');
const { connectToDatabase } = require('../database/connect');

// Create a new client instance
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
    ]
});

// Create collections
client.commands = new Collection();
client.ticketManager = new TicketManager(client);

// Bot token from environment variables
const token = process.env.DISCORD_BOT_TOKEN;

// Check if token is provided
if (!token) {
    console.error('❌ ERROR: DISCORD_BOT_TOKEN is not defined in .env file');
    console.error('Please create a .env file with DISCORD_BOT_TOKEN=your_bot_token_here');
    process.exit(1);
}

/**
 * Start the Discord bot
 */
async function startDiscordBot() {
    try {
        // Connect to MongoDB
        await connectToDatabase();
        console.log('✅ Discord bot connected to MongoDB');
        
        // Login to Discord
        await client.login(token);
        
        console.log(`✅ Discord bot logged in as ${client.user.tag}`);
        console.log(`👥 Serving ${client.guilds.cache.size} guild(s)`);
        
        // Set bot activity
        client.user.setActivity('Ascendance Platform | /help', { type: 'WATCHING' });
        
    } catch (error) {
        console.error('❌ Failed to start Discord bot:', error);
        process.exit(1);
    }
}

/**
 * Register slash commands
 */
async function registerCommands(clientId) {
    try {
        const { REST, Routes, SlashCommandBuilder } = require('discord.js');
        const rest = new REST({ version: '10' }).setToken(token);
        
        const commands = [
            // Utility commands
            new SlashCommandBuilder()
                .setName('ping')
                .setDescription('Check if the bot is responsive'),
            
            new SlashCommandBuilder()
                .setName('help')
                .setDescription('Show help message with all commands'),
            
            new SlashCommandBuilder()
                .setName('info')
                .setDescription('Get information about the bot'),
            
            new SlashCommandBuilder()
                .setName('server')
                .setDescription('Get information about the current server'),
            
            // Ticket commands
            new SlashCommandBuilder()
                .setName('ticket')
                .setDescription('Create a new support ticket')
                .addStringOption(option =>
                    option.setName('title')
                        .setDescription('Title of the ticket')
                        .setRequired(false))
                .addStringOption(option =>
                    option.setName('description')
                        .setDescription('Description of the issue')
                        .setRequired(false))
                .addStringOption(option =>
                    option.setName('category')
                        .setDescription('Category of the ticket')
                        .setRequired(false)),
            
            new SlashCommandBuilder()
                .setName('close')
                .setDescription('Close a ticket')
                .addStringOption(option =>
                    option.setName('id')
                        .setDescription('Ticket ID (leave empty to close current channel ticket)')
                        .setRequired(false)),
            
            new SlashCommandBuilder()
                .setName('tickets')
                .setDescription('List all open tickets'),
            
            new SlashCommandBuilder()
                .setName('assign')
                .setDescription('Assign a ticket to yourself')
                .addStringOption(option =>
                    option.setName('id')
                        .setDescription('Ticket ID to assign')
                        .setRequired(true)),
            
            new SlashCommandBuilder()
                .setName('category')
                .setDescription('[Staff] Change the category of a ticket')
                .addStringOption(option =>
                    option.setName('name')
                        .setDescription('Select the new ticket category')
                        .setRequired(true)
                        .setAutocomplete(true))
                .addIntegerOption(option =>
                    option.setName('quantity')
                        .setDescription('Optional: Quantity for per-item pricing categories')
                        .setRequired(false)),

            new SlashCommandBuilder()
                .setName('invoice')
                .setDescription('[Staff] Generate an invoice for this ticket based on its category')
                .addNumberOption(option =>
                    option.setName('amount')
                        .setDescription('Quantity (per-item) or Hours (hourly). Not needed for one-time.')
                        .setRequired(false)),
            
            // Ticket panel command
            new SlashCommandBuilder()
                .setName('ticketpanel')
                .setDescription('Set up a ticket panel in this channel')
                .addStringOption(option =>
                    option.setName('title')
                        .setDescription('Title for the panel (default: Create a Ticket)')
                        .setRequired(false))
                .addStringOption(option =>
                    option.setName('description')
                        .setDescription('Description for the panel')
                        .setRequired(false)),
            
            // Web platform integration commands
            new SlashCommandBuilder()
                .setName('linkaccount')
                .setDescription('Link your Discord account to the web platform'),
            
            new SlashCommandBuilder()
                .setName('myinvoices')
                .setDescription('View your invoices from the web platform'),
            
            new SlashCommandBuilder()
                .setName('payinvoice')
                .setDescription('Pay an invoice from the web platform')
                .addStringOption(option =>
                    option.setName('invoice_id')
                        .setDescription('Invoice ID to pay')
                        .setRequired(true)),
            
            // Admin commands
            new SlashCommandBuilder()
                .setName('updatepanels')
                .setDescription('[Admin] Force update all ticket panels with current categories')
                .addStringOption(option =>
                    option.setName('guild_id')
                        .setDescription('Guild ID to update (leave empty for all guilds)')
                        .setRequired(false)),
        ].map(command => command.toJSON());

        console.log('🔄 Registering Discord slash commands...');
        
        // Register commands for all guilds (global registration)
        const globalData = await rest.put(
            Routes.applicationCommands(clientId),
            { body: commands },
        );
        
        console.log(`✅ Successfully registered ${globalData.length} Discord commands globally`);
        
        // Also register commands for specific guild for immediate availability
        const specificGuildId = process.env.GUILD_ID;
        if (specificGuildId) {
            try {
                const guildData = await rest.put(
                    Routes.applicationGuildCommands(clientId, specificGuildId),
                    { body: commands },
                );
                console.log(`✅ Successfully registered ${guildData.length} Discord commands for guild ${specificGuildId}`);
            } catch (guildError) {
                console.error(`⚠️ Failed to register commands for guild ${specificGuildId}:`, guildError.message);
                // Continue even if guild registration fails
            }
        } else {
            console.log('⚠️ No GUILD_ID specified in .env, skipping guild-specific command registration');
        }
        
    } catch (error) {
        console.error('❌ Error registering Discord commands:', error);
    }
}

// Bot ready event
client.once(Events.ClientReady, async readyClient => {
    try {
        // Register slash commands
        await registerCommands(readyClient.user.id);
        
        console.log(`✅ Discord bot is online and ready!`);
        console.log(`🤖 Logged in as ${readyClient.user.tag}`);
        
    } catch (error) {
        console.error('❌ Failed to initialize Discord bot:', error);
    }
});

// Handle slash commands and autocomplete
client.on(Events.InteractionCreate, async interaction => {
    if (interaction.isChatInputCommand()) {
        await handleSlashCommand(interaction);
    } else if (interaction.isAutocomplete()) {
        await handleAutocomplete(interaction);
    } else if (interaction.isButton()) {
        await handleButtonInteraction(interaction);
    }
});

async function handleAutocomplete(interaction) {
    if (interaction.commandName === 'category') {
        const focusedValue = interaction.options.getFocused();
        
        try {
            const categories = await TicketCategory.findActiveCategories();
            
            // Filter categories based on what the user has typed so far
            const filtered = categories.filter(cat => 
                cat.name.toLowerCase().includes(focusedValue.toLowerCase())
            );
            
            // Discord limits autocomplete to 25 choices
            const choices = filtered.slice(0, 25).map(cat => ({
                name: cat.name,
                value: cat.name
            }));
            
            await interaction.respond(choices);
        } catch (error) {
            console.error('Autocomplete error:', error);
            await interaction.respond([]);
        }
    }
}

// Handle message events for real-time transcripts
client.on(Events.MessageCreate, async message => {
    // DO NOT ignore messages from bots - we want to log bot messages too
    // Only ignore messages in DMs
    if (!message.guild) return;
    
    try {
        // Check if this is a ticket channel
        const Ticket = require('../models/Ticket');
        const ticket = await Ticket.findByChannelId(message.channel.id);
        
        if (!ticket) {
            // Not a ticket channel, ignore
            return;
        }
        
        // Prepare message data
        const messageData = {
            messageId: message.id,
            authorId: message.author.id,
            authorName: message.author.tag,
            content: message.content,
            timestamp: message.createdAt,
            attachments: [],
            embeds: [],
            isSystem: message.author.bot // Mark bot messages as system messages
        };
        
        // Extract attachments
        if (message.attachments.size > 0) {
            message.attachments.forEach(attachment => {
                messageData.attachments.push({
                    name: attachment.name,
                    url: attachment.url,
                    type: attachment.contentType || 'unknown'
                });
            });
        }
        
        // Extract embeds
        if (message.embeds.length > 0) {
            message.embeds.forEach(embed => {
                messageData.embeds.push({
                    title: embed.title,
                    description: embed.description,
                    url: embed.url
                });
            });
        }
        
        // Save message to transcript
        await ticket.addMessageToTranscript(messageData);
        
        console.log(`📝 Message saved to transcript for ticket ${ticket.ticketId} from ${message.author.tag} (${message.author.bot ? 'bot' : 'user'})`);
        
    } catch (error) {
        console.error('Error handling message for transcript:', error);
    }
});

/**
 * Check if a user is staff (admin or has staff role)
 * @param {GuildMember} member - The Discord guild member
 * @param {string} guildId - The Discord guild ID
 * @returns {Promise<boolean>} True if user is staff
 */
async function isStaffMember(member, guildId) {
    // Check if user has administrator permission
    if (member.permissions.has(PermissionsBitField.Flags.Administrator)) {
        return true;
    }

    const GuildSettings = require('../models/GuildSettings');
    const settings = await GuildSettings.findOne({ guildId });

    if (settings && settings.staffRoles && settings.staffRoles.length > 0) {
        // If specific staff roles are set in db, check against those
        return member.roles.cache.some(role => settings.staffRoles.includes(role.id));
    }
    
    // Fallback: Define staff role names (case-insensitive)
    const staffRoleNames = [
        'staff',
        'support',
        'moderator',
        'mod',
        'admin',
        'support staff',
        'ticket support',
        'ascendance staff'
    ];
    
    // Check if user has any staff role
    return member.roles.cache.some(role => 
        staffRoleNames.some(staffRoleName => 
            role.name.toLowerCase().includes(staffRoleName.toLowerCase())
        )
    );
}

// Handle slash commands
async function handleSlashCommand(interaction) {
    const { commandName } = interaction;

    try {
        switch (commandName) {
            case 'ping':
                await interaction.reply('Pong! 🏓');
                break;
                
            case 'help':
                await showHelp(interaction);
                break;
                
            case 'info':
                await showBotInfo(interaction);
                break;
                
            case 'server':
                await showServerInfo(interaction);
                break;
                
            case 'ticket':
                await createTicket(interaction);
                break;
                
            case 'close':
                await closeTicket(interaction);
                break;
                
            case 'tickets':
                await listTickets(interaction);
                break;
                
            case 'assign':
                await assignTicket(interaction);
                break;
                
            case 'category':
                await changeCategory(interaction);
                break;

            case 'invoice':
                await generateTicketInvoice(interaction);
                break;

            case 'ticketpanel':
                await setupTicketPanel(interaction);
                break;
                
            case 'linkaccount':
                await linkAccount(interaction);
                break;
                
            case 'myinvoices':
                await showMyInvoices(interaction);
                break;
                
            case 'payinvoice':
                await payInvoice(interaction);
                break;
                
            case 'updatepanels':
                await updatePanels(interaction);
                break;
                
            default:
                await interaction.reply({ content: 'Unknown command. Use `/help` to see available commands.', ephemeral: true });
        }
    } catch (error) {
        console.error(`Error handling command ${commandName}:`, error);
        try {
            await interaction.reply({ 
                content: `❌ An error occurred: ${error.message}`, 
                ephemeral: true 
            });
        } catch (replyError) {
            console.error('Failed to send error response:', replyError);
        }
    }
}

// Handle button interactions
async function handleButtonInteraction(interaction) {
    const { customId } = interaction;
    
    try {
        // Check if it's a panel button (starts with create_ticket_)
        if (customId.startsWith('create_ticket_')) {
            await handlePanelButton(interaction);
            return;
        }
        
        // Handle quantity modal submission for 'per_item' pricing type
        if (interaction.isModalSubmit() && customId.startsWith('qty_modal_')) {
            const categorySlug = customId.replace('qty_modal_', '');
            const quantityValue = interaction.fields.getTextInputValue('quantity');
            const quantity = parseInt(quantityValue, 10);
            
            if (isNaN(quantity) || quantity <= 0) {
                return await interaction.reply({ content: '❌ Please enter a valid positive number for quantity.', ephemeral: true });
            }
            
            await interaction.deferReply({ ephemeral: true });
            
            const categories = await TicketCategory.findActiveCategories();
            const category = categories.find(cat => 
                cat.name.toLowerCase().replace(/[^a-z0-9]/g, '_') === categorySlug
            );
            
            if (!category) {
                return await interaction.editReply({ content: '❌ Category not found.', ephemeral: true });
            }
            
            try {
                // Pass quantity inside options
                const result = await client.ticketManager.createTicket({
                    guildId: interaction.guild.id,
                    userId: interaction.user.id,
                    username: interaction.user.username,
                    category: category.name,
                    title: `${category.name} Ticket`,
                    description: `Ticket created via panel for ${category.name}. Specified Quantity: **${quantity}**.\nPlease describe your issue in the ticket channel.`,
                    quantity: quantity // Newly added property
                });
                
                await interaction.editReply({
                    content: `✅ **${category.name}** ticket created successfully!\n**Ticket ID:** ${result.ticketId}\n**Channel:** <#${result.channelId}>`,
                    ephemeral: true
                });
            } catch (error) {
                console.error('Error creating ticket via modal:', error);
                await interaction.editReply({ content: `❌ Failed to create ticket: ${error.message}`, ephemeral: true });
            }
            return;
        }
        
        switch (customId) {
            case 'close_ticket':
                await handleCloseButton(interaction);
                break;
                
            case 'claim_ticket':
                await handleClaimButton(interaction);
                break;
                
            case 'transcript_ticket':
                await handleTranscriptButton(interaction);
                break;
                
            case 'link_account':
                await handleLinkAccountButton(interaction);
                break;
                
            case 'complete_service':
                await handleCompleteServiceButton(interaction);
                break;
                
            case 'add_notes':
                await handleAddNotesButton(interaction);
                break;
                
            default:
                // Ignore unknown buttons
                break;
        }
    } catch (error) {
        console.error(`Error handling button ${customId}:`, error);
        try {
            await interaction.reply({ 
                content: `❌ An error occurred: ${error.message}`, 
                ephemeral: true 
            });
        } catch (replyError) {
            console.error('Failed to send error response:', replyError);
        }
    }
}

// Command implementations (simplified - full implementations would be in separate files)
async function showHelp(interaction) {
    const helpEmbed = new EmbedBuilder()
        .setColor(0x0099ff)
        .setTitle('🎫 Ascendance Platform Bot Help')
        .setDescription('Here are the available commands:')
        .addFields(
            { name: '🎫 Ticket Commands', value: '━━━━━━━━━━━━━━━━━━', inline: false },
            { name: '/ticket', value: 'Create a new support ticket', inline: true },
            { name: '/close', value: 'Close the current ticket', inline: true },
            { name: '/tickets', value: 'List all open tickets', inline: true },
            { name: '/assign [ticket_id]', value: 'Assign a ticket to yourself', inline: true },
            { name: '/ticketpanel', value: 'Set up a ticket panel in a channel', inline: true },
            { name: '\u200B', value: '\u200B', inline: false },
            { name: '🌐 Web Platform Commands', value: '━━━━━━━━━━━━━━━━━━', inline: false },
            { name: '/linkaccount', value: 'Link your Discord to web platform', inline: true },
            { name: '/myinvoices', value: 'View your invoices', inline: true },
            { name: '/payinvoice [invoice_id]', value: 'Pay an invoice', inline: true },
            { name: '\u200B', value: '\u200B', inline: false },
            { name: '🔧 Utility Commands', value: '━━━━━━━━━━━━━━━━━━', inline: false },
            { name: '/ping', value: 'Check if the bot is responsive', inline: true },
            { name: '/help', value: 'Show this help message', inline: true },
            { name: '/info', value: 'Get information about the bot', inline: true },
            { name: '/server', value: 'Get server information', inline: true }
        )
        .setFooter({ text: 'Visit our web platform for full features' })
        .setTimestamp();

    await interaction.reply({ embeds: [helpEmbed] });
}

async function showBotInfo(interaction) {
    const infoEmbed = new EmbedBuilder()
        .setColor(0x00ff00)
        .setTitle('🤖 Ascendance Platform Bot Information')
        .setDescription('Discord bot integrated with Ascendance web platform')
        .addFields(
            { name: 'Version', value: '2.0.0', inline: true },
            { name: 'Platform', value: 'Full-stack with React frontend', inline: true },
            { name: 'Features', value: 'Tickets, Invoices, Payments', inline: true },
            { name: 'Payment Gateways', value: 'PayPal', inline: true },
            { name: 'Database', value: 'MongoDB ✅', inline: true },
            { name: 'Web Platform', value: 'http://localhost:3000', inline: true }
        )
        .setFooter({ text: 'Built with discord.js & Express.js' })
        .setTimestamp();

    await interaction.reply({ embeds: [infoEmbed] });
}

async function showServerInfo(interaction) {
    const guild = interaction.guild;
    const serverEmbed = new EmbedBuilder()
        .setColor(0xff9900)
        .setTitle(`📊 Server Info: ${guild.name}`)
        .setThumbnail(guild.iconURL({ dynamic: true }))
        .addFields(
            { name: 'Members', value: `${guild.memberCount}`, inline: true },
            { name: 'Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true },
            { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true }
        )
        .setFooter({ text: `ID: ${guild.id}` })
        .setTimestamp();

    await interaction.reply({ embeds: [serverEmbed] });
}

async function createTicket(interaction) {
    // Implementation from original bot
    const title = interaction.options.getString('title') || 'Support Request';
    const description = interaction.options.getString('description') || 'No description provided';
    const category = interaction.options.getString('category') || 'windows';
    
    await interaction.deferReply({ ephemeral: true });
    
    try {
        const result = await client.ticketManager.createTicket({
            guildId: interaction.guild.id,
            userId: interaction.user.id,
            username: interaction.user.username,
            category,
            title,
            description
        });
        
        await interaction.editReply({
            content: `✅ Ticket created successfully!\n**Ticket ID:** ${result.ticketId}\n**Channel:** <#${result.channelId}>`,
            ephemeral: true
        });
    } catch (error) {
        await interaction.editReply({
            content: `❌ Failed to create ticket: ${error.message}`,
            ephemeral: true
        });
    }
}

async function closeTicket(interaction) {
    // Implementation from original bot
    const ticketId = interaction.options.getString('id');
    
    // Check if user is staff (admin or has staff role)
    const isStaff = await isStaffMember(interaction.member, interaction.guild.id);
    
    if (isStaff) {
        // Admin: Show modal to collect closing notes (notes to customer only)
        const modal = {
            title: 'Close Ticket',
            custom_id: 'close_ticket_modal',
            components: [
                {
                    type: 1, // Action row
                    components: [
                        {
                            type: 4, // Text input
                            custom_id: 'notes_to_customer',
                            label: 'Notes to Customer (Optional)',
                            style: 2, // Paragraph style
                            required: false,
                            placeholder: 'What should the customer know about the resolution?',
                            max_length: 1000
                        }
                    ]
                }
            ]
        };
        
        // Show the modal
        await interaction.showModal(modal);
        
        // Handle modal submission
        const filter = (i) => i.customId === 'close_ticket_modal' && i.user.id === interaction.user.id;
        
        try {
            const modalInteraction = await interaction.awaitModalSubmit({ filter, time: 300000 }); // 5 minutes timeout
            
            // Get the notes from the modal
            const notesToCustomer = modalInteraction.fields.getTextInputValue('notes_to_customer');
            
            await modalInteraction.deferReply({ ephemeral: true });
            
            try {
                // Get the actual ticket ID if 'current' was used
                let actualTicketId = ticketId;
                if (!actualTicketId || actualTicketId === 'current') {
                    const Ticket = require('../models/Ticket');
                    const ticket = await Ticket.findByChannelId(interaction.channel.id);
                    if (ticket) {
                        actualTicketId = ticket.ticketId;
                    } else {
                        throw new Error('Could not find ticket for current channel');
                    }
                }
                
                // Close the ticket with notes to customer only
                const result = await client.ticketManager.closeTicketWithNotes(
                    actualTicketId, 
                    interaction.user.id,
                    notesToCustomer || null,
                    null // No tech notes when closing
                );
                
                await modalInteraction.editReply({
                    content: `✅ Ticket **${result.ticketId}** has been closed.\nTranscript saved to database.`,
                    ephemeral: true
                });
            } catch (error) {
                await modalInteraction.editReply({
                    content: `❌ Failed to close ticket: ${error.message}`,
                    ephemeral: true
                });
            }
        } catch (error) {
            // Modal timeout or other error
            console.error('Error with ticket closing modal:', error);
            // Don't need to reply here since the modal timed out
        }
    } else {
        // Non-admin: Close ticket immediately without notes
        await interaction.deferReply({ ephemeral: true });
        
        try {
            // Get the actual ticket ID if 'current' was used
            let actualTicketId = ticketId;
            if (!actualTicketId || actualTicketId === 'current') {
                const Ticket = require('../models/Ticket');
                const ticket = await Ticket.findByChannelId(interaction.channel.id);
                if (ticket) {
                    actualTicketId = ticket.ticketId;
                } else {
                    throw new Error('Could not find ticket for current channel');
                }
            }
            
            // Close the ticket without notes
            const result = await client.ticketManager.closeTicket(
                actualTicketId, 
                interaction.user.id
            );
            
            await interaction.editReply({
                content: `✅ Ticket **${result.ticketId}** has been closed.\nTranscript saved to database.`,
                ephemeral: true
            });
        } catch (error) {
            await interaction.editReply({
                content: `❌ Failed to close ticket: ${error.message}`,
                ephemeral: true
            });
        }
    }
}

async function listTickets(interaction) {
    // Implementation from original bot
    await interaction.deferReply({ ephemeral: true });
    
    try {
        const tickets = await client.ticketManager.getOpenTickets(interaction.guild.id);
        
        if (tickets.length === 0) {
            await interaction.editReply({
                content: '📭 No open tickets found.',
                ephemeral: true
            });
            return;
        }
        
        const embed = new EmbedBuilder()
            .setColor(0x0099ff)
            .setTitle(`📋 Open Tickets (${tickets.length})`)
            .setDescription('Here are all open tickets in this server:');
        
        tickets.forEach(ticket => {
            const statusEmoji = ticket.status === 'open' ? '🟢' : '🟡';
            const assigned = ticket.assignedTo ? `<@${ticket.assignedTo}>` : 'Unassigned';
            
            embed.addFields({
                name: `${statusEmoji} ${ticket.title}`,
                value: `**ID:** ${ticket.ticketId}\n**Creator:** <@${ticket.creatorId}>\n**Assigned:** ${assigned}\n**Created:** <t:${Math.floor(ticket.createdAt.getTime() / 1000)}:R>\n**Channel:** <#${ticket.channelId}>`,
                inline: false
            });
        });
        
        await interaction.editReply({ embeds: [embed], ephemeral: true });
    } catch (error) {
        await interaction.editReply({
            content: `❌ Failed to list tickets: ${error.message}`,
            ephemeral: true
        });
    }
}

async function assignTicket(interaction) {
    // Implementation from original bot
    const ticketId = interaction.options.getString('id');
    
    if (!ticketId) {
        await interaction.reply({
            content: '❌ Please provide a ticket ID. Use `/tickets` to see all open tickets.',
            ephemeral: true
        });
        return;
    }
    
    await interaction.deferReply({ ephemeral: true });
    
    try {
        const ticket = await client.ticketManager.assignTicket(
            ticketId,
            interaction.user.id,
            interaction.user.username
        );
        
        await interaction.editReply({
            content: `✅ Ticket **${ticket.ticketId}** has been assigned to you.`,
            ephemeral: true
        });
    } catch (error) {
        await interaction.editReply({
            content: `❌ Failed to assign ticket: ${error.message}`,
            ephemeral: true
        });
    }
}

async function generateTicketInvoice(interaction) {
    if (!(await isStaffMember(interaction.member, interaction.guild.id))) {
        await interaction.reply({
            content: '❌ Only staff members can generate invoices.',
            ephemeral: true
        });
        return;
    }

    const amount = interaction.options.getNumber('amount') || 1;

    await interaction.deferReply({ ephemeral: true });

    try {
        const Ticket = require('../models/Ticket');
        const ticket = await Ticket.findByChannelId(interaction.channel.id);
        
        if (!ticket) {
            return await interaction.editReply({
                content: '❌ This channel is not associated with an active ticket.',
            });
        }

        const categories = await TicketCategory.findActiveCategories();
        const categoryMatch = categories.find(cat => 
            cat.name.toLowerCase() === ticket.category.toLowerCase()
        );

        if (!categoryMatch) {
            return await interaction.editReply({
                content: `❌ Could not find the category configuration for \`${ticket.category}\`.`,
            });
        }

        // Use our ticketManager to create the invoice specifically
        const generatedInvoice = await client.ticketManager.autoGenerateInvoice(
            ticket.ticketId,
            ticket.category,
            ticket.title,
            ticket.discordUserId,
            ticket.discordUsername,
            interaction.channel,
            amount,
            true // Allow overriding autoGenerateInvoice toggle
        );

        if (generatedInvoice) {
            await interaction.editReply({
                content: `✅ Successfully generated an invoice for **${ticket.category}**.`
            });
        } else {
            await interaction.editReply({
                content: `❌ Failed to generate invoice. The category might be Free, or the amount evaluated to 0.`
            });
        }

    } catch (error) {
        console.error('Error generating invoice:', error);
        await interaction.editReply({
            content: `❌ Failed to generate invoice: ${error.message}`
        });
    }
}

async function changeCategory(interaction) {
    // Check if user is staff (admin or has staff role)
    if (!(await isStaffMember(interaction.member, interaction.guild.id))) {
        await interaction.reply({
            content: '❌ Only staff members can change ticket categories.',
            ephemeral: true
        });
        return;
    }

    const newCategoryName = interaction.options.getString('name');
    const quantity = interaction.options.getInteger('quantity') || 1;

    await interaction.deferReply({ ephemeral: true });

    try {
        // Look up ticket from current channel
        const Ticket = require('../models/Ticket');
        const ticket = await Ticket.findByChannelId(interaction.channel.id);
        
        if (!ticket) {
            return await interaction.editReply({
                content: '❌ This channel is not associated with an active ticket.',
            });
        }

        // Verify the requested category actually exists
        const categories = await TicketCategory.findActiveCategories();
        const categoryMatch = categories.find(cat => 
            cat.name.toLowerCase() === newCategoryName.toLowerCase()
        );

        if (!categoryMatch) {
            return await interaction.editReply({
                content: `❌ Could not find a category matching \`${newCategoryName}\`. Please use the autocomplete suggestions.`,
            });
        }
        
        if (categoryMatch.pricingType === 'per_item' && (isNaN(quantity) || quantity <= 0)) {
            return await interaction.editReply({
                content: `❌ This category requires a valid quantity. Please retry the command providing a quantity.`,
            });
        }

        // Call our internal ticketManager logic to rebuild everything
        const result = await client.ticketManager.updateTicketCategory(
            ticket.ticketId, 
            categoryMatch.name, 
            quantity
        );

        await interaction.editReply({
            content: `✅ Successfully changed ticket category to **${categoryMatch.name}** and handled invoice generation.`
        });

    } catch (error) {
        console.error('Error changing category:', error);
        await interaction.editReply({
            content: `❌ Failed to change category: ${error.message}`
        });
    }
}

/**
 * Create a panel message embed and components
 */
async function createPanelMessage(title, description, categories) {
    // Create a cleaner, more organized embed with better spacing
    const embed = new EmbedBuilder()
        .setColor(0x0099ff)
        .setTitle(`🎫 ${title}`)
        .setDescription(`**${description}**\n\n━━━━━━━━━━━━━━━━━━`)
        .setFooter({ text: 'Ascendance PC Support • Click a button below to create a ticket' })
        .setTimestamp();
    
    // Group categories for better organization
    const oneTimeCategories = categories.filter(cat => cat.pricingType === 'one_time' && cat.oneTimeFee > 0);
    const hourlyCategories = categories.filter(cat => cat.pricingType === 'hourly' && cat.hourlyRate > 0);
    const freeCategories = categories.filter(cat => cat.pricingType === 'free');
    
    // Helper function to create concise category text with separators
    const createConciseCategoryText = (categoryList, showPricing = true) => {
        let text = '';
        categoryList.forEach((category, index) => {
            // Truncate description to first sentence or 80 chars
            let shortDesc = category.description;
            const firstSentence = category.description.split('.')[0];
            if (firstSentence && firstSentence.length < 80) {
                shortDesc = firstSentence + '.';
            } else if (category.description.length > 80) {
                shortDesc = category.description.substring(0, 77) + '...';
            }
            
            text += `**${category.emoji} ${category.name}**\n`;
            text += `*${shortDesc}*\n`;
            
            if (showPricing) {
                if (category.pricingType === 'one_time') {
                    text += `💰 **One-time:** $${category.oneTimeFee.toFixed(2)}\n`;
                } else if (category.pricingType === 'hourly') {
                    const estimatedTotal = category.hourlyRate * category.estimatedHours;
                    text += `⏱️ **Hourly:** $${category.hourlyRate.toFixed(2)}/hr\n`;
                    text += `📊 **Est:** ${category.estimatedHours}hrs ($${estimatedTotal.toFixed(2)})\n`;
                } else {
                    text += `🎉 **Free consultation**\n`;
                }
            } else {
                text += `🎉 **Free consultation**\n`;
            }
            
            if (index < categoryList.length - 1) {
                text += `\n━━━━━━━━━━━━━━━━━━\n\n`;
            }
        });
        return text;
    };
    
    // Add one-time fee categories section (concise)
    if (oneTimeCategories.length > 0) {
        const oneTimeText = createConciseCategoryText(oneTimeCategories, true);
        embed.addFields({
            name: '💳 **One-Time Services**',
            value: oneTimeText,
            inline: false
        });
    }
    
    // Add separator between sections if both exist
    if (oneTimeCategories.length > 0 && hourlyCategories.length > 0) {
        embed.addFields({
            name: '\u200B',
            value: '━━━━━━━━━━━━━━━━━━',
            inline: false
        });
    }
    
    // Add hourly rate categories section (concise)
    if (hourlyCategories.length > 0) {
        const hourlyText = createConciseCategoryText(hourlyCategories, true);
        embed.addFields({
            name: '⏱️ **Hourly Services**',
            value: hourlyText,
            inline: false
        });
    }
    
    // Add free categories section (concise)
    if (freeCategories.length > 0) {
        const freeText = createConciseCategoryText(freeCategories, false);
        embed.addFields({
            name: '🎉 **Free Services**',
            value: freeText,
            inline: false
        });
    }
    
    // Removed "How to Create a Ticket" section as requested
    
    // Create action rows with buttons (max 5 buttons per row)
    const buttonStyleMap = {
        'primary': ButtonStyle.Primary,
        'secondary': ButtonStyle.Secondary,
        'success': ButtonStyle.Success,
        'danger': ButtonStyle.Danger
    };
    
    const rows = [];
    let currentRow = new ActionRowBuilder();
    let buttonCount = 0;
    
    // Sort categories by order field if available
    const sortedCategories = [...categories].sort((a, b) => (a.order || 0) - (b.order || 0));
    
    for (const category of sortedCategories) {
        const buttonConfig = category.toButtonConfig();
        const button = new ButtonBuilder()
            .setCustomId(buttonConfig.customId)
            .setLabel(buttonConfig.label)
            .setEmoji(buttonConfig.emoji)
            .setStyle(buttonStyleMap[buttonConfig.style] || ButtonStyle.Primary);
        
        currentRow.addComponents(button);
        buttonCount++;
        
        // Discord allows max 5 buttons per row
        if (buttonCount >= 5) {
            rows.push(currentRow);
            currentRow = new ActionRowBuilder();
            buttonCount = 0;
        }
    }
    
    // Add the last row if it has buttons
    if (buttonCount > 0) {
        rows.push(currentRow);
    }
    
    return { embed, rows };
}

/**
 * Update all ticket panels with current categories
 */
async function updateAllTicketPanels(guildId) {
    try {
        // Fetch active categories
        const categories = await TicketCategory.findActiveCategories();
        
        if (categories.length === 0) {
            console.log('No active categories found, skipping panel updates');
            return { updated: 0, failed: 0 };
        }
        
        // Fetch all active panels
        let panels;
        if (guildId === '*') {
            // Update panels in all guilds
            panels = await TicketPanel.find({ isActive: true }).populate('categoryIds');
        } else {
            // Update panels in specific guild
            panels = await TicketPanel.findActivePanels(guildId);
        }
        
        if (panels.length === 0) {
            console.log('No active panels found to update');
            return { updated: 0, failed: 0 };
        }
        
        let updatedCount = 0;
        let failedCount = 0;
        
        // Update each panel
        for (const panel of panels) {
            try {
                // Get the channel and message
                const channel = await client.channels.fetch(panel.channelId);
                if (!channel) {
                    console.log(`Channel ${panel.channelId} not found, deactivating panel`);
                    await panel.deactivate();
                    continue;
                }
                
                const message = await channel.messages.fetch(panel.messageId);
                if (!message) {
                    console.log(`Message ${panel.messageId} not found, deactivating panel`);
                    await panel.deactivate();
                    continue;
                }
                
                // Create updated message
                const { embed, rows } = await createPanelMessage(panel.title, panel.description, categories);
                
                // Update the message
                await message.edit({
                    embeds: [embed],
                    components: rows
                });
                
                // Update panel categories in database
                await panel.updateCategories(categories.map(cat => cat._id));
                
                updatedCount++;
                console.log(`Updated panel ${panel.messageId} in channel ${panel.channelId}`);
                
            } catch (error) {
                console.error(`Failed to update panel ${panel.messageId}:`, error.message);
                failedCount++;
                
                // If message not found or other critical error, deactivate panel
                if (error.code === 10008) { // Unknown Message
                    await panel.deactivate();
                }
            }
        }
        
        console.log(`Panel update complete: ${updatedCount} updated, ${failedCount} failed`);
        return { updated: updatedCount, failed: failedCount };
        
    } catch (error) {
        console.error('Error updating ticket panels:', error);
        throw error;
    }
}

async function setupTicketPanel(interaction) {
    const title = interaction.options.getString('title') || 'Create a Ticket';
    const description = interaction.options.getString('description') || 'Click a button below to create a ticket for the selected category. Our support team will assist you shortly.';
    
    await interaction.deferReply({ ephemeral: true });
    
    try {
        // Fetch active categories from database
        const categories = await TicketCategory.findActiveCategories();
        
        if (categories.length === 0) {
            await interaction.editReply({
                content: '❌ No ticket categories found. Please create categories first.',
                ephemeral: true
            });
            return;
        }
        
        // Create the panel message
        const { embed, rows } = await createPanelMessage(title, description, categories);
        
        // Send the panel message
        const panelMessage = await interaction.channel.send({
            embeds: [embed],
            components: rows
        });
        
        // Store panel in database
        const panel = new TicketPanel({
            guildId: interaction.guild.id,
            channelId: interaction.channel.id,
            messageId: panelMessage.id,
            title,
            description,
            categoryIds: categories.map(cat => cat._id)
        });
        
        await panel.save();
        
        await interaction.editReply({
            content: `✅ Ticket panel has been set up with ${categories.length} categories!\n**Message ID:** ${panelMessage.id}`,
            ephemeral: true
        });
        
    } catch (error) {
        console.error('Error setting up ticket panel:', error);
        await interaction.editReply({
            content: `❌ Failed to set up ticket panel: ${error.message}`,
            ephemeral: true
        });
    }
}

// Web platform integration commands
async function linkAccount(interaction) {
    await interaction.deferReply({ ephemeral: true });
    
    const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('🔗 Link Your Discord Account')
        .setDescription('To link your Discord account to the Ascendance web platform:')
        .addFields(
            { name: 'Step 1', value: 'Visit our web platform: http://localhost:3000', inline: false },
            { name: 'Step 2', value: 'Create an account or login', inline: false },
            { name: 'Step 3', value: 'Go to Account Settings → Discord Integration', inline: false },
            { name: 'Step 4', value: 'Click "Link Discord Account" and enter this code:', inline: false },
            { name: 'Your Discord ID', value: `\`${interaction.user.id}\``, inline: false }
        )
        .setFooter({ text: 'This will sync your tickets and invoices between Discord and web' })
        .setTimestamp();
    
    await interaction.editReply({ embeds: [embed] });
}

async function showMyInvoices(interaction) {
    await interaction.deferReply({ ephemeral: true });
    
    // In a real implementation, this would fetch from the API
    const embed = new EmbedBuilder()
        .setColor(0x00ff00)
        .setTitle('🧾 Your Invoices')
        .setDescription('View and manage your invoices on our web platform:')
        .addFields(
            { name: 'Web Platform', value: 'http://localhost:3000/invoices', inline: false },
            { name: 'Features', value: '• View all invoices\n• Pay with PayPal\n• Download receipts\n• View payment history', inline: false }
        )
        .setFooter({ text: 'Login with your Discord-linked account' })
        .setTimestamp();
    
    await interaction.editReply({ embeds: [embed] });
}

async function payInvoice(interaction) {
    const invoiceId = interaction.options.getString('invoice_id');
    
    await interaction.deferReply({ ephemeral: true });
    
    const embed = new EmbedBuilder()
        .setColor(0x0099ff)
        .setTitle('💳 Pay Invoice')
        .setDescription(`To pay invoice **${invoiceId}**:`)
        .addFields(
            { name: 'Web Platform', value: `http://localhost:3000/invoices/${invoiceId}`, inline: false },
            { name: 'Payment Methods', value: '• PayPal\n• Bank Transfer', inline: false },
            { name: 'Note', value: 'You need to be logged in with your Discord-linked account to pay invoices.', inline: false }
        )
        .setFooter({ text: 'Secure payment processing via PayPal' })
        .setTimestamp();
    
    await interaction.editReply({ embeds: [embed] });
}

/**
 * Update ticket panels with current categories
 */
async function updatePanels(interaction) {
    await interaction.deferReply({ ephemeral: true });
    
    try {
        // Check if user is staff (admin or has staff role)
        if (!(await isStaffMember(interaction.member, interaction.guild.id))) {
            await interaction.editReply({
                content: '❌ You need administrator or staff permissions to use this command.',
                ephemeral: true
            });
            return;
        }
        
        const guildId = interaction.options.getString('guild_id') || interaction.guild.id;
        
        // Determine if we're updating all guilds or specific guild
        const targetGuildId = guildId === '*' ? '*' : guildId;
        
        await interaction.editReply({
            content: `🔄 Updating ticket panels for ${targetGuildId === '*' ? 'all guilds' : `guild ${targetGuildId}`}...`,
            ephemeral: true
        });
        
        // Call the update function
        const result = await updateAllTicketPanels(targetGuildId);
        
        // Create response embed
        const embed = new EmbedBuilder()
            .setColor(result.failed === 0 ? 0x00ff00 : 0xff9900)
            .setTitle('📋 Panel Update Complete')
            .setDescription(`Ticket panels have been updated with current categories.`)
            .addFields(
                { name: 'Guild', value: targetGuildId === '*' ? 'All guilds' : `<@${targetGuildId}>`, inline: true },
                { name: 'Panels Updated', value: `${result.updated}`, inline: true },
                { name: 'Panels Failed', value: `${result.failed}`, inline: true }
            )
            .setFooter({ text: 'Use /ticketpanel to create new panels' })
            .setTimestamp();
        
        await interaction.editReply({
            content: null,
            embeds: [embed],
            ephemeral: true
        });
        
    } catch (error) {
        console.error('Error updating panels:', error);
        await interaction.editReply({
            content: `❌ Failed to update panels: ${error.message}`,
            ephemeral: true
        });
    }
}

// Button handlers (simplified implementations)
async function handlePanelButton(interaction) {
    try {
        // Extract category slug from button customId
        const categorySlug = interaction.customId.replace('create_ticket_', '');
        
        // Find the category in database
        const categories = await TicketCategory.findActiveCategories();
        const category = categories.find(cat => 
            cat.name.toLowerCase().replace(/[^a-z0-9]/g, '_') === categorySlug
        );
        
        if (!category) {
            await interaction.reply({
                content: '❌ Category not found. Please try again or contact support.',
                ephemeral: true
            });
            return;
        }
        
        // If category is per_item pricing, show a modal to get quantity
        if (category.pricingType === 'per_item') {
            const modal = new ModalBuilder()
                .setCustomId(`qty_modal_${categorySlug}`)
                .setTitle(`Specify Quantity for ${category.name}`);

            const qtyInput = new TextInputBuilder()
                .setCustomId('quantity')
                .setLabel('How many do you need?')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setValue('1')
                .setMinLength(1)
                .setMaxLength(4);

            const actionRow = new ActionRowBuilder().addComponents(qtyInput);
            modal.addComponents(actionRow);

            await interaction.showModal(modal);
            return;
        }

        // For non per_item categories, defer reply and create ticket normally
        await interaction.deferReply({ ephemeral: true });

        // Create ticket with the selected category
        const result = await client.ticketManager.createTicket({
            guildId: interaction.guild.id,
            userId: interaction.user.id,
            username: interaction.user.username,
            category: category.name,
            title: `${category.name} Ticket`,
            description: `Ticket created via panel for ${category.name}. Please describe your issue in the ticket channel.`
        });
        
        await interaction.editReply({
            content: `✅ **${category.name}** ticket created successfully!\n**Ticket ID:** ${result.ticketId}\n**Channel:** <#${result.channelId}>`,
            ephemeral: true
        });
    } catch (error) {
        console.error('Error handling panel button:', error);
        if (interaction.deferred) {
            await interaction.editReply({ content: `❌ Failed to create ticket: ${error.message}`, ephemeral: true });
        } else {
            await interaction.reply({ content: `❌ Failed to create ticket: ${error.message}`, ephemeral: true });
        }
    }
}

async function handleCloseButton(interaction) {
    // Check if user is staff (admin or has staff role)
    const isStaff = await isStaffMember(interaction.member, interaction.guild.id);
    
    if (isStaff) {
        // Admin: Show modal to collect closing notes (notes to customer only)
        const modal = {
            title: 'Close Ticket',
            custom_id: 'close_ticket_button_modal',
            components: [
                {
                    type: 1, // Action row
                    components: [
                        {
                            type: 4, // Text input
                            custom_id: 'notes_to_customer',
                            label: 'Notes to Customer (Optional)',
                            style: 2, // Paragraph style
                            required: false,
                            placeholder: 'What should the customer know about the resolution?',
                            max_length: 1000
                        }
                    ]
                }
            ]
        };
        
        // Show the modal
        await interaction.showModal(modal);
        
        // Handle modal submission
        const filter = (i) => i.customId === 'close_ticket_button_modal' && i.user.id === interaction.user.id;
        
        try {
            const modalInteraction = await interaction.awaitModalSubmit({ filter, time: 300000 }); // 5 minutes timeout
            
            // Get the notes from the modal
            const notesToCustomer = modalInteraction.fields.getTextInputValue('notes_to_customer');
            
            await modalInteraction.deferReply();
            
            try {
                const Ticket = require('../models/Ticket');
                const ticket = await Ticket.findByChannelId(interaction.channel.id);
                
                if (!ticket) {
                    await modalInteraction.editReply({
                        content: '❌ This channel is not associated with a ticket.',
                    });
                    return;
                }
                
                // Close the ticket with notes to customer only (no tech notes)
                const result = await client.ticketManager.closeTicketWithNotes(
                    ticket.ticketId, 
                    interaction.user.id,
                    notesToCustomer || null,
                    null // No tech notes when closing
                );
                
                await modalInteraction.editReply({
                    content: `✅ Ticket **${result.ticketId}** has been closed by <@${interaction.user.id}>.`,
                });
            } catch (error) {
                await modalInteraction.editReply({
                    content: `❌ Failed to close ticket: ${error.message}`,
                });
            }
        } catch (error) {
            // Modal timeout or other error
            console.error('Error with ticket closing modal (button):', error);
            // Don't need to reply here since the modal timed out
        }
    } else {
        // Non-admin: Close ticket immediately without notes
        await interaction.deferReply();
        
        try {
            const Ticket = require('../models/Ticket');
            const ticket = await Ticket.findByChannelId(interaction.channel.id);
            
            if (!ticket) {
                await interaction.editReply({
                    content: '❌ This channel is not associated with a ticket.',
                });
                return;
            }
            
            // Close the ticket without notes
            const result = await client.ticketManager.closeTicket(
                ticket.ticketId, 
                interaction.user.id
            );
            
            await interaction.editReply({
                content: `✅ Ticket **${result.ticketId}** has been closed by <@${interaction.user.id}>.`,
            });
        } catch (error) {
            await interaction.editReply({
                content: `❌ Failed to close ticket: ${error.message}`,
            });
        }
    }
}

async function handleClaimButton(interaction) {
    // Implementation from original bot
    await interaction.deferReply({ ephemeral: true });
    
    try {
        const Ticket = require('../models/Ticket');
        const ticket = await Ticket.findByChannelId(interaction.channel.id);
        
        if (!ticket) {
            await interaction.editReply({
                content: '❌ This channel is not associated with a ticket.',
                ephemeral: true
            });
            return;
        }
        
        const updatedTicket = await client.ticketManager.assignTicket(
            ticket.ticketId,
            interaction.user.id,
            interaction.user.username
        );
        
        await interaction.editReply({
            content: `✅ You have claimed ticket **${updatedTicket.ticketId}**.`,
            ephemeral: true
        });
    } catch (error) {
        await interaction.editReply({
            content: `❌ Failed to claim ticket: ${error.message}`,
            ephemeral: true
        });
    }
}

async function handleTranscriptButton(interaction) {
    // Implementation from original bot
    await interaction.deferReply({ ephemeral: true });
    
    try {
        const Ticket = require('../models/Ticket');
        const ticket = await Ticket.findByChannelId(interaction.channel.id);
        
        if (!ticket) {
            await interaction.editReply({
                content: '❌ This channel is not associated with a ticket.',
            });
            return;
        }
        
        const transcript = await client.ticketManager.generateTranscript(interaction.channel);
        await ticket.updateTranscript(transcript);
        
        const buffer = Buffer.from(transcript, 'utf-8');
        
        await interaction.editReply({
            content: '✅ Transcript generated and saved to database.',
            files: [{
                attachment: buffer,
                name: `transcript-${ticket.ticketId}.txt`
            }],
            ephemeral: true
        });
    } catch (error) {
        await interaction.editReply({
            content: `❌ Failed to generate transcript: ${error.message}`,
            ephemeral: true
        });
    }
}

async function handleLinkAccountButton(interaction) {
    await interaction.deferReply({ ephemeral: true });
    
    const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('🔗 Account Linking')
        .setDescription('Visit our web platform to link your account:')
        .addFields(
            { name: 'Web Platform', value: 'http://localhost:3000/account/discord', inline: false },
            { name: 'Your Discord ID', value: `\`${interaction.user.id}\``, inline: false }
        )
        .setFooter({ text: 'Linking enables cross-platform features' })
        .setTimestamp();
    
    await interaction.editReply({ embeds: [embed] });
}

async function handleCompleteServiceButton(interaction) {
    // Check if user is staff
    if (!(await isStaffMember(interaction.member, interaction.guild.id))) {
        await interaction.reply({
            content: '❌ Only staff members can mark services as complete.',
            ephemeral: true
        });
        return;
    }
    
    // Show modal to collect tech notes
    const modal = {
        title: 'Complete Service',
        custom_id: 'complete_service_modal',
        components: [
            {
                type: 1, // Action row
                components: [
                    {
                        type: 4, // Text input
                        custom_id: 'tech_notes',
                        label: 'Tech Notes (Internal)',
                        style: 2, // Paragraph style
                        required: false,
                        placeholder: 'Internal notes about the service completion',
                        max_length: 1000
                    }
                ]
            }
        ]
    };
    
    await interaction.showModal(modal);
    
    // Handle modal submission
    const filter = (i) => i.customId === 'complete_service_modal' && i.user.id === interaction.user.id;
    
    try {
        const modalInteraction = await interaction.awaitModalSubmit({ filter, time: 300000 }); // 5 minutes timeout
        
        const techNotes = modalInteraction.fields.getTextInputValue('tech_notes');
        
        await modalInteraction.deferReply();
        
        try {
            const Ticket = require('../models/Ticket');
            const ticket = await Ticket.findByChannelId(interaction.channel.id);
            
            if (!ticket) {
                await modalInteraction.editReply({
                    content: '❌ This channel is not associated with a ticket.'
                });
                return;
            }
            
            // Update ticket status to resolved and save tech notes
            ticket.status = 'resolved';
            if (techNotes) {
                ticket.notesForTicket = techNotes;
            }
            ticket.lastActivity = new Date();
            await ticket.save();
            
            // Send confirmation message (without tech notes - those are internal only)
            const embed = new EmbedBuilder()
                .setColor(0x00ff00)
                .setTitle('✅ Service Completed')
                .setDescription(`The service for this ticket has been marked as complete by <@${interaction.user.id}>`)
                .addFields(
                    { name: 'Ticket ID', value: ticket.ticketId, inline: true },
                    { name: 'Status', value: '✅ Resolved', inline: true }
                )
                .setFooter({ text: 'The ticket is now marked as resolved but remains open for any follow-up' })
                .setTimestamp();
            
            await modalInteraction.editReply({ embeds: [embed] });
            
        } catch (error) {
            console.error('Error marking service as complete:', error);
            await modalInteraction.editReply({
                content: `❌ Failed to mark service as complete: ${error.message}`
            });
        }
    } catch (error) {
        console.error('Error with complete service modal:', error);
        // Modal timeout - no need to reply
    }
}

async function handleAddNotesButton(interaction) {
    // Check if user is staff
    if (!(await isStaffMember(interaction.member, interaction.guild.id))) {
        await interaction.reply({
            content: '❌ Only staff members can add notes to tickets.',
            ephemeral: true
        });
        return;
    }
    
    // Show modal to collect notes
    const modal = {
        title: 'Add Notes to Ticket',
        custom_id: 'add_notes_modal',
        components: [
            {
                type: 1, // Action row
                components: [
                    {
                        type: 4, // Text input
                        custom_id: 'notes_to_customer',
                        label: 'Notes to Customer (Optional)',
                        style: 2, // Paragraph style
                        required: false,
                        placeholder: 'Notes that the customer will see',
                        max_length: 1000
                    }
                ]
            },
            {
                type: 1, // Action row
                components: [
                    {
                        type: 4, // Text input
                        custom_id: 'notes_for_ticket',
                        label: 'Tech Notes (Internal) (Optional)',
                        style: 2, // Paragraph style
                        required: false,
                        placeholder: 'Internal notes for staff only',
                        max_length: 1000
                    }
                ]
            }
        ]
    };
    
    await interaction.showModal(modal);
    
    // Handle modal submission
    const filter = (i) => i.customId === 'add_notes_modal' && i.user.id === interaction.user.id;
    
    try {
        const modalInteraction = await interaction.awaitModalSubmit({ filter, time: 300000 }); // 5 minutes timeout
        
        const notesToCustomer = modalInteraction.fields.getTextInputValue('notes_to_customer');
        const notesForTicket = modalInteraction.fields.getTextInputValue('notes_for_ticket');
        
        await modalInteraction.deferReply();
        
        try {
            const Ticket = require('../models/Ticket');
            const ticket = await Ticket.findByChannelId(interaction.channel.id);
            
            if (!ticket) {
                await modalInteraction.editReply({
                    content: '❌ This channel is not associated with a ticket.'
                });
                return;
            }
            
            // Update notes
            if (notesToCustomer) {
                ticket.notesToCustomer = notesToCustomer;
            }
            if (notesForTicket) {
                ticket.notesForTicket = notesForTicket;
            }
            ticket.lastActivity = new Date();
            await ticket.save();
            
            // Send confirmation
            const embed = new EmbedBuilder()
                .setColor(0x0099ff)
                .setTitle('📝 Notes Added')
                .setDescription(`Notes have been added to this ticket by <@${interaction.user.id}>`)
                .setTimestamp();
            
            if (notesToCustomer) {
                embed.addFields({
                    name: '📋 Notes to Customer',
                    value: notesToCustomer,
                    inline: false
                });
            }
            
            if (notesForTicket) {
                embed.addFields({
                    name: '🔒 Tech Notes (Staff Only)',
                    value: notesForTicket,
                    inline: false
                });
            }
            
            await modalInteraction.editReply({ embeds: [embed] });
            
        } catch (error) {
            await modalInteraction.editReply({
                content: `❌ Failed to add notes: ${error.message}`
            });
        }
    } catch (error) {
        console.error('Error with add notes modal:', error);
        // Modal timeout - no need to reply
    }
}

// Handle errors
client.on(Events.Error, error => {
    console.error('Discord.js error:', error);
});

// Handle process termination
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down Discord bot...');
    client.destroy();
});

/**
 * Send a message to a Discord channel
 * @param {string} channelId - The Discord channel ID
 * @param {string} message - The message to send
 * @returns {Promise<Message>} The sent message
 */
async function sendMessageToChannel(channelId, message) {
    try {
        const channel = await client.channels.fetch(channelId);
        if (!channel) {
            throw new Error(`Channel ${channelId} not found`);
        }
        
        // Check if we can send messages to this channel
        if (!channel.isTextBased()) {
            throw new Error(`Channel ${channelId} is not a text channel`);
        }
        
        const sentMessage = await channel.send(message);
        console.log(`Message sent to channel ${channelId}: ${message.substring(0, 100)}...`);
        return sentMessage;
    } catch (error) {
        console.error(`Error sending message to channel ${channelId}:`, error);
        throw error;
    }
}

module.exports = {
    startDiscordBot,
    client,
    updateAllTicketPanels,
    sendMessageToChannel
};
