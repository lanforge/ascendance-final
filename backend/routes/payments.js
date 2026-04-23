// Payment routes for web platform
const express = require('express');
const router = express.Router();
// Stripe removed - using PayPal only
// const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const { verifyToken, requireAdmin } = require('../middleware/auth');

// Import Discord client
const { client } = require('../discord/bot');

// Setup Resend
const { Resend } = require('resend');
const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * @route   GET /api/payments
 * @desc    Get payments (users see their own, admin sees all)
 * @access  Private
 */
router.get('/', verifyToken, async (req, res) => {
    try {
        const { status, limit = 50, page = 1 } = req.query;
        const skip = (page - 1) * limit;
        
        // Build query based on user role
        let query = {};
        
        if (req.userRole === 'admin') {
            // Admin can see all payments
            if (status) query.status = status;
        } else {
            // Regular users can only see their own payments
            query.userId = req.userId;
            if (status) query.status = status;
        }
        
        // Get payments with pagination
        const payments = await Payment.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .populate('userId', 'username email firstName lastName')
            .populate('invoiceId', 'invoiceNumber amount description');
        
        // Get total count for pagination
        const total = await Payment.countDocuments(query);
        
        res.json({
            success: true,
            payments,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(total / limit)
            }
        });
        
    } catch (error) {
        console.error('Get payments error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching payments',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/payments/:id
 * @desc    Get payment by ID
 * @access  Private (Owner or Admin)
 */
router.get('/:id', verifyToken, async (req, res) => {
    try {
        const payment = await Payment.findById(req.params.id)
            .populate('userId', 'username email firstName lastName')
            .populate('invoiceId', 'invoiceNumber amount description');
        
        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found'
            });
        }
        
        // Check permissions
        const isOwner = payment.userId && payment.userId._id.toString() === req.userId;
        const isAdmin = req.userRole === 'admin';
        
        if (!isOwner && !isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own payments.'
            });
        }
        
        res.json({
            success: true,
            payment
        });
        
    } catch (error) {
        console.error('Get payment error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching payment',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/payments
 * @desc    Create a new payment (Public for PayPal checkout, Private for admin)
 * @access  Public/Private
 */
router.post('/', async (req, res) => {
    try {
        const { 
            invoiceId, 
            amount, 
            paymentMethod, 
            transactionId,
            paymentStatus,
            paypalOrderId,
            payerEmail,
            payerName
        } = req.body;
        
        if (!invoiceId || !amount || !paymentMethod) {
            return res.status(400).json({
                success: false,
                message: 'Invoice ID, amount, and payment method are required'
            });
        }
        
        // Check if invoice exists
        const invoice = await Invoice.findById(invoiceId);
        
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Invoice not found'
            });
        }
        
        // Check if invoice is already paid
        if (invoice.paymentStatus === 'paid') {
            return res.status(400).json({
                success: false,
                message: 'Invoice is already paid'
            });
        }
        
        // Generate payment ID
        const paymentId = `PAY-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
        
        // Create payment record
        const payment = new Payment({
            paymentId,
            invoiceId,
            invoiceNumber: invoice.invoiceNumber,
            customerId: invoice.customerId,
            customerEmail: payerEmail || invoice.customerEmail,
            customerName: payerName || invoice.customerName,
            amount,
            currency: invoice.currency || 'USD',
            paymentMethod,
            gateway: 'paypal',
            gatewayTransactionId: transactionId || paypalOrderId,
            paypalOrderId: paypalOrderId,
            status: paymentStatus === 'completed' ? 'completed' : 'pending',
            paymentDate: paymentStatus === 'completed' ? new Date() : null,
            completedDate: paymentStatus === 'completed' ? new Date() : null,
            description: `Payment for invoice ${invoice.invoiceNumber}: ${invoice.title}`,
            metadata: {
                paypalOrderId: paypalOrderId,
                payerEmail: payerEmail,
                payerName: payerName
            }
        });
        
        await payment.save();
        
        // Update invoice status if payment is completed
        if (paymentStatus === 'completed') {
            invoice.paymentStatus = 'paid';
            invoice.paidDate = new Date();
            invoice.paypalOrderId = paypalOrderId;
            invoice.paymentMethod = 'paypal';
            await invoice.save();
            
            // Send Discord notification
            await sendInvoicePaidNotification(invoice, 'PayPal');

            // Send confirmation email via Resend
            try {
                const recipientEmail = payerEmail || invoice.customerEmail;
                console.log(`[Resend] Attempting to send receipt to: ${recipientEmail}`);
                
                if (recipientEmail && process.env.RESEND_API_KEY) {
                    const emailResponse = await resend.emails.send({
                        from: 'Ascendance <billing@lanforge.co>',
                        to: recipientEmail,
                        subject: `Payment Receipt: Invoice #${invoice.invoiceNumber}`,
                        html: `
                            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0f172a; padding: 20px; border-radius: 8px; color: #f8fafc;">
                                <div style="text-align: center; margin-bottom: 30px;">
                                    <img src="https://ascendance.gg/logo.png" alt="Ascendance Logo" style="height: 50px; object-fit: contain;">
                                </div>
                                <div style="background-color: #1e293b; padding: 30px; border-radius: 8px; border: 1px solid #334155;">
                                    <h2 style="color: #10b981; margin-top: 0; text-align: center;">✅ Payment Successful</h2>
                                    <p style="color: #cbd5e1; font-size: 16px;">Hello ${invoice.discordUsername || invoice.customerName.replace(' Discord', '')},</p>
                                    <p style="color: #cbd5e1; font-size: 16px;">Thank you for your payment. This email serves as your official receipt for Invoice #${invoice.invoiceNumber}.</p>
                                    
                                    <div style="background-color: #0f172a; padding: 20px; border-radius: 6px; margin: 25px 0;">
                                        <div style="display: flex; justify-content: space-between; margin-bottom: 10px; border-bottom: 1px solid #334155; padding-bottom: 10px;">
                                            <span style="color: #94a3b8;">Amount Paid:</span>
                                            <span style="color: #f8fafc; font-weight: bold;">$${invoice.total.toFixed(2)} USD</span>
                                        </div>
                                        <div style="display: flex; justify-content: space-between; margin-bottom: 10px; border-bottom: 1px solid #334155; padding-bottom: 10px;">
                                            <span style="color: #94a3b8;">Date:</span>
                                            <span style="color: #f8fafc;">${new Date().toLocaleDateString()}</span>
                                        </div>
                                        <div style="display: flex; justify-content: space-between;">
                                            <span style="color: #94a3b8;">Payment Method:</span>
                                            <span style="color: #f8fafc;">PayPal</span>
                                        </div>
                                    </div>
                                    
                                    <p style="color: #94a3b8; font-size: 14px; text-align: center; margin-top: 30px;">
                                        If you have any questions regarding this transaction, please reach out to our support team via Discord.
                                    </p>
                                </div>
                                <div style="text-align: center; margin-top: 20px; color: #64748b; font-size: 12px;">
                                    &copy; ${new Date().getFullYear()} Ascendance PC Support. All rights reserved.
                                </div>
                            </div>
                        `
                    });
                    
                    if (emailResponse.error) {
                        console.error('[Resend] Error from API:', emailResponse.error);
                    } else {
                        console.log(`✅ [Resend] Successfully sent payment confirmation email to ${recipientEmail}. ID: ${emailResponse.data?.id}`);
                    }
                } else {
                    console.log(`[Resend] Skipped sending email. Missing recipientEmail (${recipientEmail}) or API key (${!!process.env.RESEND_API_KEY})`);
                }
            } catch (emailError) {
                console.error('[Resend] Exception thrown while sending confirmation email:', emailError);
            }
        }
        
        res.status(201).json({
            success: true,
            message: 'Payment created successfully',
            payment,
            invoice
        });
        
    } catch (error) {
        console.error('Create payment error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating payment',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/payments/:id/status
 * @desc    Update payment status (Admin only)
 * @access  Private (Admin only)
 */
router.put('/:id/status', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        
        if (!status || !['pending', 'completed', 'failed', 'refunded'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Valid status is required (pending, completed, failed, refunded)'
            });
        }
        
        const payment = await Payment.findById(req.params.id);
        
        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found'
            });
        }
        
        // Update payment
        payment.status = status;
        
        if (status === 'completed') {
            payment.completedAt = new Date();
            
            // Update associated invoice
            const invoice = await Invoice.findById(payment.invoiceId);
            if (invoice) {
                invoice.status = 'paid';
                invoice.paidAt = new Date();
                await invoice.save();
            }
        } else if (status === 'refunded') {
            payment.refundedAt = new Date();
            
            // Update associated invoice
            const invoice = await Invoice.findById(payment.invoiceId);
            if (invoice) {
                invoice.status = 'cancelled';
                await invoice.save();
            }
        }
        
        await payment.save();
        
        // Populate data
        await payment.populate('userId', 'username email firstName lastName');
        await payment.populate('invoiceId', 'invoiceNumber amount description');
        
        res.json({
            success: true,
            message: `Payment status updated to ${status}`,
            payment
        });
        
    } catch (error) {
        console.error('Update payment status error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating payment status',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/payments/stats/overview
 * @desc    Get payment statistics overview
 * @access  Private (Admin only)
 */
router.get('/stats/overview', verifyToken, requireAdmin, async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        // Get statistics
        const [
            totalPayments,
            completedPayments,
            totalRevenue,
            paymentsLast30Days,
            revenueLast30Days,
            paymentsByMethod
        ] = await Promise.all([
            Payment.countDocuments(),
            Payment.countDocuments({ status: 'completed' }),
            Payment.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Payment.countDocuments({ 
                status: 'completed',
                completedAt: { $gte: thirtyDaysAgo }
            }),
            Payment.aggregate([
                { 
                    $match: { 
                        status: 'completed',
                        completedAt: { $gte: thirtyDaysAgo }
                    } 
                },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Payment.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: '$paymentMethod', count: { $sum: 1 }, total: { $sum: '$amount' } } },
                { $sort: { total: -1 } }
            ])
        ]);
        
        res.json({
            success: true,
            stats: {
                total: totalPayments,
                completed: completedPayments,
                totalRevenue: totalRevenue[0]?.total || 0,
                last30Days: {
                    payments: paymentsLast30Days,
                    revenue: revenueLast30Days[0]?.total || 0
                },
                byMethod: paymentsByMethod,
                successRate: totalPayments > 0 ? (completedPayments / totalPayments) * 100 : 0
            }
        });
        
    } catch (error) {
        console.error('Get payment stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching payment statistics',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/payments/stripe/create-payment-intent
 * @desc    Create Stripe payment intent for invoice
 * @access  Public (for invoice checkout)
 */
router.post('/stripe/create-payment-intent', async (req, res) => {
    return res.status(501).json({
        success: false,
        message: 'Stripe payment processing is currently disabled. Please use PayPal instead.'
    });
});

/**
 * @route   POST /api/payments/stripe/webhook
 * @desc    Stripe webhook for payment events
 * @access  Public (Stripe calls this)
 */
router.post('/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    return res.status(501).json({
        success: false,
        message: 'Stripe webhook endpoint is disabled. Stripe payment processing is not available.'
    });
});

