const mongoose = require('mongoose');

const guildSettingsSchema = new mongoose.Schema({
    guildId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    
    // Ticket logging configuration
    ticketLogChannelId: {
        type: String,
        default: null
    },
    
    // Role to give users when ticket is closed
    ticketClosedRoleId: {
        type: String,
        default: null
    },
    
    // Whether to enable logging
    enableTicketLogging: {
        type: Boolean,
        default: false
    },
    
    // Whether to give role on ticket close
    enableRoleOnClose: {
        type: Boolean,
        default: false
    },
    
    // Additional settings
    ticketCategoryId: {
        type: String,
        default: null
    },
    
    staffRoleId: {
        type: String,
        default: null
    },
    
    // Timestamps
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Update the updatedAt timestamp on save
guildSettingsSchema.pre('save', function() {
    this.updatedAt = Date.now();
});

// Static methods
guildSettingsSchema.statics.findByGuildId = function(guildId) {
    return this.findOne({ guildId });
};

guildSettingsSchema.statics.getOrCreate = async function(guildId) {
    let settings = await this.findOne({ guildId });
    if (!settings) {
        settings = new this({ guildId });
        await settings.save();
    }
    return settings;
};

guildSettingsSchema.statics.updateSettings = async function(guildId, updates) {
    return this.findOneAndUpdate(
        { guildId },
        { $set: updates },
        { new: true, upsert: true }
    );
};

// Instance methods
guildSettingsSchema.methods.updateTicketLogChannel = function(channelId) {
    this.ticketLogChannelId = channelId;
    this.enableTicketLogging = !!channelId;
    return this.save();
};

guildSettingsSchema.methods.updateTicketClosedRole = function(roleId) {
    this.ticketClosedRoleId = roleId;
    this.enableRoleOnClose = !!roleId;
    return this.save();
};

guildSettingsSchema.methods.disableTicketLogging = function() {
    this.enableTicketLogging = false;
    return this.save();
};

guildSettingsSchema.methods.disableRoleOnClose = function() {
    this.enableRoleOnClose = false;
    return this.save();
};

const GuildSettings = mongoose.model('GuildSettings', guildSettingsSchema);

module.exports = GuildSettings;
