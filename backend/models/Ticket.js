// Ticket model for MongoDB
const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
    // Ticket identification
    ticketId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    
    // Discord information
    guildId: {
        type: String,
        required: true,
        index: true
    },
    channelId: {
        type: String,
        required: true,
        unique: true
    },
    
    // User reference (if user has web account)
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        index: true
    },
    
    // Discord user information
    discordUserId: {
        type: String,
        required: true,
        index: true
    },
    discordUsername: {
        type: String,
        required: true
    },
    
    // Ticket details
    category: {
        type: String,
        default: 'windows'
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    
    // Ticket status
    status: {
        type: String,
        default: 'open',
        enum: ['open', 'closed', 'resolved', 'pending']
    },
    
    // Staff information
    assignedTo: {
        type: String,
        default: null
    },
    assignedUsername: {
        type: String,
        default: null
    },
    
    // Timestamps
    createdAt: {
        type: Date,
        default: Date.now
    },
    closedAt: {
        type: Date,
        default: null
    },
    
    // Transcript
    transcript: {
        type: String,
        default: null
    },
    transcriptChannelId: {
        type: String,
        default: null
    },
    
    // Messages for real-time transcript
    messages: [{
        messageId: String,
        authorId: String,
        authorName: String,
        content: String,
        attachments: [{
            name: String,
            url: String,
            type: String
        }],
        embeds: [{
            title: String,
            description: String,
            url: String
        }],
        timestamp: Date,
        isSystem: {
            type: Boolean,
            default: false
        }
    }],
    
    // Metadata
    messageCount: {
        type: Number,
        default: 0
    },
    lastActivity: {
        type: Date,
        default: Date.now
    },
    
    // Discord channel status
    discordChannelClosed: {
        type: Boolean,
        default: false
    },
    
    // Welcome message ID for editing
    welcomeMessageId: {
        type: String,
        default: null
    },
    
    // Closing notes
    notesToCustomer: {
        type: String,
        default: null
    },
    notesForTicket: {
        type: String,
        default: null
    }
}, {
    timestamps: true // Adds createdAt and updatedAt automatically
});

// Indexes for faster queries
ticketSchema.index({ guildId: 1, status: 1 });
ticketSchema.index({ creatorId: 1 });
ticketSchema.index({ assignedTo: 1 });
ticketSchema.index({ createdAt: -1 });

// Static methods
ticketSchema.statics.findByTicketId = function(ticketId) {
    return this.findOne({ ticketId });
};

ticketSchema.statics.findByChannelId = function(channelId) {
    return this.findOne({ channelId });
};

ticketSchema.statics.findOpenTickets = function(guildId) {
    return this.find({ guildId, status: 'open' }).sort({ createdAt: -1 });
};

ticketSchema.statics.findUserTickets = function(discordUserId, guildId = null) {
    const query = { discordUserId };
    if (guildId) query.guildId = guildId;
    return this.find(query).sort({ createdAt: -1 });
};

ticketSchema.statics.findTicketsByWebUserId = function(userId, guildId = null) {
    const query = { userId };
    if (guildId) query.guildId = guildId;
    return this.find(query).sort({ createdAt: -1 });
};

ticketSchema.statics.closeTicket = async function(ticketId, transcript = null) {
    // If no transcript provided, create a basic one
    const finalTranscript = transcript || `Ticket closed without transcript.\nTicket ID: ${ticketId}\nClosed at: ${new Date().toISOString()}`;
    
    return this.findOneAndUpdate(
        { ticketId },
        { 
            status: 'closed',
            closedAt: new Date(),
            transcript: finalTranscript,
            lastActivity: new Date()
        },
        { new: true }
    );
};

ticketSchema.statics.reopenTicket = async function(ticketId) {
    return this.findOneAndUpdate(
        { ticketId },
        { 
            status: 'open',
            closedAt: null,
            lastActivity: new Date()
        },
        { new: true }
    );
};

// Instance methods
ticketSchema.methods.addMessage = function() {
    this.messageCount += 1;
    this.lastActivity = new Date();
    return this.save();
};