// Helper function to handle successful payment intent
async function handlePaymentIntentSucceeded(paymentIntent) {
    try {
        const { invoiceNumber, invoiceId } = paymentIntent.metadata;
        
        // Find invoice
        const invoice = await Invoice.findById(invoiceId);
        
        if (!invoice) {
            console.error(`Invoice not found for ID: ${invoiceId}`);
            return;
        }
        
        // Update invoice status
        invoice.paymentStatus = 'paid';
        invoice.paidDate = new Date();
        invoice.stripePaymentIntentId = paymentIntent.id;
        await invoice.save();
        
        // Create payment record with all required fields
        const payment = new Payment({
            paymentId: `PAY-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
            invoiceId: invoice._id,
            invoiceNumber: invoice.invoiceNumber,
            customerId: invoice.customerId,
            customerEmail: invoice.customerEmail,
            customerName: invoice.customerName,
            amount: paymentIntent.amount / 100, // Convert from cents
            currency: invoice.currency || 'USD',
            paymentMethod: 'stripe',
            gateway: 'stripe',
            gatewayTransactionId: paymentIntent.id,
            stripePaymentIntentId: paymentIntent.id,
            stripeCustomerId: paymentIntent.customer,
            stripeChargeId: paymentIntent.latest_charge,
            status: 'completed',
            paymentDate: new Date(),
            completedDate: new Date(),
            description: `Payment for invoice ${invoice.invoiceNumber}: ${invoice.title}`,
            metadata: {
                stripePaymentMethod: paymentIntent.payment_method_types?.[0] || 'card',
                invoiceTitle: invoice.title,
                invoiceDescription: invoice.description
            }
        });
        
        await payment.save();
        
        console.log(`✅ Payment succeeded for invoice ${invoiceNumber}: $${payment.amount}`);
        
        // Send Discord notification if invoice is associated with a ticket
        await sendInvoicePaidNotification(invoice);
        
    } catch (error) {
        console.error('Error handling payment intent succeeded:', error);
    }
}

// Helper function to handle failed payment intent
async function handlePaymentIntentFailed(paymentIntent) {
    try {
        const { invoiceNumber, invoiceId } = paymentIntent.metadata;
        
        // Find invoice
        const invoice = await Invoice.findById(invoiceId);
        
        if (!invoice) {
            console.error(`Invoice not found for ID: ${invoiceId}`);
            return;
        }
        
        // Create failed payment record
        const payment = new Payment({
            paymentId: `PAY-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
            invoiceId: invoice._id,
            amount: paymentIntent.amount / 100,
            paymentMethod: 'stripe',
            transactionId: paymentIntent.id,
            status: 'failed',
            metadata: {
                stripeError: paymentIntent.last_payment_error?.message,
                stripeDeclineCode: paymentIntent.last_payment_error?.decline_code
            }
        });
        
        await payment.save();
        
        console.log(`❌ Payment failed for invoice ${invoiceNumber}: ${paymentIntent.last_payment_error?.message}`);
        
    } catch (error) {
        console.error('Error handling payment intent failed:', error);
    }
}

