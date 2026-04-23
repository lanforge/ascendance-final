const mongoose = require('mongoose');

const ticketCategorySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        unique: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    emoji: {
        type: String,
        default: '❓'
    },
    buttonStyle: {
        type: String,
        enum: ['primary', 'secondary', 'success', 'danger'],
        default: 'primary'
    },
    color: {
        type: String,
        default: '#0099ff'
    },
    // Pricing fields
    pricingType: {
        type: String,
        enum: ['one_time', 'hourly', 'per_item', 'free'],
        default: 'free'
    },
    oneTimeFee: {
        type: Number,
        default: 0,
        min: 0
    },
    hourlyRate: {
        type: Number,
        default: 0,
        min: 0
    },
    estimatedHours: {
        type: Number,
        default: 1,
        min: 0.5,
        max: 100
    },
    autoGenerateInvoice: {
        type: Boolean,
        default: false
    },
    isActive: {
        type: Boolean,
        default: true
    },
    order: {
        type: Number,
        default: 0
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update the updatedAt timestamp on save
ticketCategorySchema.pre('save', function() {
    this.updatedAt = Date.now();
});

// Static methods
ticketCategorySchema.statics.findActiveCategories = function() {
    return this.find({ isActive: true }).sort({ order: 1, name: 1 });
};

ticketCategorySchema.statics.findBySlug = function(slug) {
    return this.findOne({ slug: slug, isActive: true });
};

ticketCategorySchema.statics.getCategoryMap = async function() {
    const categories = await this.findActiveCategories();
    const categoryMap = {};
    categories.forEach(cat => {
        categoryMap[cat.name.toLowerCase().replace(/[^a-z0-9]/g, '_')] = cat.name;
    });
    return categoryMap;
};

// Instance methods
ticketCategorySchema.methods.toButtonConfig = function() {
    return {
        customId: `create_ticket_${this.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        label: this.name,
        emoji: this.emoji,
        style: this.buttonStyle
    };
};

ticketCategorySchema.methods.toEmbedField = function() {
    let pricingInfo = '';
    
    if (this.pricingType === 'one_time' && this.oneTimeFee > 0) {
        pricingInfo = `**One-time fee:** $${this.oneTimeFee.toFixed(2)}`;
    } else if (this.pricingType === 'per_item' && this.oneTimeFee > 0) {
        pricingInfo = `**Price per item:** $${this.oneTimeFee.toFixed(2)}`;
    } else if (this.pricingType === 'hourly' && this.hourlyRate > 0) {
        const estimatedTotal = this.hourlyRate * this.estimatedHours;
        pricingInfo = `**Hourly rate:** $${this.hourlyRate.toFixed(2)}/hr\n**Estimated:** ${this.estimatedHours} hrs ($${estimatedTotal.toFixed(2)} total)`;
    } else if (this.pricingType === 'free') {
        pricingInfo = '**Free consultation**';
    }
    
    // Create a cleaner, more organized field
    const fieldValue = `**${this.description}**\n${pricingInfo}`;
    
    return {
        name: `${this.emoji} ${this.name}`,
        value: fieldValue,
        inline: false  // Change to false for better organization
    };
};

const TicketCategory = mongoose.model('TicketCategory', ticketCategorySchema);

module.exports = TicketCategory;