ticketSchema.methods.addMessageToTranscript = function(messageData) {
    // Add message to messages array
    this.messages.push({
        messageId: messageData.messageId,
        authorId: messageData.authorId,
        authorName: messageData.authorName,
        content: messageData.content || '',
        attachments: messageData.attachments || [],
        embeds: messageData.embeds || [],
        timestamp: messageData.timestamp || new Date(),
        isSystem: messageData.isSystem || false
    });
    
    // Update transcript text
    const date = new Date(messageData.timestamp || new Date()).toISOString();
    const author = messageData.authorName || 'Unknown';
    const content = messageData.content || '[No text content]';
    
    let messageText = `[${date}] ${author}: ${content}\n`;
    
    // Add attachments if any
    if (messageData.attachments && messageData.attachments.length > 0) {
        const attachments = messageData.attachments.map(att => {
            return `${att.name || 'file'} (${att.url})`;
        }).join(', ');
        messageText += `[Attachments]: ${attachments}\n`;
    }
    
    // Add embeds if any
    if (messageData.embeds && messageData.embeds.length > 0) {
        messageText += `[Embeds]: ${messageData.embeds.length} embed(s)\n`;
        messageData.embeds.forEach((embed, index) => {
            if (embed.title || embed.description) {
                const embedTitle = embed.title ? `"${embed.title}"` : 'Untitled';
                const embedDesc = embed.description ? ` - ${embed.description.substring(0, 100)}${embed.description.length > 100 ? '...' : ''}` : '';
                messageText += `  [Embed ${index + 1}]: ${embedTitle}${embedDesc}\n`;
            }
        });
    }
    
    // Update transcript
    if (!this.transcript) {
        this.transcript = `# Transcript for Ticket ${this.ticketId}\nGenerated: ${new Date().toISOString()}\n\n---\n\n`;
    }
    
    this.transcript += messageText + '\n';
    this.messageCount += 1;
    this.lastActivity = new Date();
    
    return this.save();
};

ticketSchema.methods.getFormattedTranscript = function() {
    if (!this.transcript && this.messages.length > 0) {
        // Generate transcript from messages if not already generated
        let transcript = `# Transcript for Ticket ${this.ticketId}\nGenerated: ${new Date().toISOString()}\n\n---\n\n`;
        
        this.messages.forEach(msg => {
            const date = new Date(msg.timestamp).toISOString();
            const author = msg.authorName || 'Unknown';
            const content = msg.content || '[No text content]';
            
            transcript += `[${date}] ${author}: ${content}\n`;
            
            // Add attachments if any
            if (msg.attachments && msg.attachments.length > 0) {
                const attachments = msg.attachments.map(att => {
                    return `${att.name || 'file'} (${att.url})`;
                }).join(', ');
                transcript += `[Attachments]: ${attachments}\n`;
            }
            
            // Add embeds if any
            if (msg.embeds && msg.embeds.length > 0) {
                transcript += `[Embeds]: ${msg.embeds.length} embed(s)\n`;
                msg.embeds.forEach((embed, index) => {
                    if (embed.title || embed.description) {
                        const embedTitle = embed.title ? `"${embed.title}"` : 'Untitled';
                        const embedDesc = embed.description ? ` - ${embed.description.substring(0, 100)}${embed.description.length > 100 ? '...' : ''}` : '';
                        transcript += `  [Embed ${index + 1}]: ${embedTitle}${embedDesc}\n`;
                    }
                });
            }
            
            transcript += '\n';
        });
        
        this.transcript = transcript;
    }
    
    return this.transcript || `No transcript available for ticket ${this.ticketId}`;
};

ticketSchema.methods.updateTranscript = function(transcript) {
    this.transcript = transcript;
    this.lastActivity = new Date();
    return this.save();
};

ticketSchema.methods.assignTo = function(userId, username) {
    this.assignedTo = userId;
    this.assignedUsername = username;
    this.lastActivity = new Date();
    return this.save();
};

ticketSchema.methods.unassign = function() {
    this.assignedTo = null;
    this.assignedUsername = null;
    this.lastActivity = new Date();
    return this.save();
};

const Ticket = mongoose.model('Ticket', ticketSchema);

module.exports = Ticket;