// Helper function to handle successful charge
async function handleChargeSucceeded(charge) {
    // Additional charge handling if needed
    console.log(`Charge ${charge.id} succeeded for ${charge.amount / 100} ${charge.currency}`);
}

// Helper function to handle refunded charge
async function handleChargeRefunded(charge) {
    try {
        // Find payment by charge ID
        const payment = await Payment.findOne({ 
            'metadata.stripeChargeId': charge.id 
        });
        
        if (payment) {
            payment.status = 'refunded';
            payment.refundedAt = new Date();
            await payment.save();
            
            // Update invoice status
            const invoice = await Invoice.findById(payment.invoiceId);
            if (invoice) {
                invoice.paymentStatus = 'refunded';
                await invoice.save();
            }
            
            console.log(`🔄 Payment refunded: ${payment.paymentId}`);
        }
    } catch (error) {
        console.error('Error handling charge refunded:', error);
    }
}

/**
 * @route   GET /api/payments/stripe/config
 * @desc    Get Stripe public key for frontend
 * @access  Public
 */
router.get('/stripe/config', (req, res) => {
    return res.status(501).json({
        success: false,
        message: 'Stripe is disabled. Please use PayPal for payments.'
    });
});

/**
 * @route   POST /api/payments/stripe/confirm-payment
 * @desc    Confirm payment and update invoice status
 * @access  Public
 */
