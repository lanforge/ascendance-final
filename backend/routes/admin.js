// Admin routes for web platform
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const { verifyToken, requireAdmin, requireSupport } = require('../middleware/auth');

/**
 * @route   GET /api/admin/dashboard
 * @desc    Get admin dashboard statistics
 * @access  Private (Admin only)
 */
router.get('/dashboard', verifyToken, requireAdmin, async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        // Get all statistics in parallel
        const [
            totalUsers,
            newUsersLast30Days,
            totalTickets,
            openTickets,
            totalInvoices,
            pendingInvoices,
            totalRevenue,
            revenueLast30Days,
            totalPayments,
            completedPayments
        ] = await Promise.all([
            User.countDocuments(),
            User.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
            Ticket.countDocuments(),
            Ticket.countDocuments({ status: 'open' }),
            Invoice.countDocuments(),
            Invoice.countDocuments({ paymentStatus: 'pending' }),
            Payment.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Payment.aggregate([
                { 
                    $match: { 
                        status: 'completed',
                        completedDate: { $gte: thirtyDaysAgo }
                    } 
                },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Payment.countDocuments(),
            Payment.countDocuments({ status: 'completed' })
        ]);
        
        // Get recent activity
        const recentTickets = await Ticket.find()
            .sort({ createdAt: -1 })
            .limit(10)
            .populate('userId', 'username email');
            
        const recentPayments = await Payment.find()
            .sort({ createdAt: -1 })
            .limit(10)
            .populate('customerId', 'username email')
            .populate('invoiceId', 'invoiceNumber');
        
        res.json({
            success: true,
            stats: {
                users: {
                    total: totalUsers,
                    newLast30Days: newUsersLast30Days,
                    growthRate: totalUsers > 0 ? (newUsersLast30Days / totalUsers) * 100 : 0
                },
                tickets: {
                    total: totalTickets,
                    open: openTickets,
                    resolutionRate: totalTickets > 0 ? ((totalTickets - openTickets) / totalTickets) * 100 : 0
                },
                invoices: {
                    total: totalInvoices,
                    pending: pendingInvoices,
                    conversionRate: totalInvoices > 0 ? ((totalInvoices - pendingInvoices) / totalInvoices) * 100 : 0
                },
                payments: {
                    total: totalPayments,
                    completed: completedPayments,
                    successRate: totalPayments > 0 ? (completedPayments / totalPayments) * 100 : 0,
                    totalRevenue: totalRevenue[0]?.total || 0,
                    revenueLast30Days: revenueLast30Days[0]?.total || 0
                }
            },
            recentActivity: {
                tickets: recentTickets,
                payments: recentPayments
            }
        });
        
    } catch (error) {
        console.error('Get admin dashboard error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching admin dashboard',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/admin/users
 * @desc    Get all users with pagination
 * @access  Private (Admin/Support)
 */
router.get('/users', verifyToken, requireSupport, async (req, res) => {
    try {
        const { role, limit = 50, page = 1, search } = req.query;
        const skip = (page - 1) * limit;
        
        // Build query
        let query = {};
        
        if (role) query.role = role;
        
        if (search) {
            query.$or = [
                { email: { $regex: search, $options: 'i' } },
                { username: { $regex: search, $options: 'i' } },
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } }
            ];
        }
        
        // Get users with pagination
        const users = await User.find(query)
            .select('-password -loginAttempts -lockedUntil')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));
        
        // Get total count for pagination
        const total = await User.countDocuments(query);
        
        res.json({
            success: true,
            users,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(total / limit)
            }
        });
        
    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching users',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/admin/users/discord/:discordId
 * @desc    Get user by Discord ID with detailed information
 * @access  Private (Admin/Support)
 */
router.get('/users/discord/:discordId', verifyToken, requireSupport, async (req, res) => {
    try {
        const user = await User.findOne({ discordId: req.params.discordId })
            .select('-password -loginAttempts -lockedUntil');
        
        // If user exists, fetch all their data
        if (user) {
            // Create an array of valid OR conditions
            const orConditions = [{ userId: user._id }];
            if (user.discordId) {
                orConditions.push({ discordUserId: user.discordId });
                orConditions.push({ discordUsername: user.username });
                orConditions.push({ discordUsername: user.discordUsername });
            } else {
                orConditions.push({ discordUsername: user.username });
            }

            // Get user's tickets, invoices, and payments
            const [tickets, invoices, payments] = await Promise.all([
                Ticket.find({ 
                    $or: orConditions
                }).sort({ createdAt: -1 }).limit(20),
                Invoice.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(20),
                Payment.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(20)
            ]);
            
            return res.json({
                success: true,
                user,
                stats: {
                    tickets: tickets.length,
                    invoices: invoices.length,
                    payments: payments.length,
                    totalSpent: payments.reduce((sum, payment) => sum + payment.amount, 0)
                },
                recentActivity: {
                    tickets,
                    invoices,
                    payments
                }
            });
        }
        
        // If no user found, still fetch tickets by discordUserId
        // This handles Discord users who haven't linked their account
        const tickets = await Ticket.find({ 
            discordUserId: req.params.discordId 
        }).sort({ createdAt: -1 }).limit(20);
        
        res.json({
            success: true,
            user: null,
            stats: {
                tickets: tickets.length,
                invoices: 0,
                payments: 0,
                totalSpent: 0
            },
            recentActivity: {
                tickets,
                invoices: [],
                payments: []
            }
        });
        
    } catch (error) {
        console.error('Get user details by Discord ID error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching user details',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/admin/users/:id
 * @desc    Get user by ID with detailed information
 * @access  Private (Admin/Support)
 */
router.get('/users/:id', verifyToken, requireSupport, async (req, res) => {
    try {
        const user = await User.findById(req.params.id)
            .select('-password -loginAttempts -lockedUntil');
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Create an array of valid OR conditions
        const orConditions = [{ userId: user._id }];
        if (user.discordId) {
            orConditions.push({ discordUserId: user.discordId });
            // Add a fallback to also check user's username if discordId isn't perfectly mapped
            orConditions.push({ discordUsername: user.username });
            orConditions.push({ discordUsername: user.discordUsername });
        } else {
            // If they don't have a discord ID, their tickets might still be tracked via username strings
            orConditions.push({ discordUsername: user.username });
        }

        // Get user's tickets, invoices, and payments
        const [tickets, invoices, payments] = await Promise.all([
            Ticket.find({ 
                $or: orConditions
            }).sort({ createdAt: -1 }).limit(20),
            Invoice.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(20),
            Payment.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(20)
        ]);

        const stats = {
            tickets: tickets.length,
            invoices: invoices.length,
            payments: payments.length,
            totalSpent: payments.reduce((sum, payment) => sum + payment.amount, 0)
        };

        // If user is a staff member, calculate their earnings
        if (user.role === 'admin' || user.role === 'service_provider') {
            const staffTickets = await Ticket.find({ 
                assignedTo: user.discordId || user._id.toString(),
                status: { $in: ['resolved', 'closed'] } 
            });
            
            // Find all invoices related to tickets this staff member resolved
            let totalEarnings = 0;
            const staffTicketIds = staffTickets.map(t => t.ticketId);
            
            const staffInvoices = await Invoice.find({ 
                ticketId: { $in: staffTicketIds },
                paymentStatus: 'paid' 
            });
            
            staffInvoices.forEach(inv => {
                totalEarnings += (inv.total || inv.amount || 0);
            });
            
            // Payout calculation (total made - 20% system fee)
            const lifetimePayable = totalEarnings * 0.8;
            
            // Calculate what's already been paid out
            const pastPayouts = await Payout.find({ staffId: user._id, status: 'completed' });
            const totalPaidOut = pastPayouts.reduce((sum, p) => sum + p.amount, 0);

            stats.staffEarningStats = {
                completedServices: staffTickets.length,
                totalRevenueGenerated: totalEarnings,
                totalPendingPayout: Math.max(0, lifetimePayable - totalPaidOut),
                totalPaidOut: totalPaidOut
            };
            stats.pastPayouts = pastPayouts.sort((a,b) => b.createdAt - a.createdAt);
        }
        
        res.json({
            success: true,
            user,
            stats,
            recentActivity: {
                tickets,
                invoices,
                payments
            }
        });
        
    } catch (error) {
        console.error('Get user details error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching user details',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/admin/users
 * @desc    Create a new user
 * @access  Private (Admin only)
 */
router.post('/users', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { username, email, password, role, discordId, firstName, lastName, isActive } = req.body;
        
        // Basic validation
        if (!username || !email) {
            return res.status(400).json({
                success: false,
                message: 'Username and email are required'
            });
        }
        
        // Check if user already exists
        const existingUser = await User.findOne({
            $or: [{ email: email.toLowerCase() }, { username }]
        });
        
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User with this email or username already exists'
            });
        }
        
        // Check if discordId is already in use
        if (discordId) {
            const existingDiscordUser = await User.findOne({ discordId });
            if (existingDiscordUser) {
                return res.status(400).json({
                    success: false,
                    message: 'User with this Discord ID already exists'
                });
            }
        }
        
        // Create new user
        const newUser = new User({
            username,
            email: email.toLowerCase(),
            password: password || Math.random().toString(36).slice(-8), // Generate random password if none provided, but Discord users don't need one strictly if they login via Discord
            role: role || 'customer',
            discordId: discordId || undefined,
            firstName: firstName || '',
            lastName: lastName || '',
            isActive: isActive !== false,
            isVerified: true, // Auto verify since admin created
            emailVerified: true
        });
        
        await newUser.save();
        
        // Return created user (excluding sensitive information)
        const createdUser = await User.findById(newUser._id)
            .select('-password -loginAttempts -lockedUntil');
            
        res.status(201).json({
            success: true,
            message: 'User created successfully',
            user: createdUser
        });
        
    } catch (error) {
        console.error('Create user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error creating user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   PUT /api/admin/users/:id
 * @desc    Update user information
 * @access  Private (Admin/Support)
 */
router.put('/users/:id', verifyToken, requireSupport, async (req, res) => {
    try {
        const { role, isVerified, emailVerified, isActive, discordId, firstName, lastName, username, email } = req.body;
        
        const user = await User.findById(req.params.id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Admin-only protection for changing roles
        if (role !== undefined) {
            if (req.userRole !== 'admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. Only Admins can change user roles.'
                });
            }
            user.role = role;
        }
        
        // Update allowed fields
        if (isVerified !== undefined) user.isVerified = isVerified;
        if (emailVerified !== undefined) user.emailVerified = emailVerified;
        if (isActive !== undefined) user.isActive = isActive;
        if (discordId !== undefined) user.discordId = discordId;
        if (firstName !== undefined) user.firstName = firstName;
        if (lastName !== undefined) user.lastName = lastName;
        if (username !== undefined) user.username = username;
        if (email !== undefined) user.email = email;
        
        await user.save();
        
        // Return updated user (excluding sensitive information)
        const updatedUser = await User.findById(user._id)
            .select('-password -loginAttempts -lockedUntil');
        
        res.json({
            success: true,
            message: 'User updated successfully',
            user: updatedUser
        });
        
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error updating user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   DELETE /api/admin/users/:id
 * @desc    Delete user (soft delete)
 * @access  Private (Admin only)
 */
router.delete('/users/:id', verifyToken, requireAdmin, async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Soft delete - mark as inactive instead of actually deleting
        user.isActive = false;
        user.deletedAt = new Date();
        await user.save();
        
        res.json({
            success: true,
            message: 'User deactivated successfully'
        });
        
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error deactivating user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/admin/system/health
 * @desc    Get system health information
 * @access  Private (Admin only)
 */
router.get('/system/health', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { connectToDatabase } = require('../database/connect');
        
        // Check database connection
        let dbStatus = 'unknown';
        let dbError = null;
        
        try {
            const connection = await connectToDatabase();
            dbStatus = connection.readyState === 1 ? 'healthy' : 'unhealthy';
        } catch (error) {
            dbStatus = 'unhealthy';
            dbError = error.message;
        }
        
        // Get system information
        const systemInfo = {
            nodeVersion: process.version,
            platform: process.platform,
            memoryUsage: process.memoryUsage(),
            uptime: process.uptime(),
            env: process.env.NODE_ENV,
            database: dbStatus,
            databaseError: dbError
        };
        
        res.json({
            success: true,
            system: systemInfo
        });
        
    } catch (error) {
        console.error('Get system health error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching system health',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/admin/analytics/overview
 * @desc    Get comprehensive analytics overview
 * @access  Private (Admin only)
 */
router.get('/analytics/overview', verifyToken, requireAdmin, async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        
        // Get comprehensive analytics data
        const [
            dailyRevenue,
            ticketTrends,
            userGrowth,
            topCategories
        ] = await Promise.all([
            // Daily revenue for last 7 days
            Payment.aggregate([
                {
                    $match: {
                        status: 'completed',
                        completedDate: { $gte: sevenDaysAgo }
                    }
                },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$completedDate" } },
                        revenue: { $sum: "$amount" },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { _id: 1 } }
            ]),
            
            // Ticket trends by status
            Ticket.aggregate([
                {
                    $match: {
                        createdAt: { $gte: thirtyDaysAgo }
                    }
                },
                {
                    $group: {
                        _id: "$status",
                        count: { $sum: 1 }
                    }
                }
            ]),
            
            // User growth by day
            User.aggregate([
                {
                    $match: {
                        createdAt: { $gte: thirtyDaysAgo }
                    }
                },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { _id: 1 } },
                { $limit: 30 }
            ]),
            
            // Top ticket categories
            Ticket.aggregate([
                {
                    $group: {
                        _id: "$category",
                        count: { $sum: 1 }
                    }
                },
                { $sort: { count: -1 } },
                { $limit: 5 }
            ])
        ]);
        
        // Format daily revenue data
        const formattedDailyRevenue = dailyRevenue.map(item => ({
            date: item._id,
            revenue: item.revenue,
            transactions: item.count
        }));
        
        // Format ticket trends
        const formattedTicketTrends = {
            open: ticketTrends.find(t => t._id === 'open')?.count || 0,
            pending: ticketTrends.find(t => t._id === 'pending')?.count || 0,
            closed: ticketTrends.find(t => t._id === 'closed')?.count || 0,
            resolved: ticketTrends.find(t => t._id === 'resolved')?.count || 0
        };
        
        // Format user growth
        const formattedUserGrowth = userGrowth.map(item => ({
            date: item._id,
            users: item.count
        }));
        
        // Format top categories
        const formattedTopCategories = topCategories.map(item => ({
            category: item._id || 'Uncategorized',
            count: item.count
        }));
        
        res.json({
            success: true,
            analytics: {
                dailyRevenue: formattedDailyRevenue,
                ticketTrends: formattedTicketTrends,
                userGrowth: formattedUserGrowth,
                topCategories: formattedTopCategories,
                timestamp: new Date().toISOString()
            }
        });
        
    } catch (error) {
        console.error('Get analytics overview error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching analytics overview',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   GET /api/admin/activity/recent
 * @desc    Get recent admin activity
 * @access  Private (Admin only)
 */
router.get('/activity/recent', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { limit = 20 } = req.query;
        
        // Get recent tickets, invoices, and payments
        const [recentTickets, recentInvoices, recentPayments] = await Promise.all([
            Ticket.find()
                .sort({ createdAt: -1 })
                .limit(parseInt(limit))
                .populate('userId', 'username email')
                .lean(),
                
            Invoice.find()
                .sort({ createdAt: -1 })
                .limit(parseInt(limit))
                .populate('customerId', 'username email')
                .lean(),
                
            Payment.find()
                .sort({ createdAt: -1 })
                .limit(parseInt(limit))
                .populate('customerId', 'username email')
                .populate('invoiceId', 'invoiceNumber')
                .lean()
        ]);
        
        // Combine and sort all activities by date
        const allActivities = [
            ...recentTickets.map(ticket => ({
                type: 'ticket',
                id: ticket.ticketId,
                title: ticket.title,
                user: ticket.userId?.username || ticket.userId?.email || 'Unknown',
                status: ticket.status,
                date: ticket.createdAt,
                amount: null
            })),
            ...recentInvoices.map(invoice => ({
                type: 'invoice',
                id: invoice.invoiceNumber,
                title: `Invoice #${invoice.invoiceNumber}`,
                user: invoice.customerId?.username || invoice.customerId?.email || 'Unknown',
                status: invoice.paymentStatus,
                date: invoice.createdAt,
                amount: invoice.totalAmount
            })),
            ...recentPayments.map(payment => ({
                type: 'payment',
                id: payment._id,
                title: `Payment for Invoice #${payment.invoiceId?.invoiceNumber || 'N/A'}`,
                user: payment.customerId?.username || payment.customerId?.email || 'Unknown',
                status: payment.status,
                date: payment.createdAt,
                amount: payment.amount
            }))
        ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, parseInt(limit));
        
        res.json({
            success: true,
            activities: allActivities,
            counts: {
                tickets: recentTickets.length,
                invoices: recentInvoices.length,
                payments: recentPayments.length
            }
        });
        
    } catch (error) {
        console.error('Get recent activity error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error fetching recent activity',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * @route   POST /api/admin/users/:id/payout
 * @desc    Record a new payout to a staff member
 * @access  Private (Admin only)
 */
router.post('/users/:id/payout', verifyToken, requireAdmin, async (req, res) => {
    try {
        const { amount, notes } = req.body;
        
        if (!amount || amount <= 0) {
            return res.status(400).json({ success: false, message: 'Valid amount is required' });
        }

        const staff = await User.findById(req.params.id);
        if (!staff || (staff.role !== 'admin' && staff.role !== 'service_provider')) {
            return res.status(404).json({ success: false, message: 'Staff member not found' });
        }

        const payout = new Payout({
            staffId: staff._id,
            amount: amount,
            notes: notes || '',
            processedBy: req.userId
        });

        await payout.save();

        res.json({
            success: true,
            message: `Successfully processed $${amount.toFixed(2)} payout to ${staff.username}`,
            payout
        });

    } catch (error) {
        console.error('Process payout error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error processing payout'
        });
    }
});

module.exports = router;
