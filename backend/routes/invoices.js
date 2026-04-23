// Invoice routes for web platform
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Invoice = require('../models/Invoice');
const User = require('../models/User');
const { verifyToken, requireAdmin, requireSupport } = require('../middleware/auth');

/**
 * @route   GET /api/invoices
 * @desc    Get invoices (users see their own, admin/support sees all)
 * @access  Private
 */
router.get('/', verifyToken, async (req, res) => {
    try {
        const { status, limit = 50, page = 1, ticketId } = req.query;
        const skip = (page - 1) * limit;
        
        // Build query based on user role
        let query = {};
        
        if (req.userRole === 'admin' || req.userRole === 'support' || req.userRole === 'service_provider') {
            // Admin and support can see all invoices
            if (status) query.paymentStatus = status;
        } else {
            // Regular users can only see their own invoices
            query.customerId = req.userId;
            if (status) query.paymentStatus = status;
        }
        
        // Filter by ticketId if provided
        if (ticketId) {
            query.ticketId = ticketId;
        }
        
        // Get invoices with pagination
        const invoices = await Invoice.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .populate('customerId', 'username email firstName lastName');
        
        // Get total count for pagination
        const total = await Invoice.countDocuments(query);
        
        res.json({
            success: true,
            invoices,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(total / limit)
            }
        });
        
    } catch (error) {
        console.error('Get invoices error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching invoices',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});


/**
 * @route   POST /api/invoices
 * @desc    Create a new invoice (Admin/Support)
 * @access  Private (Admin/Support)
 */
router.post('/', verifyToken, requireSupport, async (req, res) => {
    try {
        const { 
            customerId, 
            customerEmail, 
            customerName, 
            title, 
            description, 
            items, 
            issueDate, 
            dueDate, 
            currency, 
            discount, 
            paymentStatus, 
            notes, 
            terms,
            ticketId,
            discordUserId,
            discordUsername
        } = req.body;
        
        if (!customerName || !title) {
            return res.status(400).json({
                success: false,
                message: 'Customer name and title are required'
            });
        }
        
        let user;
        
        // If customerId is provided, use existing user
        if (customerId) {
            user = await User.findById(customerId);
            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: 'User not found'
                });
            }
        } else if (discordUserId) {
            // Try to find existing user by Discord ID
            user = await User.findByDiscordId(discordUserId);
            
            if (!user && customerEmail) {
                // Try to find by email
                user = await User.findByEmail(customerEmail);
            }
            
            // If still no user found, create a minimal user record for invoice tracking
            if (!user) {
                const username = discordUsername || customerName.toLowerCase().replace(/\s+/g, '');
                const email = customerEmail || `${username}@discord.temp`;
                
                user = new User({
                    email: email,
                    username: username,
                    firstName: customerName.split(' ')[0] || customerName,
                    lastName: customerName.split(' ').slice(1).join(' ') || '',
                    password: Math.random().toString(36).slice(-8),
                    role: 'customer', // Use valid role
                    isActive: true,
                    isVerified: false,
                    emailVerified: false,
                    discordId: discordUserId,
                    discordUsername: discordUsername
                });
                
                await user.save();
            }
        } else if (customerEmail) {
            // Try to find existing user by email
            user = await User.findByEmail(customerEmail);
            
            if (!user) {
                const username = customerEmail.split('@')[0].toLowerCase();
                
                user = new User({
                    email: customerEmail,
                    username: username,
                    firstName: customerName.split(' ')[0] || customerName,
                    lastName: customerName.split(' ').slice(1).join(' ') || '',
                    password: Math.random().toString(36).slice(-8),
                    role: 'customer', // Use valid role
                    isActive: true,
                    isVerified: false,
                    emailVerified: false
                });
                
                await user.save();
            }
        } else {
            // No customerId, discordUserId, or email - create minimal user record
            const username = customerName.toLowerCase().replace(/\s+/g, '_') + '_' + Date.now();
            const email = `${username}@invoice.temp`;
            
            user = new User({
                email: email,
                username: username,
                firstName: customerName.split(' ')[0] || customerName,
                lastName: customerName.split(' ').slice(1).join(' ') || '',
                password: Math.random().toString(36).slice(-8),
                role: 'customer', // Use valid role
                isActive: true,
                isVerified: false,
                emailVerified: false
            });
            
            await user.save();
        }
        
        // Generate invoice number and ID
        const invoiceNumber = await Invoice.generateInvoiceNumber();
        const invoiceId = `inv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        // Calculate item amounts, subtotal, tax, and total
        const calculatedItems = (items || []).map(item => {
            const amount = item.quantity * item.unitPrice;
            const taxAmount = amount * (item.taxRate || 0) / 100;
            return {
                ...item,
                amount: amount,
                taxAmount: taxAmount
            };
        });
        
        const subtotal = calculatedItems.reduce((sum, item) => sum + item.amount, 0);
        const tax = calculatedItems.reduce((sum, item) => sum + item.taxAmount, 0);
        
        // Calculate total (payment processing surcharge will be added automatically by model)
        const total = subtotal + tax - (discount || 0);
        // Note: paymentProcessingSurcharge will be calculated automatically by the model's pre-save middleware
        
        // Create invoice
        const invoice = new Invoice({
            invoiceId,
            invoiceNumber,
            customerId: user._id,
            customerEmail: customerEmail || user.email || `${customerName.toLowerCase().replace(/\s/g, '')}@invoice.temp`,
            customerName: customerName,
            discordUserId: discordUserId,
            discordUsername: discordUsername,
            title,
            description: description || '',
            items: calculatedItems,
            subtotal,
            tax,
            discount: discount || 0,
            total,
            currency: currency || 'USD',
            paymentStatus: paymentStatus || 'open',
            issueDate: issueDate ? new Date(issueDate) : new Date(),
            dueDate: dueDate ? new Date(dueDate) : new Date(), // Set to same day as issue
            notes: notes || '',
            terms: terms || 'Payment due upon receipt',
            ticketId: ticketId || undefined,
            discordUserId: discordUserId || undefined,
            discordUsername: discordUsername || undefined
        });
        
        await invoice.save();
        
        // Populate customer data
        await invoice.populate('customerId', 'username email firstName lastName');
        
        // Send Discord notification if ticketId is provided
        if (ticketId) {
            try {
                const Ticket = require('../models/Ticket');
                const ticket = await Ticket.findOne({ ticketId: ticketId });
                
                if (ticket && ticket.channelId) {
                    // Import Discord bot
                    const { client } = require('../discord/bot');
                    
                    // Get the channel
                    const channel = await client.channels.fetch(ticket.channelId);
                    if (!channel) {
                        console.log(`Channel ${ticket.channelId} not found for ticket ${ticketId}`);
                        return;
                    }
                    
                    // Create embed in the same format as automatic ticket invoices
                    const { EmbedBuilder } = require('discord.js');
                    const invoiceEmbed = new EmbedBuilder()
                        .setColor(0x00ff00)
                        .setTitle('💰 Invoice Created')
                        .setDescription(`An invoice has been created for this service.`)
                        .addFields(
                            { name: 'Invoice Number', value: invoiceNumber, inline: true },
                            { name: 'Amount Due', value: `$${total.toFixed(2)}`, inline: true },
                            { name: 'Payment Link', value: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/invoice?invoice=${invoiceNumber}`, inline: false }
                        )
                        .setFooter({ text: 'Please pay the invoice to proceed with the service' })
                        .setTimestamp();
                    
                    // Send the embed to the ticket channel
                    await channel.send({ embeds: [invoiceEmbed] });
                    
                    console.log(`Invoice notification sent to Discord channel ${ticket.channelId}`);
                }
            } catch (discordError) {
                console.error('Error sending Discord notification:', discordError);
                // Don't fail the invoice creation if Discord notification fails
            }
        }
        
        res.status(201).json({
            success: true,
            message: 'Invoice created successfully',
            invoice
        });
        
    } catch (error) {
        console.error('Create invoice error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating invoice',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/invoices/:id/status
 * @desc    Update invoice status
 * @access  Private (Admin/Support)
 */
router.put('/:id/status', verifyToken, requireSupport, async (req, res) => {
    try {
        const { paymentStatus } = req.body;
        
        if (!paymentStatus || !['draft', 'open', 'viewed', 'paid', 'overdue', 'cancelled', 'refunded'].includes(paymentStatus)) {
            return res.status(400).json({
                success: false,
                message: 'Valid payment status is required'
            });
        }
        
        const invoice = await Invoice.findById(req.params.id);
        
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Invoice not found'
            });
        }
        
        // Update invoice
        invoice.paymentStatus = paymentStatus;
        
        if (paymentStatus === 'paid') {
            invoice.paidDate = new Date();
        }
        
        await invoice.save();
        
        // Populate customer data
        await invoice.populate('customerId', 'username email firstName lastName');
        
        res.json({
            success: true,
            message: `Invoice payment status updated to ${paymentStatus}`,
            invoice
        });
        
    } catch (error) {
        console.error('Update invoice status error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating invoice status',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/invoices/:id
 * @desc    Update invoice (full update)
 * @access  Private (Admin/Support)
 */
router.put('/:id', verifyToken, requireSupport, async (req, res) => {
    try {
        const {
            title,
            description,
            items,
            subtotal,
            tax,
            discount,
            total,
            currency,
            paymentStatus,
            issueDate,
            dueDate,
            billingAddress,
            notes,
            terms
        } = req.body;
        
        const invoice = await Invoice.findById(req.params.id);
        
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Invoice not found'
            });
        }
        
        // Update allowed fields
        if (title !== undefined) invoice.title = title;
        if (description !== undefined) invoice.description = description;
        if (items !== undefined) invoice.items = items;
        if (subtotal !== undefined) invoice.subtotal = subtotal;
        if (tax !== undefined) invoice.tax = tax;
        if (discount !== undefined) invoice.discount = discount;
        if (total !== undefined) invoice.total = total;
        if (currency !== undefined) invoice.currency = currency;
        if (paymentStatus !== undefined) invoice.paymentStatus = paymentStatus;
        if (issueDate !== undefined) invoice.issueDate = new Date(issueDate);
        if (dueDate !== undefined) invoice.dueDate = new Date(dueDate);
        if (billingAddress !== undefined) invoice.billingAddress = billingAddress;
        if (notes !== undefined) invoice.notes = notes;
        if (terms !== undefined) invoice.terms = terms;
        
        // If payment status changed to paid, set paid date
        if (paymentStatus === 'paid' && invoice.paymentStatus !== 'paid') {
            invoice.paidDate = new Date();
        }
        
        await invoice.save();
        
        // Populate customer data
        await invoice.populate('customerId', 'username email firstName lastName');
        
        res.json({
            success: true,
            message: 'Invoice updated successfully',
            invoice
        });
        
    } catch (error) {
        console.error('Update invoice error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating invoice',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   DELETE /api/invoices/:id
 * @desc    Delete invoice
 * @access  Private (Admin only)
 */
router.delete('/:id', verifyToken, requireAdmin, async (req, res) => {
    try {
        const invoice = await Invoice.findById(req.params.id);
        
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Invoice not found'
            });
        }
        
        // Check if invoice has payments
        const Payment = require('../models/Payment');
        const paymentCount = await Payment.countDocuments({ invoiceId: invoice._id });
        
        if (paymentCount > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete invoice with associated payments. Mark as cancelled instead.'
            });
        }
        
        // Delete the invoice
        await invoice.deleteOne();
        
        res.json({
            success: true,
            message: 'Invoice deleted successfully'
        });
        
    } catch (error) {
        console.error('Delete invoice error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error deleting invoice',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/invoices/stats/overview
 * @desc    Get invoice statistics overview
 * @access  Private (Admin/Support)
 */
router.get('/stats/overview', verifyToken, requireSupport, async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        // Get statistics
        const [
            totalInvoices,
            pendingInvoices,
            paidInvoices,
            totalRevenue,
            invoicesLast30Days,
            revenueLast30Days
        ] = await Promise.all([
            Invoice.countDocuments(),
            Invoice.countDocuments({ paymentStatus: 'pending' }),
            Invoice.countDocuments({ paymentStatus: 'paid' }),
            Invoice.aggregate([
                { $match: { paymentStatus: 'paid' } },
                { $group: { _id: null, total: { $sum: '$total' } } }
            ]),
            Invoice.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
            Invoice.aggregate([
                { 
                    $match: { 
                        paymentStatus: 'paid',
                        paidDate: { $gte: thirtyDaysAgo }
                    } 
                },
                { $group: { _id: null, total: { $sum: '$total' } } }
            ])
        ]);
        
        res.json({
            success: true,
            stats: {
                total: totalInvoices,
                pending: pendingInvoices,
                paid: paidInvoices,
                totalRevenue: totalRevenue[0]?.total || 0,
                last30Days: {
                    invoices: invoicesLast30Days,
                    revenue: revenueLast30Days[0]?.total || 0
                },
                conversionRate: totalInvoices > 0 ? (paidInvoices / totalInvoices) * 100 : 0
            }
        });
        
    } catch (error) {
        console.error('Get invoice stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching invoice statistics',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/invoices/:id
 * @desc    Get invoice by ID
 * @access  Private (Owner or Admin) OR Public with invoice number
 */
router.get('/:id', async (req, res) => {
    try {
        let invoice;
        
        // Check if it's an invoice number (starts with INV-)
        if (req.params.id.startsWith('INV-')) {
            invoice = await Invoice.findOne({ invoiceNumber: req.params.id })
                .populate('customerId', 'username email firstName lastName');
        } else if (req.params.id.startsWith('inv_')) {
            // It's a custom invoice ID
            invoice = await Invoice.findOne({ invoiceId: req.params.id })
                .populate('customerId', 'username email firstName lastName');
        } else {
            // It's a MongoDB ID
            invoice = await Invoice.findById(req.params.id)
                .populate('customerId', 'username email firstName lastName');
        }
        
        if (!invoice) {
            return res.status(404).json({
                success: false,
                message: 'Invoice not found'
            });
        }
        
        // If no authorization header, allow public access for checkout
        // but only return limited information
        if (!req.headers.authorization) {
            // Public access - return invoice data for checkout
            const publicInvoice = {
                _id: invoice._id, // Add _id back explicitly to the public payload for the payments endpoint
                invoiceId: invoice.invoiceId,
                invoiceNumber: invoice.invoiceNumber,
                customerName: invoice.customerName,
                customerEmail: invoice.customerEmail,
                title: invoice.title,
                description: invoice.description,
                items: invoice.items,
                subtotal: invoice.subtotal,
                tax: invoice.tax,
                paymentProcessingSurcharge: invoice.paymentProcessingSurcharge,
                discount: invoice.discount,
                total: invoice.total,
                currency: invoice.currency,
                paymentStatus: invoice.paymentStatus,
                issueDate: invoice.issueDate,
                dueDate: invoice.dueDate,
                billingAddress: invoice.billingAddress,
                notes: invoice.notes,
                terms: invoice.terms
            };
            
            return res.json({
                success: true,
                invoice: publicInvoice,
                isPublic: true
            });
        }
        
        // Verify token for private access
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                return res.status(401).json({
                    success: false,
                    message: 'Access denied. No token provided.'
                });
            }
            
            const token = authHeader.split(' ')[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            req.userId = decoded.userId;
            req.userRole = decoded.role;
            
            // Check permissions
            const isOwner = invoice.customerId && invoice.customerId._id.toString() === req.userId;
            const isStaff = req.userRole === 'admin' || req.userRole === 'service_provider';
            
            if (!isOwner && !isStaff) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You can only view your own invoices.'
                });
            }
            
            res.json({
                success: true,
                invoice
            });
            
        } catch (authError) {
            // Token verification failed
            return res.status(401).json({
                success: false,
                message: 'Invalid token'
            });
        }
        
    } catch (error) {
        console.error('Get invoice error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching invoice',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

module.exports = router;
