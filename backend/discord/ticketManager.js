// Ticket management utility for Discord bot
const { ChannelType, PermissionsBitField, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const TicketCategory = require('../models/TicketCategory');
const Invoice = require('../models/Invoice');
const GuildSettings = require('../models/GuildSettings');
const { v4: uuidv4 } = require('uuid');

class TicketManager {
    constructor(client) {
        this.client = client;
    }

    /**
     * Generate a unique ticket ID
     * @returns {string}
     */
    generateTicketId() {
        return `TICKET-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    }

    /**
     * Create a new ticket channel
     * @param {Object} options
     * @param {string} options.guildId - Discord guild ID
     * @param {string} options.userId - User ID who created the ticket
     * @param {string} options.username - Username of the creator
     * @param {string} options.category - Ticket category
     * @param {string} options.title - Ticket title
     * @param {string} options.description - Ticket description
     * @returns {Promise<Object>} Created ticket data
     */
    async createTicket(options) {
        const {
            guildId,
            userId,
            username,
            category = 'windows',
            title = 'New Ticket',
            description = 'No description provided',
            quantity = 1
        } = options;

        const guild = this.client.guilds.cache.get(guildId);
        if (!guild) {
            throw new Error('Guild not found');
        }

        const member = await guild.members.fetch(userId).catch(() => null);
        if (!member) {
            throw new Error('Member not found in guild');
        }

        // Generate ticket ID
        const ticketId = this.generateTicketId();

        // Create ticket channel
        const channelName = `ticket-${username.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${ticketId.substring(0, 8)}`;
        
        // Find or create ticket category
        let ticketCategory = guild.channels.cache.find(
            channel => channel.type === ChannelType.GuildCategory && channel.name.toLowerCase().includes('ticket')
        );

        if (!ticketCategory) {
            ticketCategory = await guild.channels.create({
                name: 'Tickets',
                type: ChannelType.GuildCategory,
                permissionOverwrites: [
                    {
                        id: guild.id,
                        deny: [PermissionsBitField.Flags.ViewChannel]
                    }
                ]
            });
        }

        // Create channel with permissions
        const channel = await guild.channels.create({
            name: channelName,
            type: ChannelType.GuildText,
            parent: ticketCategory.id,
            topic: `Ticket: ${title} | Created by: ${username} | ID: ${ticketId}`,
            permissionOverwrites: [
                {
                    id: guild.id,
                    deny: [PermissionsBitField.Flags.ViewChannel]
                },
                {
                    id: userId,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory,
                        PermissionsBitField.Flags.AttachFiles
                    ]
                },
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionsBitField.Flags.ViewChannel]
                }
            ]
        });

        // Add staff roles permissions if any
        const settings = await GuildSettings.findOne({ guildId });
        if (settings && settings.staffRoles && settings.staffRoles.length > 0) {
            for (const roleId of settings.staffRoles) {
                try {
                    const role = guild.roles.cache.get(roleId);
                    if (role) {
                        await channel.permissionOverwrites.edit(roleId, {
                            ViewChannel: true,
                            SendMessages: true,
                            ReadMessageHistory: true,
                            AttachFiles: true,
                            ManageMessages: true
                        });
                    }
                } catch (err) {
                    console.error(`Error adding role permission to ticket: ${err.message}`);
                }
            }
        }

        // Create ticket embed
        const embed = new EmbedBuilder()
            .setColor(0x0099ff)
            .setTitle(`Ticket: ${title}`)
            .setDescription(`**Ticket ID:** ${ticketId}\n**Category:** ${category}\n**Created by:** <@${userId}>\n\n**Description:**\n${description}`)
            .addFields(
                { name: 'Status', value: '🟢 Open', inline: true },
                { name: 'Created', value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true }
            )
            .setFooter({ text: 'Use /close to close this ticket' })
            .setTimestamp();

        // Create action buttons - Row 1
        const row1 = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('close_ticket')
                    .setLabel('Close Ticket')
                    .setStyle(ButtonStyle.Danger)
                    .setEmoji('🔒'),
                new ButtonBuilder()
                    .setCustomId('claim_ticket')
                    .setLabel('Claim Ticket')
                    .setStyle(ButtonStyle.Primary)
                    .setEmoji('👤')
            );

        // Create staff-only action buttons - Row 2
        const row2 = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('complete_service')
                    .setLabel('Complete Service')
                    .setStyle(ButtonStyle.Success)
                    .setEmoji('✅')
            );

        // Send initial message
        const welcomeMessage = await channel.send({
            content: `|| @everyone || <@${userId}> Welcome to your ticket! Staff will be with you shortly.`,
            embeds: [embed],
            components: [row1, row2]
        });

        // Create ticket in database
        const ticket = new Ticket({
            ticketId,
            guildId,
            channelId: channel.id,
            discordUserId: userId,
            discordUsername: username,
            category,
            title,
            description,
            status: 'open',
            welcomeMessageId: welcomeMessage.id // Store the welcome message ID
        });
        
        // Try to find associated web user
        try {
            const user = await User.findByDiscordId(userId);
            if (user) {
                ticket.userId = user._id;
            }
        } catch (error) {
            console.log('No web user found for Discord ID:', userId);
        }

        await ticket.save();

        // Auto-generate invoice if enabled for this category
        let invoice = null;
        try {
            invoice = await this.autoGenerateInvoice(ticketId, category, title, userId, username, channel, quantity);
        } catch (error) {
            console.error('Error auto-generating invoice:', error);
            // Don't fail ticket creation if invoice generation fails
        }

        return {
            ticketId,
            channelId: channel.id,
            channel,
            ticket,
            invoice
        };
    }

    /**
     * Close a ticket
     * @param {string} ticketId - Ticket ID
     * @param {string} closerId - User ID who closed the ticket
     * @returns {Promise<Object>} Closed ticket data
     */
    async closeTicket(ticketId, closerId) {
        return this.closeTicketWithNotes(ticketId, closerId, null, null);
    }

    /**
     * Close a ticket with notes
     * @param {string} ticketId - Ticket ID
     * @param {string} closerId - User ID who closed the ticket
     * @param {string} notesToCustomer - Notes to show the customer (optional)
     * @param {string} notesForTicket - Internal notes about the closure (optional)
     * @returns {Promise<Object>} Closed ticket data
     */
    async closeTicketWithNotes(ticketId, closerId, notesToCustomer = null, notesForTicket = null) {
        const ticket = await Ticket.findByTicketId(ticketId);
        if (!ticket) {
            throw new Error('Ticket not found');
        }

        if (ticket.status === 'closed') {
            throw new Error('Ticket is already closed');
        }

        const guild = this.client.guilds.cache.get(ticket.guildId);
        if (!guild) {
            throw new Error('Guild not found');
        }

        // Get guild settings
        const guildSettings = await GuildSettings.getOrCreate(ticket.guildId);

        const channel = guild.channels.cache.get(ticket.channelId);
        let transcript = null;
        
        if (channel) {
            try {
                // Generate final transcript from stored messages
                transcript = ticket.getFormattedTranscript();
                
                // Add closing information and notes
                transcript += `\n---\n\nTicket closed by: ${closerId}\nClosed at: ${new Date().toISOString()}`;
                
                if (notesToCustomer) {
                    transcript += `\n\nNotes to Customer:\n${notesToCustomer}`;
                }
                if (notesForTicket) {
                    transcript += `\n\nInternal Notes:\n${notesForTicket}`;
                }
            } catch (error) {
                console.error('Error generating transcript:', error);
                transcript = `Error generating transcript: ${error.message}\nTicket closed by: ${closerId}\nClosed at: ${new Date().toISOString()}`;
            }
            
            // Send closing message with notes if provided
            const embed = new EmbedBuilder()
                .setColor(0xff0000)
                .setTitle('Ticket Closed')
                .setDescription(`This ticket has been closed by <@${closerId}>\n\n**Ticket ID:** ${ticketId}\n**Closed at:** <t:${Math.floor(Date.now() / 1000)}:F>`);
            
            // Add notes to customer if provided
            if (notesToCustomer) {
                embed.addFields({
                    name: '📝 Notes from Support',
                    value: notesToCustomer,
                    inline: false
                });
            }
            
            embed.setFooter({ text: 'This channel will be deleted immediately' })
                .setTimestamp();

            await channel.send({ embeds: [embed] });

            // Delete the channel immediately
            try {
                await channel.delete('Ticket closed by Discord bot');
                console.log(`Deleted Discord channel ${channel.id} for ticket ${ticketId}`);
            } catch (deleteError) {
                console.error(`Failed to delete channel ${channel.id}:`, deleteError);
            }
        } else {
            // Channel doesn't exist, use stored messages or create basic transcript
            if (ticket.messages && ticket.messages.length > 0) {
                transcript = ticket.getFormattedTranscript();
                transcript += `\n---\n\nTicket channel was deleted or not found.\nTicket closed by: ${closerId}\nClosed at: ${new Date().toISOString()}`;
            } else {
                transcript = `Ticket channel was deleted or not found.\nTicket ID: ${ticketId}\nClosed by: ${closerId}\nClosed at: ${new Date().toISOString()}\nOriginal creator: ${ticket.discordUsername}`;
            }
            
            // Add notes to transcript
            if (notesToCustomer) {
                transcript += `\n\nNotes to Customer:\n${notesToCustomer}`;
            }
            if (notesForTicket) {
                transcript += `\n\nInternal Notes:\n${notesForTicket}`;
            }
        }

        // Always update ticket with final transcript and notes
        ticket.transcript = transcript;
        ticket.status = 'closed';
        ticket.closedAt = new Date();
        ticket.lastActivity = new Date();
        ticket.discordChannelClosed = true; // Mark Discord channel as closed
        
        // Save notes if provided
        if (notesToCustomer !== null) {
            ticket.notesToCustomer = notesToCustomer;
        }
        if (notesForTicket !== null) {
            ticket.notesForTicket = notesForTicket;
        }
        
        await ticket.save();

        // Log ticket closure to configured channel if enabled
        if (guildSettings.enableTicketLogging && guildSettings.ticketLogChannelId) {
            try {
                const logChannel = guild.channels.cache.get(guildSettings.ticketLogChannelId);
                if (logChannel) {
                    const logEmbed = new EmbedBuilder()
                        .setColor(0xff9900)
                        .setTitle('📝 Ticket Closed')
                        .setDescription(`A ticket has been closed in the server.`)
                        .addFields(
                            { name: 'Ticket ID', value: ticket.ticketId, inline: true },
                            { name: 'Title', value: ticket.title, inline: true },
                            { name: 'Category', value: ticket.category, inline: true },
                            { name: 'Created By', value: `<@${ticket.discordUserId}> (${ticket.discordUsername})`, inline: false },
                            { name: 'Closed By', value: `<@${closerId}>`, inline: true },
                            { name: 'Created', value: `<t:${Math.floor(ticket.createdAt.getTime() / 1000)}:R>`, inline: true },
                            { name: 'Closed', value: `<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true },
                            { name: 'Message Count', value: `${ticket.messageCount}`, inline: true }
                        )
                        .setFooter({ text: `Ticket logged to database` })
                        .setTimestamp();

                    await logChannel.send({ embeds: [logEmbed] });
                    console.log(`Logged ticket ${ticketId} closure to channel ${guildSettings.ticketLogChannelId}`);
                }
            } catch (logError) {
                console.error(`Failed to log ticket ${ticketId} closure:`, logError);
            }
        }

        // Send DM to user with ticket closure info and invoice details
        try {
            const member = await guild.members.fetch(ticket.discordUserId).catch(() => null);
            if (member) {
                // Fetch invoice information for this ticket
                let invoiceInfo = null;
                try {
                    const invoices = await Invoice.find({ ticketId: ticket.ticketId }).sort({ createdAt: -1 });
                    if (invoices && invoices.length > 0) {
                        invoiceInfo = invoices[0]; // Get the most recent invoice
                    }
                } catch (invoiceError) {
                    console.error(`Error fetching invoice for ticket ${ticketId}:`, invoiceError.message);
                }
                
                // Create comprehensive DM embed
                const dmEmbed = new EmbedBuilder()
                    .setColor(0x00ff00)
                    .setTitle('🎉 Ticket Closed')
                    .setDescription(`Your ticket **${ticket.title}** has been closed.`)
                    .addFields(
                        { name: 'Ticket ID', value: ticket.ticketId, inline: true },
                        { name: 'Category', value: ticket.category, inline: true },
                        { name: 'Closed By', value: `<@${closerId}>`, inline: true },
                        { name: 'Closed At', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
                    );
                
                // Add notes to customer if provided
                if (notesToCustomer) {
                    dmEmbed.addFields({
                        name: '📝 Notes from Support',
                        value: notesToCustomer,
                        inline: false
                    });
                }
                
                // Add invoice information if available
                if (invoiceInfo) {
                    // Determine invoice status with emoji
                    let statusEmoji = '🟡';
                    let statusText = invoiceInfo.paymentStatus;
                    if (invoiceInfo.paymentStatus === 'paid') {
                        statusEmoji = '🟢';
                        statusText = 'Paid';
                    } else if (invoiceInfo.paymentStatus === 'overdue') {
                        statusEmoji = '🔴';
                        statusText = 'Overdue';
                    } else if (invoiceInfo.paymentStatus === 'cancelled') {
                        statusEmoji = '⚫';
                        statusText = 'Cancelled';
                    }
                    
                    dmEmbed.addFields({
                        name: '💰 Invoice Information',
                        value: `**Invoice Number:** ${invoiceInfo.invoiceNumber}\n**Amount:** $${invoiceInfo.total.toFixed(2)}\n**Status:** ${statusEmoji} ${statusText}\n**Due Date:** <t:${Math.floor(new Date(invoiceInfo.dueDate).getTime() / 1000)}:R>`,
                        inline: false
                    });
                    
                    // Add payment link if invoice is still open
                    if (invoiceInfo.paymentStatus === 'open' || invoiceInfo.paymentStatus === 'pending') {
                        dmEmbed.addFields({
                            name: '🔗 Payment Link',
                            value: `[Pay Invoice](http://localhost:5001/invoice-checkout.html?invoice=${invoiceInfo.invoiceNumber})`,
                            inline: false
                        });
                    }
                } else {
                    dmEmbed.addFields({
                        name: '💰 Invoice Information',
                        value: 'No invoice found for this ticket.',
                        inline: false
                    });
                }
                
                // Add thank you message
                dmEmbed.addFields({
                    name: '🙏 Thank You',
                    value: 'Thank you for using Ascendance PC Support! We appreciate your business.',
                    inline: false
                });
                
                dmEmbed.setFooter({ text: 'Ascendance PC Support' })
                    .setTimestamp();

                await member.send({ embeds: [dmEmbed] });
                console.log(`Sent ticket closure DM to user ${ticket.discordUsername} for ticket ${ticketId}`);
            }
        } catch (dmError) {
            console.log(`Could not send DM to user ${ticket.discordUsername}:`, dmError.message);
        }

        // Give role to user if enabled (after sending DM)
        if (guildSettings.enableRoleOnClose && guildSettings.ticketClosedRoleId) {
            try {
                const member = await guild.members.fetch(ticket.discordUserId).catch(() => null);
                if (member) {
                    const role = guild.roles.cache.get(guildSettings.ticketClosedRoleId);
                    if (role) {
                        await member.roles.add(role);
                        console.log(`Added role ${role.name} to user ${ticket.discordUsername} for closed ticket ${ticketId}`);
                    }
                }
            } catch (roleError) {
                console.error(`Failed to give role to user for ticket ${ticketId}:`, roleError);
            }
        }

        return {
            ticketId,
            channelId: channel ? channel.id : null,
            transcript,
            ticket
        };
    }

    /**
     * Generate transcript from channel messages
     * @param {Channel} channel - Discord channel
     * @returns {Promise<string>} Formatted transcript
     */
    async generateTranscript(channel) {
        try {
            let transcript = `# Transcript for ${channel.name}\n`;
            transcript += `Generated: ${new Date().toISOString()}\n\n`;
            transcript += '---\n\n';

            let messages = [];
            let lastId;

            // Fetch all messages
            while (true) {
                const options = { limit: 100 };
                if (lastId) options.before = lastId;

                const fetched = await channel.messages.fetch(options);
                if (fetched.size === 0) break;

                messages = messages.concat(Array.from(fetched.values()));
                lastId = fetched.last().id;

                if (fetched.size < 100) break;
            }

            // Sort by timestamp
            messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

            // Format messages
            for (const message of messages) {
                const date = new Date(message.createdTimestamp).toISOString();
                const author = message.author.tag;
                const content = message.content;
                
                // Determine what to display for content
                let displayContent = '[No text content]';
                if (content && content.trim().length > 0) {
                    displayContent = content;
                }
                
                transcript += `[${date}] ${author}: ${displayContent}\n`;
                
                // Add attachments if any
                if (message.attachments.size > 0) {
                    const attachments = Array.from(message.attachments.values()).map(att => {
                        return `${att.name || 'file'} (${att.url})`;
                    }).join(', ');
                    transcript += `[Attachments]: ${attachments}\n`;
                }
                
                // Add embeds if any - include embed details
                if (message.embeds.length > 0) {
                    transcript += `[Embeds]: ${message.embeds.length} embed(s)\n`;
                    // Add embed details for better context
                    message.embeds.forEach((embed, index) => {
                        if (embed.title || embed.description) {
                            const embedTitle = embed.title ? `"${embed.title}"` : 'Untitled';
                            const embedDesc = embed.description ? ` - ${embed.description.substring(0, 100)}${embed.description.length > 100 ? '...' : ''}` : '';
                            transcript += `  [Embed ${index + 1}]: ${embedTitle}${embedDesc}\n`;
                        }
                    });
                }
                
                // Add stickers if any
                if (message.stickers && message.stickers.size > 0) {
                    const stickers = Array.from(message.stickers.values()).map(sticker => {
                        return sticker.name || 'sticker';
                    }).join(', ');
                    transcript += `[Stickers]: ${stickers}\n`;
                }
                
                transcript += '\n';
            }

            return transcript;
        } catch (error) {
            console.error('Error generating transcript:', error);
            return `Error generating transcript: ${error.message}`;
        }
    }

    /**
     * Get ticket information
     * @param {string} ticketId - Ticket ID
     * @returns {Promise<Object>} Ticket data
     */
    async getTicket(ticketId) {
        const ticket = await Ticket.findByTicketId(ticketId);
        if (!ticket) {
            throw new Error('Ticket not found');
        }
        return ticket;
    }

    /**
     * Get all open tickets for a guild
     * @param {string} guildId - Guild ID
     * @returns {Promise<Array>} List of open tickets
     */
    async getOpenTickets(guildId) {
        return await Ticket.findOpenTickets(guildId);
    }

    /**
     * Get user's tickets
     * @param {string} userId - User ID
     * @param {string} guildId - Guild ID (optional)
     * @returns {Promise<Array>} List of user's tickets
     */
    async getUserTickets(userId, guildId = null) {
        return await Ticket.findUserTickets(userId, guildId);
    }

    /**
     * Assign ticket to staff member
     * @param {string} ticketId - Ticket ID
     * @param {string} staffId - Staff member ID
     * @param {string} staffUsername - Staff username
     * @returns {Promise<Object>} Updated ticket
     */
    async assignTicket(ticketId, staffId, staffUsername) {
        const ticket = await Ticket.findByTicketId(ticketId);
        if (!ticket) {
            throw new Error('Ticket not found');
        }

        await ticket.assignTo(staffId, staffUsername);
        
        // Update channel topic
        const guild = this.client.guilds.cache.get(ticket.guildId);
        if (guild) {
            const channel = guild.channels.cache.get(ticket.channelId);
            if (channel) {
                const newTopic = `Ticket: ${ticket.title} | Created by: ${ticket.discordUsername} | Assigned to: ${staffUsername} | ID: ${ticketId}`;
                await channel.setTopic(newTopic).catch(() => {});
                
                // Send assignment notification
                const embed = new EmbedBuilder()
                    .setColor(0x00ff00)
                    .setTitle('Ticket Assigned')
                    .setDescription(`This ticket has been assigned to <@${staffId}>`)
                    .setTimestamp();
                
                await channel.send({ embeds: [embed] });
            }
        }

        return ticket;
    }

    /**
     * Update ticket category and edit Discord message
     * @param {string} ticketId - Ticket ID
     * @param {string} newCategory - New category
     * @param {number} quantity - Quantity for new category pricing
     * @returns {Promise<Object>} Updated ticket
     */
    async updateTicketCategory(ticketId, newCategory, quantity = 1) {
        const ticket = await Ticket.findByTicketId(ticketId);
        if (!ticket) {
            throw new Error('Ticket not found');
        }

        const oldCategory = ticket.category;
        ticket.category = newCategory;
        ticket.lastActivity = new Date();
        await ticket.save();

        // Update Discord message if channel exists
        const guild = this.client.guilds.cache.get(ticket.guildId);
        if (guild && ticket.channelId && ticket.welcomeMessageId) {
            try {
                const channel = guild.channels.cache.get(ticket.channelId);
                if (channel) {
                    // Cancel all existing open/pending invoices for this ticket
                    const openInvoices = await Invoice.find({ 
                        ticketId: ticketId,
                        paymentStatus: { $in: ['open', 'draft', 'pending', 'viewed'] }
                    });

                    if (openInvoices.length > 0) {
                        for (const inv of openInvoices) {
                            inv.paymentStatus = 'cancelled';
                            await inv.save();
                        }
                        
                        const cancelEmbed = new EmbedBuilder()
                            .setColor(0x64748b)
                            .setTitle('🗑️ Previous Invoice Cancelled')
                            .setDescription('Because the ticket category was updated, the previous invoice has been voided.')
                            .setTimestamp();
                            
                        await channel.send({ embeds: [cancelEmbed] });
                    }

                    // Try to fetch the welcome message
                    const welcomeMessage = await channel.messages.fetch(ticket.welcomeMessageId).catch(() => null);
                    
                    if (welcomeMessage && welcomeMessage.embeds.length > 0) {
                        // Get the original embed
                        const originalEmbed = welcomeMessage.embeds[0];
                        
                        // Create updated embed with new category
                        const updatedEmbed = EmbedBuilder.from(originalEmbed)
                            .setDescription(
                                originalEmbed.description.replace(
                                    `**Category:** ${oldCategory}`,
                                    `**Category:** ${newCategory}`
                                )
                            );
                        
                        // Edit the message
                        await welcomeMessage.edit({ embeds: [updatedEmbed] });
                        
                        // Send notification about category change
                        const notificationEmbed = new EmbedBuilder()
                            .setColor(0x0099ff)
                            .setTitle('Category Updated')
                            .setDescription(`Ticket category changed from **${oldCategory}** to **${newCategory}**`)
                            .setTimestamp();
                        
                        await channel.send({ embeds: [notificationEmbed] });
                        
                        console.log(`Updated category for ticket ${ticketId} from ${oldCategory} to ${newCategory}`);

                        // Now auto-generate the new invoice based on the new category implicitly
                        const allCategories = await TicketCategory.find({ isActive: true });
                        const newCatSlug = allCategories.find(cat => cat.name === newCategory);
                        
                        if (newCatSlug) {
                            await this.autoGenerateInvoice(
                                ticketId, 
                                newCatSlug.name.toLowerCase().replace(/[^a-z0-9]/g, '_'), 
                                ticket.title, 
                                ticket.discordUserId, 
                                ticket.discordUsername, 
                                channel, 
                                quantity
                            );
                        }
                    }
                }
            } catch (error) {
                console.error(`Error updating Discord message for ticket ${ticketId}:`, error);
                // Don't fail the category update if Discord update fails
            }
        }

        return ticket;
    }

    /**
     * Auto-generate invoice for a ticket if the category has autoGenerateInvoice enabled
     * @param {string} ticketId - Ticket ID
     * @param {string} categorySlug - Category slug (e.g., 'windows_install')
     * @param {string} title - Ticket title
     * @param {string} userId - Discord user ID
     * @param {string} username - Discord username
     * @param {Channel} channel - Discord channel
     * @returns {Promise<Object|null>} Created invoice or null
     */
    async autoGenerateInvoice(ticketId, categorySlug, title, userId, username, channel, quantity = 1, forceGenerate = false) {
        try {
            // Find the ticket category by matching the slug
            const allCategories = await TicketCategory.find({ isActive: true });
            
            // Find category where the slug matches OR the exact category name matches
            // In createTicket, `category` is passed directly as the name, not always a slug
            const ticketCategory = allCategories.find(cat => 
                cat.name.toLowerCase().replace(/[^a-z0-9]/g, '_') === categorySlug || 
                cat.name.toLowerCase() === categorySlug.toLowerCase()
            );
            
            if (!ticketCategory) {
                console.log(`Category not found for slug/name: ${categorySlug}`);
                return null;
            }
            
            console.log(`Found category: ${ticketCategory.name}, autoGenerateInvoice: ${ticketCategory.autoGenerateInvoice}`);
            
            // Check if auto-generation is enabled and it's a paid service
            if (!ticketCategory.autoGenerateInvoice && !forceGenerate) {
                console.log(`Auto-generation not enabled for category: ${ticketCategory.name}`);
                return null;
            }
            
            if (ticketCategory.pricingType === 'free') {
                console.log(`Category ${ticketCategory.name} is free, skipping invoice`);
                return null;
            }
            
            // Calculate the amount based on pricing type
            let amount = 0;
            let unitPrice = 0;
            
            if (ticketCategory.pricingType === 'one_time') {
                unitPrice = ticketCategory.oneTimeFee;
                // If staff are explicitly overriding via /invoice amount:X, let it act as a quantity multiplier
                amount = forceGenerate && quantity !== 1 ? unitPrice * quantity : unitPrice;
            } else if (ticketCategory.pricingType === 'per_item') {
                unitPrice = ticketCategory.oneTimeFee;
                amount = unitPrice * quantity;
            } else if (ticketCategory.pricingType === 'hourly') {
                // If forceGenerate is passed via `/invoice`, the quantity parameter acts as the override for hours
                const hours = forceGenerate && quantity !== 1 ? quantity : ticketCategory.estimatedHours;
                unitPrice = ticketCategory.hourlyRate;
                amount = unitPrice * hours;
            }
            
            if (amount <= 0) {
                console.log(`Amount is 0 for category ${ticketCategory.name}, skipping invoice`);
                return null;
            }
            
            console.log(`Auto-generating invoice for category: ${ticketCategory.name}, amount: $${amount}`);
            
            // Find or create user for invoice
            let user = await User.findByDiscordId(userId);
            
            if (!user) {
                // Create a new user
                user = new User({
                    email: `${username.toLowerCase().replace(/[^a-z0-9]/g, '')}@discord.temp`,
                    username: username.toLowerCase().replace(/[^a-z0-9]/g, ''),
                    firstName: username,
                    lastName: 'Discord',
                    password: Math.random().toString(36).slice(-8),
                    role: 'customer',
                    isActive: true,
                    isVerified: false,
                    emailVerified: false,
                    discordId: userId,
                    discordUsername: username
                });
                await user.save();
            }
            
            // Generate invoice number and ID
            const invoiceNumber = await Invoice.generateInvoiceNumber();
            const invoiceId = `inv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            
            // Create invoice
            const invoice = new Invoice({
                invoiceId,
                invoiceNumber,
                customerId: user._id,
                customerEmail: user.email,
                customerName: `${user.firstName} ${user.lastName}`,
                discordUserId: userId,
                discordUsername: username,
                title: `${title} - ${ticketCategory.name}`,
                description: `Invoice for ${ticketCategory.name}. Ticket ID: ${ticketId}`,
                items: [{
                    description: ticketCategory.pricingType === 'hourly' 
                        ? `${ticketCategory.name} (${forceGenerate && quantity !== 1 ? quantity : ticketCategory.estimatedHours} hours @ $${ticketCategory.hourlyRate}/hr)`
                        : ticketCategory.name,
                    quantity: ticketCategory.pricingType === 'hourly' ? (forceGenerate && quantity !== 1 ? quantity : ticketCategory.estimatedHours) : (forceGenerate && quantity !== 1 ? quantity : (ticketCategory.pricingType === 'per_item' ? quantity : 1)),
                    unitPrice: unitPrice,
                    amount: amount,
                    taxRate: 0,
                    taxAmount: 0
                }],
                subtotal: amount,
                tax: 0,
                discount: 0,
                total: amount,
                currency: 'USD',
                paymentStatus: 'open',
                issueDate: new Date(),
                dueDate: new Date(), // Set to same day as issue
                notes: `Auto-generated invoice for Discord ticket ${ticketId}. Payment processing surcharge calculated at checkout.`,
                terms: 'Payment due upon receipt',
                ticketId: ticketId
            });
            
            await invoice.save();
            
            console.log(`Invoice created: ${invoiceNumber} for ticket ${ticketId}`);
            
            // Post invoice notification in ticket channel
            const invoiceEmbed = new EmbedBuilder()
                .setColor(0x0099ff)
                .setTitle('💰 Invoice Created')
                .setDescription(`An invoice has been automatically generated for this ${ticketCategory.name} service.`)
                .addFields(
                    { name: 'Invoice Number', value: invoiceNumber, inline: true },
                    { name: 'Amount', value: `$${amount.toFixed(2)}`, inline: true },
                    { name: 'Payment Link', value: `[Click here to pay your invoice](${process.env.FRONTEND_URL || 'http://localhost:3000'}/invoice-checkout?invoice=${invoiceNumber})`, inline: false }
                )
                .setTimestamp();
            
            await channel.send({ embeds: [invoiceEmbed] });
            
            return invoice;
            
        } catch (error) {
            console.error('Error in autoGenerateInvoice:', error);
            throw error;
        }
    }
}

module.exports = TicketManager;
