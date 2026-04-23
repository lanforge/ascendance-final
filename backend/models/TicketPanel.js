// TicketPanel model for tracking ticket panel messages
const mongoose = require('mongoose');

const ticketPanelSchema = new mongoose.Schema({
    // Discord identifiers
    guildId: {
        type: String,
        required: true,
        index: true
    },
    channelId: {
        type: String,
        required: true,
        index: true
    },
    messageId: {
        type: String,
        required: true,
        unique: true
    },
    
    // Panel configuration
    title: {
        type: String,
        default: 'Create a Ticket'
    },
    description: {
        type: String,
        default: 'Click a button below to create a ticket for the selected category. Our support team will assist you shortly.'
    },
    
    // Category tracking
    categoryIds: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TicketCategory'
    }],
    
    // Status
    isActive: {
        type: Boolean,
        default: true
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

// Indexes
ticketPanelSchema.index({ guildId: 1, channelId: 1 });
ticketPanelSchema.index({ isActive: 1 });

// Update timestamp before saving
ticketPanelSchema.pre('save', function() {
    this.updatedAt = new Date();
});

// Static method to find by message ID
ticketPanelSchema.statics.findByMessageId = function(messageId) {
    return this.findOne({ messageId });
};

// Static method to find all active panels in a guild
ticketPanelSchema.statics.findActivePanels = function(guildId) {
    return this.find({ 
        guildId, 
        isActive: true 
    }).populate('categoryIds');
};

// Static method to find panels by category
ticketPanelSchema.statics.findByCategory = function(categoryId) {
    return this.find({ 
        categoryIds: categoryId,
        isActive: true 
    });
};

// Method to update panel with new categories
ticketPanelSchema.methods.updateCategories = function(categoryIds) {
    this.categoryIds = categoryIds;
    return this.save();
};

// Method to deactivate panel
ticketPanelSchema.methods.deactivate = function() {
    this.isActive = false;
    return this.save();
};

const TicketPanel = mongoose.model('TicketPanel', ticketPanelSchema);

module.exports = TicketPanel;
