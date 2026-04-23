// Payment model for tracking payment transactions
const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
    // Payment identification
    paymentId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    
    // Related invoice
    invoiceId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Invoice',
        required: true,
        index: true
    },
    invoiceNumber: {
        type: String,
        required: true,
        index: true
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
    
    // Payment details
    amount: {
        type: Number,
        required: true,
        min: 0
    },
    currency: {
        type: String,
        default: 'USD',
        uppercase: true
    },
    paymentMethod: {
        type: String,
        enum: ['stripe', 'paypal', 'bank_transfer', 'cash', 'other'],
        required: true
    },
    
    // Payment status
    status: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'failed', 'refunded', 'cancelled'],
        default: 'pending'
    },
    
    // Payment gateway references
    gateway: {
        type: String,
        enum: ['stripe', 'paypal', 'manual', 'other'],
        required: true
    },
    gatewayTransactionId: {
        type: String,
        index: true
    },
    gatewayPaymentId: {
        type: String,
        index: true
    },
    
    // Stripe specific fields
    stripePaymentIntentId: {
        type: String
    },
    stripeCustomerId: {
        type: String
    },
    stripeChargeId: {
        type: String
    },
    
    // PayPal specific fields
    paypalOrderId: {
        type: String
    },
    paypalPaymentId: {
        type: String
    },
    paypalPayerId: {
        type: String
    },
    
    // Bank transfer details
    bankReference: {
        type: String
    },
    bankName: {
        type: String
    },
    accountLast4: {
        type: String
    },
    
    // Payment metadata
    description: {
        type: String
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    
    // Fees and charges
    gatewayFee: {
        type: Number,
        default: 0,
        min: 0
    },
    netAmount: {
        type: Number,
        min: 0
    },
    
    // Refund information
    refundedAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    refundReason: {
        type: String
    },
    
    // Dates
    paymentDate: {
        type: Date,
        required: true,
        default: Date.now
    },
    processedDate: {
        type: Date
    },
    completedDate: {
        type: Date
    },
    refundDate: {
        type: Date
    },
    
    // Error information
    errorCode: {
        type: String
    },
    errorMessage: {
        type: String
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
paymentSchema.index({ customerId: 1, status: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ paymentDate: -1 });
paymentSchema.index({ gateway: 1, gatewayTransactionId: 1 });
paymentSchema.index({ invoiceId: 1 });

// Pre-save middleware
paymentSchema.pre('save', function() {
    // Calculate net amount (amount - gateway fee)
    this.netAmount = this.amount - this.gatewayFee;
    if (this.netAmount < 0) this.netAmount = 0;
    
    // Update timestamp
    this.updatedAt = new Date();
});

// Static methods
paymentSchema.statics.findByPaymentId = function(paymentId) {
    return this.findOne({ paymentId });
};

paymentSchema.statics.findByGatewayTransactionId = function(gateway, transactionId) {
    return this.findOne({ gateway, gatewayTransactionId: transactionId });
};

paymentSchema.statics.findByCustomerId = function(customerId, status = null) {
    const query = { customerId };
    if (status) query.status = status;
    return this.find(query).sort({ paymentDate: -1 });
};

paymentSchema.statics.findByInvoiceId = function(invoiceId) {
    return this.find({ invoiceId }).sort({ paymentDate: -1 });
};

paymentSchema.statics.findCompletedPayments = function(startDate, endDate) {
    const query = { status: 'completed' };
    
    if (startDate || endDate) {
        query.paymentDate = {};
        if (startDate) query.paymentDate.$gte = startDate;
        if (endDate) query.paymentDate.$lte = endDate;
    }
    
    return this.find(query).sort({ paymentDate: -1 });
};

paymentSchema.statics.calculateRevenue = async function(startDate, endDate) {
    const matchStage = { status: 'completed' };
    
    if (startDate || endDate) {
        matchStage.paymentDate = {};
        if (startDate) matchStage.paymentDate.$gte = startDate;
        if (endDate) matchStage.paymentDate.$lte = endDate;
    }
    
    const result = await this.aggregate([
        { $match: matchStage },
        {
            $group: {
                _id: null,
                totalRevenue: { $sum: '$amount' },
                totalFees: { $sum: '$gatewayFee' },
                netRevenue: { $sum: '$netAmount' },
                count: { $sum: 1 }
            }
        }
    ]);
    
    return result[0] || { totalRevenue: 0, totalFees: 0, netRevenue: 0, count: 0 };
};

// Instance methods
paymentSchema.methods.markAsCompleted = function(completionData = {}) {
    this.status = 'completed';
    this.completedDate = new Date();
    
    // Store gateway-specific data
    if (completionData.gatewayTransactionId) {
        this.gatewayTransactionId = completionData.gatewayTransactionId;
    }
    if (completionData.stripePaymentIntentId) {
        this.stripePaymentIntentId = completionData.stripePaymentIntentId;
    }
    if (completionData.stripeChargeId) {
        this.stripeChargeId = completionData.stripeChargeId;
    }
    if (completionData.paypalPaymentId) {
        this.paypalPaymentId = completionData.paypalPaymentId;
    }
    if (completionData.paypalPayerId) {
        this.paypalPayerId = completionData.paypalPayerId;
    }
    
    this.updatedAt = new Date();
    return this.save();
};

paymentSchema.methods.markAsFailed = function(errorCode = null, errorMessage = null) {
    this.status = 'failed';
    this.errorCode = errorCode;
    this.errorMessage = errorMessage;
    this.updatedAt = new Date();
    return this.save();
};

paymentSchema.methods.markAsProcessing = function() {
    this.status = 'processing';
    this.processedDate = new Date();
    this.updatedAt = new Date();
    return this.save();
};

paymentSchema.methods.refund = function(amount, reason = null) {
    if (amount > this.amount - this.refundedAmount) {
        throw new Error('Refund amount exceeds available amount');
    }
    
    this.refundedAmount += amount;
    this.refundReason = reason;
    this.refundDate = new Date();
    
    // Update status if fully refunded
    if (this.refundedAmount >= this.amount) {
        this.status = 'refunded';
    }
    
    this.updatedAt = new Date();
    return this.save();
};

paymentSchema.methods.isRefundable = function() {
    return this.status === 'completed' && this.refundedAmount < this.amount;
};

paymentSchema.methods.getRefundableAmount = function() {
    return this.amount - this.refundedAmount;
};

// Virtual for formatted amounts
paymentSchema.virtual('formattedAmount').get(function() {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: this.currency
    }).format(this.amount);
});

paymentSchema.virtual('formattedNetAmount').get(function() {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: this.currency
    }).format(this.netAmount);
});

paymentSchema.virtual('formattedGatewayFee').get(function() {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: this.currency
    }).format(this.gatewayFee);
});

// Virtual for payment method display
paymentSchema.virtual('paymentMethodDisplay').get(function() {
    const methodMap = {
        'stripe': 'Credit Card (Stripe)',
        'paypal': 'PayPal',
        'bank_transfer': 'Bank Transfer',
        'cash': 'Cash',
        'other': 'Other'
    };
    return methodMap[this.paymentMethod] || this.paymentMethod;
});

// Virtual for status display
paymentSchema.virtual('statusDisplay').get(function() {
    const statusMap = {
        'pending': 'Pending',
        'processing': 'Processing',
        'completed': 'Completed',
        'failed': 'Failed',
        'refunded': 'Refunded',
        'cancelled': 'Cancelled'
    };
    return statusMap[this.status] || this.status;
});

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = Payment;