router.post('/stripe/confirm-payment', async (req, res) => {
    return res.status(501).json({
        success: false,
        message: 'Stripe payment confirmation is disabled. Please use PayPal for payments.'
    });
});

/**
 * Send Discord notification when invoice is paid
 * @param {Object} invoice - The paid invoice
 * @param {string} paymentMethod - Payment method used (e.g., 'Stripe', 'PayPal')
 */
async function sendInvoicePaidNotification(invoice, paymentMethod = 'Stripe') {
    try {
        // Check if invoice has a ticketId
        if (!invoice.ticketId) {
            console.log('Invoice not associated with a ticket, skipping Discord notification');
            return;
        }
        
        // Find the ticket
        const ticket = await Ticket.findByTicketId(invoice.ticketId);
        if (!ticket) {
            console.log(`Ticket not found for ticketId: ${invoice.ticketId}`);
            return;
        }
        
        // Check if Discord client is available
        if (!client || !client.isReady()) {
            console.log('Discord client not ready, skipping notification');
            return;
        }
        
        // Get the channel
        const channel = await client.channels.fetch(ticket.channelId);
        if (!channel) {
            console.log(`Discord channel not found: ${ticket.channelId}`);
            return;
        }
        
        // Format currency
        const formattedAmount = new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: invoice.currency || 'USD'
        }).format(invoice.total);
        
        // Create embed similar to claim message
        const { EmbedBuilder } = require('discord.js');
        const embed = new EmbedBuilder()
            .setColor(0x00ff00) // Green for success
            .setTitle('💰 Invoice Paid')
            .setDescription(`Invoice **${invoice.invoiceNumber}** has been paid successfully!`)
            .addFields(
                { name: 'Amount', value: formattedAmount, inline: true },
                { name: 'Payment Method', value: paymentMethod, inline: true },
                { name: 'Status', value: '✅ Paid', inline: true },
                { name: 'Invoice', value: invoice.title || 'Service Invoice', inline: false },
                { name: 'Paid Date', value: `<t:${Math.floor(invoice.paidDate.getTime() / 1000)}:F>`, inline: false }
            )
            .setTimestamp();
        
        // Send the message to the ticket channel
        await channel.send({ 
            content: `🎉 **Payment Received!** <@${ticket.discordUserId}> your invoice has been paid.`,
            embeds: [embed] 
        });
        
        console.log(`✅ Sent Discord notification for paid invoice ${invoice.invoiceNumber} to ticket channel ${ticket.channelId}`);
        
    } catch (error) {
        console.error('Error sending Discord notification for paid invoice:', error);
        // Don't throw error - payment should still succeed even if notification fails
    }
}


module.exports = router;
