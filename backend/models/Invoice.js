// Invoice model for billing and payments
const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
    // Invoice identification
    invoiceId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    invoiceNumber: {
        type: String,
        required: true,
        unique: true
    },
    
    // Customer information
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    customerEmail: {
        type: String,
        required: true
    },
    customerName: {
        type: String,
        required: true
    },
    
    // Discord integration
    discordUserId: {
        type: String,
        index: true
    },
    discordUsername: {
        type: String
    },
    
    // Invoice details
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    
    // Line items
    items: [{
        description: {
            type: String,
            required: true
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
            default: 1
        },
        unitPrice: {
            type: Number,
            required: true,
            min: 0
        },
        amount: {
            type: Number,
            required: true,
            min: 0
        },
        taxRate: {
            type: Number,
            default: 0,
            min: 0,
            max: 100
        },
        taxAmount: {
            type: Number,
            default: 0,
            min: 0
        }
    }],
    
    // Financial details
    subtotal: {
        type: Number,
        required: true,
        min: 0
    },
    tax: {
        type: Number,
        default: 0,
        min: 0
    },
    paymentProcessingSurcharge: {
        type: Number,
        default: 0,
        min: 0
    },
    discount: {
        type: Number,
        default: 0,
        min: 0
    },
    total: {
        type: Number,
        required: true,
        min: 0
    },
    currency: {
        type: String,
        default: 'USD',
        uppercase: true
    },
    
    // Payment information
    paymentStatus: {
        type: String,
        enum: ['draft', 'open', 'viewed', 'paid', 'overdue', 'cancelled', 'refunded'],
        default: 'open'
    },
    paymentMethod: {
        type: String,
        enum: ['stripe', 'paypal', 'bank_transfer', 'cash', 'other', null],
        default: null
    },
    
    // Dates
    issueDate: {
        type: Date,
        default: Date.now
    },
    dueDate: {
        type: Date,
        default: function() {
            // Default due date is 30 days from now
            const dueDate = new Date();
            dueDate.setDate(dueDate.getDate() + 30);
            return dueDate;
        }
    },
    paidDate: {
        type: Date
    },
    
    // Payment gateway references
    stripePaymentIntentId: {
        type: String
    },
    stripeInvoiceId: {
        type: String
    },
    paypalOrderId: {
        type: String
    },
    paypalPaymentId: {
        type: String
    },
    
    // Billing address
    billingAddress: {
        street: String,
        city: String,
        state: String,
        postalCode: String,
        country: String
    },
    
    // Notes and metadata
    notes: {
        type: String
    },
    terms: {
        type: String,
        default: 'Payment due upon receipt'
    },
    
    // Related ticket (if applicable)
    ticketId: {
        type: String,
        index: true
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
invoiceSchema.index({ customerId: 1, paymentStatus: 1 });
invoiceSchema.index({ paymentStatus: 1 });
invoiceSchema.index({ dueDate: 1 });
invoiceSchema.index({ createdAt: -1 });
invoiceSchema.index({ invoiceNumber: 1 });

// Pre-save middleware to calculate totals
invoiceSchema.pre('save', async function() {
    // Calculate line item totals
    this.items.forEach(item => {
        item.amount = item.quantity * item.unitPrice;
        item.taxAmount = item.amount * (item.taxRate / 100);
    });
    
    // Calculate subtotal (sum of all item amounts)
    this.subtotal = this.items.reduce((sum, item) => sum + item.amount, 0);
    
    // Calculate total tax
    this.tax = this.items.reduce((sum, item) => sum + item.taxAmount, 0);
    
    // Calculate payment processing surcharge (3% of subtotal + tax)
    this.paymentProcessingSurcharge = (this.subtotal + this.tax) * 0.03;
    
    // Calculate total (subtotal + tax + paymentProcessingSurcharge - discount)
    this.total = this.subtotal + this.tax + this.paymentProcessingSurcharge - this.discount;
    
    // Ensure total is not negative
    if (this.total < 0) this.total = 0;
    
    // Update timestamp
    this.updatedAt = new Date();
});

// Static methods
invoiceSchema.statics.findByInvoiceId = function(invoiceId) {
    return this.findOne({ invoiceId });
};

invoiceSchema.statics.findByInvoiceNumber = function(invoiceNumber) {
    return this.findOne({ invoiceNumber });
};

invoiceSchema.statics.findByCustomerId = function(customerId, status = null) {
    const query = { customerId };
    if (status) query.paymentStatus = status;
    return this.find(query).sort({ createdAt: -1 });
};

invoiceSchema.statics.findOverdueInvoices = function() {
    const now = new Date();
    return this.find({
        paymentStatus: { $in: ['open', 'viewed'] },
        dueDate: { $lt: now }
    });
};

invoiceSchema.statics.generateInvoiceNumber = async function() {
    const year = new Date().getFullYear();
    const month = (new Date().getMonth() + 1).toString().padStart(2, '0');
    
    // Find the last invoice for this year/month
    const lastInvoice = await this.findOne({
        invoiceNumber: new RegExp(`^INV-${year}${month}-`)
    }).sort({ invoiceNumber: -1 });
    
    let sequence = 1;
    if (lastInvoice) {
        const lastNumber = lastInvoice.invoiceNumber.split('-').pop();
        sequence = parseInt(lastNumber, 10) + 1;
    }
    
    return `INV-${year}${month}-${sequence.toString().padStart(4, '0')}`;
};

// Instance methods
invoiceSchema.methods.markAsPaid = function(paymentMethod, paymentDate = new Date()) {
    this.paymentStatus = 'paid';
    this.paymentMethod = paymentMethod;
    this.paidDate = paymentDate;
    this.updatedAt = new Date();
    return this.save();
};

invoiceSchema.methods.markAsOpen = function() {
    this.paymentStatus = 'open';
    this.updatedAt = new Date();
    return this.save();
};

invoiceSchema.methods.addPayment = function(paymentData) {
    // This would typically create a related Payment document
    this.paymentStatus = 'paid';
    this.paymentMethod = paymentData.method;
    this.paidDate = new Date();
    
    // Store payment gateway references
    if (paymentData.stripePaymentIntentId) {
        this.stripePaymentIntentId = paymentData.stripePaymentIntentId;
    }
    if (paymentData.paypalOrderId) {
        this.paypalOrderId = paymentData.paypalOrderId;
    }
    
    this.updatedAt = new Date();
    return this.save();
};

invoiceSchema.methods.isOverdue = function() {
    if (this.paymentStatus === 'paid' || this.paymentStatus === 'cancelled') {
        return false;
    }
    return this.dueDate < new Date();
};

invoiceSchema.methods.getDaysOverdue = function() {
    if (!this.isOverdue()) return 0;
    const now = new Date();
    const diffTime = Math.abs(now - this.dueDate);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

// Virtual for formatted amounts
invoiceSchema.virtual('formattedTotal').get(function() {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: this.currency
    }).format(this.total);
});

invoiceSchema.virtual('formattedSubtotal').get(function() {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: this.currency
    }).format(this.subtotal);
});

invoiceSchema.virtual('formattedTax').get(function() {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: this.currency
    }).format(this.tax);
});

const Invoice = mongoose.model('Invoice', invoiceSchema);

module.exports = Invoice;
