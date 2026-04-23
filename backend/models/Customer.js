// Customer model for Discord users and web customers
const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema({
    // Customer identification
    email: {
        type: String,
        lowercase: true,
        trim: true,
        sparse: true // Allow null for Discord-only customers
    },
    discordId: {
        type: String,
        unique: true,
        sparse: true
    },
    discordUsername: {
        type: String,
        required: true
    },
    discordAvatar: {
        type: String
    },
    
    // Contact information
    firstName: {
        type: String,
        trim: true
    },
    lastName: {
        type: String,
        trim: true
    },
    phone: {
        type: String,
        trim: true
    },
    
    // Customer metadata
    customerType: {
        type: String,
        enum: ['discord', 'web', 'both'],
        default: 'discord'
    },
    isActive: {
        type: Boolean,
        default: true
    },
    
    // Payment information
    stripeCustomerId: {
        type: String
    },
    paypalCustomerId: {
        type: String
    },
    
    // Statistics
    totalSpent: {
        type: Number,
        default: 0
    },
    totalTickets: {
        type: Number,
        default: 0
    },
    totalInvoices: {
        type: Number,
        default: 0
    },
    
    // Timestamps
    firstSeen: {
        type: Date,
        default: Date.now
    },
    lastSeen: {
        type: Date,
        default: Date.now
    },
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
customerSchema.index({ discordId: 1 });
customerSchema.index({ email: 1 });
customerSchema.index({ discordUsername: 1 });
customerSchema.index({ customerType: 1 });
customerSchema.index({ createdAt: -1 });

// Update lastSeen timestamp
customerSchema.pre('save', function() {
    this.updatedAt = new Date();
});

// Static method to find by Discord ID
customerSchema.statics.findByDiscordId = function(discordId) {
    return this.findOne({ discordId });
};

// Static method to find by email
customerSchema.statics.findByEmail = function(email) {
    return this.findOne({ email: email.toLowerCase() });
};

// Static method to find or create by Discord info
customerSchema.statics.findOrCreateByDiscord = async function(discordInfo) {
    const { discordId, discordUsername, discordAvatar } = discordInfo;
    
    let customer = await this.findOne({ discordId });
    
    if (!customer) {
        customer = new this({
            discordId,
            discordUsername,
            discordAvatar,
            customerType: 'discord'
        });
        await customer.save();
    } else {
        // Update Discord info if changed
        if (discordUsername && customer.discordUsername !== discordUsername) {
            customer.discordUsername = discordUsername;
        }
        if (discordAvatar && customer.discordAvatar !== discordAvatar) {
            customer.discordAvatar = discordAvatar;
        }
        customer.lastSeen = new Date();
        await customer.save();
    }
    
    return customer;
};

// Method to link email to Discord customer
customerSchema.methods.linkEmail = async function(email) {
    this.email = email.toLowerCase();
    this.customerType = this.customerType === 'discord' ? 'both' : 'web';
    await this.save();
    return this;
};

// Method to update statistics
customerSchema.methods.updateStats = async function() {
    const Ticket = mongoose.model('Ticket');
    const Invoice = mongoose.model('Invoice');
    const Payment = mongoose.model('Payment');
    
    // Count tickets
    const ticketCount = await Ticket.countDocuments({
        $or: [
            { discordUserId: this.discordId },
            { customerId: this._id }
        ]
    });
    
    // Count invoices
    const invoiceCount = await Invoice.countDocuments({
        $or: [
            { discordUserId: this.discordId },
            { customerId: this._id }
        ]
    });
    
    // Calculate total spent
    const payments = await Payment.find({
        $or: [
            { discordUserId: this.discordId },
            { customerId: this._id }
        ],
        status: 'completed'
    });
    
    const totalSpent = payments.reduce((sum, payment) => sum + payment.amount, 0);
    
    // Update customer
    this.totalTickets = ticketCount;
    this.totalInvoices = invoiceCount;
    this.totalSpent = totalSpent;
    
    await this.save();
    return this;
};

// Method to get public profile
customerSchema.methods.toPublicJSON = function() {
    const customerObject = this.toObject();
    
    // Remove sensitive data
    delete customerObject.__v;
    
    return customerObject;
};

// Virtual for display name
customerSchema.virtual('displayName').get(function() {
    if (this.firstName && this.lastName) {
        return `${this.firstName} ${this.lastName}`;
    }
    return this.discordUsername;
});

// Virtual for full name
customerSchema.virtual('fullName').get(function() {
    if (this.firstName && this.lastName) {
        return `${this.firstName} ${this.lastName}`;
    }
    return this.discordUsername;
});

const Customer = mongoose.model('Customer', customerSchema);

module.exports = Customer;
